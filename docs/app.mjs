import {initialState, apply, total} from './domain.mjs';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0}).format(n);
const local = document.documentElement.dataset.mode === 'demo';
const key = 'aurabyte-sala-v1';
const tabs = ['Mesas','Carta','Caja','Personalizar'];
let state, page = 'Mesas', zone = '', selected = null, busy = false;
const dialog = $('dialog');
const notice = message => { $('#notice').textContent = message; };
const button = (text,action,id='',cls='') => `<button type="button" class="${cls}" data-action="${action}" data-id="${id}">${esc(text)}</button>`;
const field = (title,name,value='',type='text',attrs='') => `<label>${title}<input required type="${type}" name="${name}" value="${esc(value)}" ${type==='text'?'maxlength="60"':''} ${attrs}></label>`;
const select = (title,name,values,active) => `<label>${title}<select name="${name}">${values.map(v=>`<option ${v===active?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
const heading = (title,action='') => `<div class="heading"><h2>${title}</h2>${action}</div>`;
async function load() {
  if (local) return JSON.parse(localStorage.getItem(key) || 'null') || initialState();
  const response = await fetch('./api/state');
  if (!response.ok) throw Error('No se pudo cargar el salón.');
  return response.json();
}
async function save(action,keep=false) {
  if (busy) return;
  busy=true;
  try {
    if (local) {
      await navigator.locks.request(key,async()=>{
        const current = await load();
        if (current.version!==state.version) throw Error('El salón cambió en otra pestaña. Revisa los datos.');
        const next=apply(current,action);
        localStorage.setItem(key,JSON.stringify(next));
        state=next;
      });
    } else {
      const response = await fetch('./api/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:state.version,action})});
      const data=await response.json();
      if (!response.ok) throw Error(data.error);
      state=data;
    }
    render();
    if (keep) tableDetail(); else dialog.close();
    notice(action.type==='pay'?'Cuenta registrada en caja.':'Cambios guardados.');
  } catch(error) {
    dialog.close(); notice(error.message);
    try {state=await load();render();} catch { /* Keep the last visible state. */ }
  } finally {busy=false;}
}
function render() {
  document.body.dataset.color=state.business.color;
  $('#business').textContent=state.business.name;
  $('nav').innerHTML=tabs.map(name=>`<button data-page="${name}" aria-current="${name===page?'page':'false'}">${name}</button>`).join('');
  const open=state.tables.filter(t=>t.order);
  const zones=[...new Set(state.tables.map(t=>t.zone))];
  if (page==='Mesas') {
    $('#view').innerHTML=`<div class="metrics">${[['Mesas libres',state.tables.length-open.length],['En servicio',open.length],['Consumo abierto',money(open.reduce((sum,t)=>sum+total(t.order.lines),0))]].map(([label,value])=>`<article><small>${label}</small><strong>${value}</strong></article>`).join('')}</div>`+
      heading('Plano de mesas',button('+ Nueva mesa','new-table','','primary'))+
      `<div class="filters">${['',...zones].map(z=>`<button data-zone="${esc(z)}" aria-pressed="${z===zone}">${esc(z||'Todas')}</button>`).join('')}</div><div class="grid">`+
      state.tables.filter(t=>!zone||t.zone===zone).map(t=>`<button class="table-card ${t.order?'occupied':''}" data-action="table" data-id="${t.id}"><span class="top"><small>${esc(t.zone)}</small><span class="pill">${t.order?'En servicio':'Libre'}</span></span><span class="furniture" aria-hidden="true"><i></i></span><strong>${esc(t.name)}</strong><span>${t.order?money(total(t.order.lines))+' · '+t.order.guests+' personas':t.seats+' puestos'}</span></button>`).join('')+'</div>';
  } else if (page==='Carta') {
    $('#view').innerHTML=heading('Carta del negocio',button('+ Producto','product','','primary'))+
      [...new Set(state.items.map(i=>i.category))].map(c=>`<h3>${esc(c)}</h3><div class="list">${state.items.filter(i=>i.category===c).map(i=>`<div class="row"><div><b>${esc(i.name)}</b><small>${i.available?'Disponible':'Agotado'}</small></div><span>${money(i.price)}</span>${button('Editar','product',i.id)}</div>`).join('')}</div>`).join('');
  } else if(page==='Caja') {
    $('#view').innerHTML=heading('Caja y ventas')+`<div class="metrics"><article><small>Total registrado · histórico</small><strong>${money(state.sales.reduce((sum,s)=>sum+s.total,0))}</strong></article><article><small>Cuentas cerradas</small><strong>${state.sales.length}</strong></article></div>`+
    (state.sales.length?`<div class="list">${state.sales.slice().reverse().map(s=>`<div class="row"><div><b>#${s.id} · ${esc(s.table)}</b><small>${new Date(s.closed).toLocaleString('es-CO')} · ${esc(s.method)}</small></div><b>${money(s.total)}</b>${button('Detalle','receipt',s.id)}</div>`).join('')}</div>`:'<p class="empty">Las cuentas aparecerán aquí cuando registres el primer cobro.</p>');
  } else {
    $('#view').innerHTML=heading('Personalizar negocio')+`<form data-form="business">${field('Nombre del establecimiento','name',state.business.name)}${select('Color de marca','color',['Bosque','Terracota','Índigo'],state.business.color)}<button class="primary">Guardar cambios</button></form>`;
  }
}
function show(title,html) {
  $('#detail').innerHTML=`<h2 id="dialog-title">${esc(title)}</h2>${html}`;
  if(!dialog.open) dialog.showModal();
}
function linesHtml(lines,editable=false) {
  return lines.map((l,i)=>`<div class="row"><span>${l.qty} × ${esc(l.name)}<small>${money(l.price)} c/u</small></span><b>${money(l.qty*l.price)}</b>${editable?button('Quitar uno','subtract',i):''}</div>`).join('');
}
function tableDetail() {
  const t=state.tables.find(t=>t.id===selected);
  if(!t.order) return show(t.name,`<p>${esc(t.zone)} · ${t.seats} puestos</p><form data-form="open">${field('Personas en la mesa','guests',1,'number',`min="1" max="${t.seats}"`)}<button class="primary">Abrir mesa</button></form>`);
  const {lines,guests}=t.order;
  show(t.name,`<p>${guests} personas · ${esc(t.zone)}</p><h3>Agregar a la cuenta</h3><div class="choices">${state.items.filter(i=>i.available).map(i=>button(i.name+' · '+money(i.price),'add',i.id)).join('')||'Sin productos disponibles'}</div><h3>Pedido actual</h3>${linesHtml(lines,true)||'<p>La cuenta está vacía.</p>'}<div class="sum">Total <strong>${money(total(lines))}</strong></div>${lines.length?`<form data-form="pay">${select('Medio de pago','method',['Efectivo','Tarjeta','Transferencia'])}<button class="primary">Registrar cobro y liberar mesa</button></form>`:button('Liberar mesa','release')}`);
}
document.addEventListener('click',event=>{
  const el=event.target.closest('button'); if(!el||busy)return;
  if(el.classList.contains('close'))return dialog.close();
  if(el.dataset.page){page=el.dataset.page;notice('');return render();}
  if(el.dataset.zone!==undefined){zone=el.dataset.zone;return render();}
  const id=Number(el.dataset.id);
  switch(el.dataset.action){
    case 'table': selected=id;return tableDetail();
    case 'new-table':return show('Nueva mesa',`<form data-form="table">${field('Nombre','name')}${field('Zona','zone',zone||'Salón')}${field('Puestos','seats',4,'number','min="1" max="30"')}<button class="primary">Crear mesa</button></form>`);
    case 'product':{
      const i=state.items.find(i=>i.id===id);
      return show(i?'Editar producto':'Nuevo producto',`<form data-form="product" data-id="${id}">${field('Nombre','name',i?.name)}${field('Categoría','category',i?.category)}${field('Precio en COP','price',i?.price,'number','min="1" max="10000000"')}<label class="check"><input type="checkbox" name="available" ${!i||i.available?'checked':''}> Disponible para pedidos</label><button class="primary">Guardar producto</button></form>`);
    }
    case 'add':return save({type:'add',table:selected,item:id},true);
    case 'subtract':return save({type:'subtract',table:selected,index:id},true);
    case 'release':return save({type:'release',table:selected});
    case 'receipt':{
      const s=state.sales.find(s=>s.id===id);
      return show('Cuenta #'+s.id,`<p>${esc(s.table)} · ${s.method}</p>${linesHtml(s.lines)}<div class="sum">Total <strong>${money(s.total)}</strong></div>`);
    }
  }
});
document.addEventListener('submit',event=>{
  event.preventDefault();
  const f=event.target, data=Object.fromEntries(new FormData(f));
  for(const k of ['seats','price','guests'])if(k in data)data[k]=Number(data[k]);
  save({...data,type:f.dataset.form,table:selected,item:Number(f.dataset.id)||0,available:data.available==='on'},f.dataset.form==='open');
});
$('#mode').textContent=local?'Demo personal · este navegador':'Servidor local · SQLite';
$('#date').textContent=new Intl.DateTimeFormat('es-CO',{dateStyle:'full'}).format(new Date());
try {state=await load();render();} catch {notice('No se pudieron leer los datos guardados.');}
