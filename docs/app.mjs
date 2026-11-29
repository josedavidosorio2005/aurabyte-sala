import {answer, menuText, salesCsv, money, menuLink, readMenu} from './service-tools.mjs';
import {initialState, apply, total} from './domain.mjs';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const local = document.documentElement.dataset.mode === 'demo';
const key = 'aurabyte-sala-v1';
const tabs = ['Mesas','Carta','Caja','Integraciones','Personalizar'];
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
const integrations = [
  ['Carta para clientes','Genera una copia de la carta disponible. El enlace incluye los precios del momento y se puede abrir en otro dispositivo.','Crear enlace','menu-link','↗'],
  ['WhatsApp','Comparte los productos disponibles y sus precios en un mensaje.','Abrir WhatsApp','whatsapp','↗'],
  ['Correo electrónico','Prepara un correo con la carta de tu establecimiento.','Preparar correo','email','@'],
  ['Excel y Google Sheets','Descarga las cuentas cerradas con su fecha, medio de pago y total en COP.','Descargar CSV','csv','▤'],
  ['Impresión y PDF','Imprime la carta para las mesas o guárdala como PDF desde el navegador.','Imprimir carta','print-menu','▧'],
  ['Portapapeles','Copia la carta completa para pegarla en el canal que prefieras.','Copiar carta','copy','⧉']
];
let conversation=[];
function assistantView(){
  const suggestions=['Mesa para 4 en terraza','Ventas de hoy','Productos agotados'];
  const history=conversation.map(({question,result})=>`<div class="question">${esc(question)}</div><div class="reply">${esc(result.text)}</div>${result.page?`<button type="button" data-jump="${esc(result.page)}" data-filter="${esc(result.zone||'')}">Ir a ${esc(result.page)} ↗</button>`:''}`).join('');
  show('Asistente de sala',`<p>Consulta la disponibilidad, los precios y las ventas de tu establecimiento.</p><div class="chat-log" role="log">${history}</div><div class="choices">${suggestions.map(q=>`<button type="button" data-question="${q}">${q}</button>`).join('')}</div><form data-form="ask"><label>Tu consulta<input name="question" required maxlength="180" placeholder="¿Qué mesas están libres?" autocomplete="off"></label><button class="primary">Consultar</button></form>`);
  const log=$('.chat-log'); log.scrollTop=log.scrollHeight;
}
async function ask(question){
  try {
    state=await load();
    conversation.push({question,result:answer(state,question)});
    conversation=conversation.slice(-8);
    render();assistantView();$('input[name=question]').focus();
  }catch{show('Asistente de sala','<p>No se pudo consultar el estado del negocio. Vuelve a intentarlo.</p>');}
}
function printDocument(title,body){
  $('#print-sheet').innerHTML=`<h1>${esc(state.business.name)}</h1><h2>${esc(title)}</h2>${body}`;
  window.print();
}
function integrate(action){
  const menu=menuText(state);
  if(['whatsapp','email','copy','print-menu'].includes(action)&&!state.items.some(i=>i.available)){
    notice('Agrega un producto disponible antes de compartir la carta.');return;
  }
  switch(action){
    case 'menu-link': {
      try {
        const publicBase=local?location.href:'https://josedavidosorio2005.github.io/aurabyte-sala/';
        const href=menuLink(state,publicBase);
        show('Carta para clientes',`<p>Comparte esta copia de tu carta. Si cambias precios o disponibilidad, genera un enlace nuevo.</p><label>Enlace para compartir<input readonly id="menu-url" value="${esc(href)}"></label><div class="choices">${button('Copiar enlace','copy-link')}<a class="menu-anchor" target="_blank" rel="noopener noreferrer" href="${esc(href)}">Ver carta ↗</a></div><p id="link-status" role="status"></p>`);
      } catch(error){notice(error.message);}
      break;
    }
    case 'whatsapp': window.open('https://wa.me/?text='+encodeURIComponent(menu),'_blank','noopener,noreferrer');break;
    case 'email': location.href='mailto:?subject='+encodeURIComponent('Carta de '+state.business.name)+'&body='+encodeURIComponent(menu);break;
    case 'copy': navigator.clipboard.writeText(menu).then(()=>notice('Carta copiada.')).catch(()=>show('Copiar carta',`<textarea readonly aria-label="Carta para copiar">${esc(menu)}</textarea>`));break;
    case 'csv': {
      const href=URL.createObjectURL(new Blob([salesCsv(state.sales)],{type:'text/csv;charset=utf-8'}));
      const link=document.createElement('a');link.href=href;link.download='ventas-aurabyte.csv';link.click();
      setTimeout(()=>URL.revokeObjectURL(href),5000);break;
    }
    case 'print-menu': printDocument('Carta',`<div class="printed-menu">${esc(menu.split('\n\n').slice(1).join('\n\n'))}</div>`);break;
  }
}

function render() {
  document.body.dataset.color=state.business.color;
  $('#business').textContent=state.business.name;
  $('#section-label').textContent=page;
  const icons={Mesas:'⊞',Carta:'☷',Caja:'▤',Integraciones:'⌘',Personalizar:'⚙'};
  $('nav').innerHTML=tabs.map(name=>`<button data-page="${name}" aria-current="${name===page?'page':'false'}"><span aria-hidden="true">${icons[name]}</span>${name}</button>`).join('');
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
  } else if(page==='Integraciones'){
    $('#view').innerHTML=heading('Integraciones')+'<div class="tools-grid">'+integrations.map(([title,description,label,action,icon])=>`<article class="tool-card"><span aria-hidden="true">${icon}</span><h3>${title}</h3><p>${description}</p>${button(label,action)}</article>`).join('')+'</div>';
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
  if(el.dataset.jump){page=el.dataset.jump;zone=el.dataset.filter||'';dialog.close();render();$('#view').focus();return;}
  if(el.dataset.question)return ask(el.dataset.question);
  if(el.dataset.page){page=el.dataset.page;notice('');return render();}
  if(el.dataset.zone!==undefined){zone=el.dataset.zone;return render();}
  const id=Number(el.dataset.id);
  switch(el.dataset.action){
    case 'assistant':return assistantView();
    case 'copy-link':{
      const input=$('#menu-url');
      navigator.clipboard.writeText(input.value).then(()=>$('#link-status').textContent='Enlace copiado.').catch(()=>{input.select();$('#link-status').textContent='Selecciona Copiar en tu dispositivo.';});return;
    }
    case 'menu-link':case 'whatsapp':case 'email':case 'csv':case 'copy':case 'print-menu':return integrate(el.dataset.action);
    case 'print-sale':{
      const sale=state.sales.find(s=>s.id===id);
      return printDocument('Comprobante #'+sale.id,`<p>${esc(sale.table)} · ${esc(sale.method)} · ${new Date(sale.closed).toLocaleString('es-CO')}</p>${linesHtml(sale.lines)}<div class="sum">Total <strong>${money(sale.total)}</strong></div>`);
    }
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
      return show('Cuenta #'+s.id,`<p>${esc(s.table)} · ${s.method}</p>${linesHtml(s.lines)}<div class="sum">Total <strong>${money(s.total)}</strong></div>${button('Imprimir comprobante','print-sale',s.id)}`);
    }
  }
});
document.addEventListener('submit',event=>{
  event.preventDefault();
  const f=event.target, data=Object.fromEntries(new FormData(f));
  if(f.classList.contains('menu-search'))return;
  if(f.dataset.form==='ask'){if(data.question.trim())ask(data.question.trim());return;}
  for(const k of ['seats','price','guests'])if(k in data)data[k]=Number(data[k]);
  save({...data,type:f.dataset.form,table:selected,item:Number(f.dataset.id)||0,available:data.available==='on'},f.dataset.form==='open');
});
$('#mode').textContent=local?'Demo personal · este navegador':'Servidor local · SQLite';
$('#date').textContent=new Intl.DateTimeFormat('es-CO',{dateStyle:'full'}).format(new Date());
function customerMenu(){
  document.body.classList.add('customer');
  document.querySelector('aside').remove();
  document.querySelector('header').remove();
  $('.hero small').textContent='Carta del establecimiento';
  $('#date').textContent='Precios en pesos colombianos';
  const menu=readMenu(location.hash);
  document.title=menu.name+' · Carta';
  $('#business').textContent=menu.name;
  document.body.dataset.color=menu.color;
  $('#view').innerHTML=heading('Nuestra carta')+`<form class="menu-search"><label>Buscar plato, bebida o categoría<input type="search" id="search-menu" placeholder="Por ejemplo, limonada"></label><label>Presupuesto máximo en COP<input type="number" min="0" id="budget-menu" placeholder="Sin límite"></label></form><div id="menu-results" aria-live="polite"></div>`;
  const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function filter(){
    const query=normalize($('#search-menu').value.trim());
    const budget=$('#budget-menu').value;
    const items=menu.items.filter(i=>normalize(i.name+' '+i.category).includes(query)&&(!budget||i.price<=Number(budget)));
    $('#menu-results').innerHTML=[...new Set(items.map(i=>i.category))].map(cat=>`<h3>${esc(cat)}</h3><div class="list">${items.filter(i=>i.category===cat).map(i=>`<div class="row"><strong>${esc(i.name)}</strong><span>${money(i.price)}</span></div>`).join('')}</div>`).join('')||'<p class="empty">No hay productos para esa búsqueda o presupuesto.</p>';
  }
  $('.menu-search').addEventListener('input',filter);
  filter();
}
if(location.hash.startsWith('#carta=')){
  try{customerMenu();}catch{notice('Este enlace de carta está incompleto. Solicita uno nuevo al establecimiento.');}
}else{
  try {state=await load();render();} catch {notice('No se pudieron leer los datos guardados.');}
}
