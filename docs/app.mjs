import {wireGuest} from './guest.mjs?v=4';
import {answer, menuText, salesCsv, money, menuLink, readMenu, publicMenu} from './service-tools.mjs?v=4';
import {initialState, apply, total, stationFor, stages, activeTickets, splitBill, sellingPrice, photoFor, validPhoto} from './domain.mjs?v=4';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const local = document.documentElement.dataset.mode === 'demo';
const key = 'aurabyte-sala-v1';
const tabs = ['Mesas','Comandas','Carta','Caja','Integraciones','Personalizar'];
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
    const feedback={pay:'Cuenta registrada en caja.',dispatch:'Comanda enviada a su estación.',advance:'Estado de la comanda actualizado.'};
    notice(feedback[action.type]||'Cambios guardados.');
    if(action.type==='advance'){
      const moved=document.querySelector('[data-ticket="'+action.ticket+'"]');
      if(moved){moved.focus({preventScroll:true});moved.closest('.ticket').classList.add('ticket-arrived');}
    }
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
  const suggestions=['Mesa para 4 en terraza','Comandas listas','Ventas de hoy','Productos agotados'];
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
async function printDocument(title,body){
  $('#print-sheet').innerHTML=`<h1>${esc(state.business.name)}</h1><h2>${esc(title)}</h2>${body}`;
  const images=[...$('#print-sheet').querySelectorAll('img')];
  await Promise.all(images.map(img=>{img.loading='eager';return img.decode().catch(()=>{});}));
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
    case 'print-menu': {
      const publicData=publicMenu(state);
      printDocument('Carta',`<p>${esc(publicData.intro||'')}</p>`+catalog(publicData.items,publicData.layout));break;
    }
  }
}

let stationFilter='Todas';
const nextLabels=['Empezar preparación','Marcar lista','Confirmar entrega'];
function boardHtml(){
  const all=activeTickets(state);
  const tickets=all.filter(t=>stationFilter==='Todas'||stationFilter===t.station);
  const filters=['Todas','Cocina','Barra'].map(name=>`<button data-station="${name}" aria-pressed="${stationFilter===name}">${name}</button>`).join('');
  const lanes=stages.slice(0,3).map((stage,index)=>{
    const cards=tickets.filter(t=>t.stage===stage);
    return `<section class="lane lane-${index}"><h3><i></i>${stage}<span>${cards.length}</span></h3>${cards.map(t=>`<article class="ticket"><div class="ticket-head"><small>${t.station} · #${t.id}</small><time>${new Date(t.created).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'})}</time></div><h4>${esc(t.table)}</h4><small>${esc(t.zone)}</small><ul>${t.lines.map(l=>`<li><b>${l.qty}×</b> ${esc(l.name)}</li>`).join('')}</ul><button class="primary" data-ticket="${t.id}" data-from="${stage}">${nextLabels[index]} →</button></article>`).join('')||`<p>${['Las nuevas comandas aparecerán aquí.','Aquí verás los pedidos que se están preparando.','Aquí verás los pedidos listos para llevar a la mesa.'][index]}</p>`}</section>`;
  }).join('');
  return heading('Pase de servicio')+`<p class="board-help">Sigue cada comanda desde que llega a cocina o barra hasta que se entrega en la mesa.</p><div class="filters">${filters}</div><div class="board">${lanes}</div>`;
}
function tableStatus(t){
  const tickets=t.order?.tickets||[];
  if(tickets.some(x=>x.stage==='Lista'))return 'Lista para llevar';
  if(tickets.some(x=>x.stage==='En preparación'))return 'En preparación';
  if(tickets.some(x=>x.stage==='Recibida'))return 'Comanda enviada';
  return t.order?'En servicio':'Libre';
}
function splitView(people){
  const t=state.tables.find(t=>t.id===selected);
  const amount=total(t.order.lines);
  const shares=splitBill(amount,people);
  const groups=new Map();
  for(const share of shares)groups.set(share,(groups.get(share)||0)+1);
  show('Dividir la cuenta',`<p>${esc(t.name)} · Total ${money(amount)}</p><form data-form="split">${field('Personas que pagan','people',people,'number','min="1" max="30"')}<button>Calcular reparto</button></form><div class="split-result">${[...groups].map(([share,count])=>`<p><strong>${money(share)}</strong> × ${count} ${count===1?'persona':'personas'}</p>`).join('')}</div><p>Reparto orientativo en pesos enteros. El cobro se registra por el total de la mesa.</p>${button('Volver al pedido','table',selected)}`);
}

function productCard(i,editing=false) {
  const photo=editing?photoFor(i):i.photo;
  const price=editing?sellingPrice(i):i.price;
  const before=editing?(i.promo?i.price:null):i.before;
  return `<article class="dish" ${Number.isInteger(i.menuIndex)?'data-guest-item="'+i.menuIndex+'"':''}>${photo?`<img class="dish-photo" loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(photo)}">`:''}<div class="dish-body">${i.featured?'<small class="featured">Recomendado de la casa</small>':''}<h4>${esc(i.name)}</h4>${i.description?`<p>${esc(i.description)}</p>`:''}<div class="dish-bottom"><span class="dish-price">${before?`<del>${money(before)}</del> `:''}<strong>${money(price)}</strong></span>${editing?button('Editar','product',i.id):Number.isInteger(i.menuIndex)?`<button type="button" data-pick="${i.menuIndex}">Agregar</button>`:''}</div>${editing&&!i.available?'<small>Agotado</small>':''}</div></article>`;
}
function catalog(items,layout='Galería',editing=false) {
  const groups=[...new Set(items.map(i=>i.category))];
  return groups.map(category=>{
    const products=items.filter(i=>i.category===category).sort((a,b)=>Number(!!b.featured)-Number(!!a.featured));
    return `<section class="dish-section"><h3>${esc(category)}</h3><div class="dishes ${layout==='Lista'?'compact':''}">${products.map(i=>productCard(i,editing)).join('')}</div></section>`;
  }).join('');
}
function productForm(i,id) {
  const photo=i?photoFor(i):'';
  return `<form data-form="product" data-id="${id}">${field('Nombre','name',i?.name)}${field('Categoría','category',i?.category)}<label>Descripción<textarea name="description" maxlength="220" rows="2" placeholder="Ingredientes, preparación o presentación">${esc(i?.description||'')}</textarea></label>
  <div class="price-fields">${field('Precio habitual en COP','price',i?.price,'number','min="1" max="10000000"')}<label>Precio en oferta<input type="number" name="promo" min="1" max="9999999" value="${i?.promo??''}" placeholder="Opcional"></label></div>
  <fieldset class="photo-editor"><legend>Imagen del producto</legend><input type="hidden" name="photo" value="${esc(photo)}"><img class="edit-preview" alt="Vista previa del producto" ${photo?`src="${esc(photo)}"`:'hidden'}><label>Subir foto desde el dispositivo<input type="file" accept="image/jpeg,image/png,image/webp" data-upload></label><label>O usar foto por URL HTTPS<input type="url" data-image-url value="${esc(photo.startsWith('https:')?photo:'')}" placeholder="https://…"></label><div class="sample-photos">${Array.from({length:6},(_,j)=>`<button type="button" data-sample="${j+1}" aria-label="Usar imagen de ${['arepas','trucha','limonada','cerveza','flan','papas'][j]}"><img src="./fotos/plato-${j+1}.webp" alt=""></button>`).join('')}</div>${button('Quitar imagen','remove-photo')}<small class="photo-status" role="status"></small></fieldset>
  ${select('Estación de preparación','station',['Cocina','Barra'],i?stationFor(i):'Cocina')}<label class="check"><input type="checkbox" name="featured" ${i?.featured?'checked':''}> Recomendar este producto</label><label class="check"><input type="checkbox" name="available" ${!i||i.available?'checked':''}> Disponible para pedidos</label><button class="primary">Guardar producto</button></form>`;
}
function setPhoto(form,src) {
  form.elements.photo.value=src;
  const image=form.querySelector('.edit-preview');
  image.hidden=!src;
  if(src)image.src=src;else image.removeAttribute('src');
  form.querySelector('[data-image-url]').value=src.startsWith('https:')?src:'';
}
async function resizePhoto(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Elige una imagen JPG, PNG o WebP de máximo 12 MB.');
  const bitmap=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas');
    const ratio=Math.min(1,600/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    for(const quality of [.78,.59,.4,.22]){
      const src=canvas.toDataURL('image/jpeg',quality);
      if(src.length<=140000)return src;
    }
    throw Error('La foto tiene demasiado detalle. Recórtala y vuelve a subirla.');
  }finally{bitmap.close();}
}
document.addEventListener('change',async event=>{
  const el=event.target;
  if(!el.matches('[data-upload]')||!el.files.length)return;
  const form=el.form,fieldset=el.closest('fieldset'),submit=form.querySelector('.primary');
  fieldset.disabled=true;submit.disabled=true;
  const status=form.querySelector('.photo-status');
  try{setPhoto(form,await resizePhoto(el.files[0]));status.textContent='Foto lista para guardar.';}
  catch(error){status.textContent=error.message;}
  finally{fieldset.disabled=false;submit.disabled=false;el.value='';}
});

function render() {
  document.body.dataset.color=state.business.color;
  $('#business').textContent=state.business.name;
  $('#section-label').textContent=page;
  const icons={Mesas:'⊞',Comandas:'≋',Carta:'☷',Caja:'▤',Integraciones:'⌘',Personalizar:'⚙'};
  $('nav').innerHTML=tabs.map(name=>`<button data-page="${name}" aria-current="${name===page?'page':'false'}"><span aria-hidden="true">${icons[name]}</span>${name}</button>`).join('');
  const open=state.tables.filter(t=>t.order);
  const zones=[...new Set(state.tables.map(t=>t.zone))];
  const live=activeTickets(state);
  const ready=live.filter(t=>t.stage==='Lista').length;
  $('#pass-status').textContent=ready?ready+' para entregar':live.length+' en curso';
  if (page==='Comandas') {
    $('#view').innerHTML=boardHtml();
  } else if (page==='Mesas') {
    $('#view').innerHTML=`<div class="metrics">${[['Mesas libres',state.tables.length-open.length],['En servicio',open.length],['Consumo abierto',money(open.reduce((sum,t)=>sum+total(t.order.lines),0))]].map(([label,value])=>`<article><small>${label}</small><strong>${value}</strong></article>`).join('')}</div>`+
      heading('Plano de mesas',button('+ Nueva mesa','new-table','','primary'))+
      `<div class="filters">${['',...zones].map(z=>`<button data-zone="${esc(z)}" aria-pressed="${z===zone}">${esc(z||'Todas')}</button>`).join('')}</div><div class="grid">`+
      state.tables.filter(t=>!zone||t.zone===zone).map(t=>`<button class="table-card ${t.order?'occupied':''}" data-action="table" data-id="${t.id}"><span class="top"><small>${esc(t.zone)}</small><span class="pill">${tableStatus(t)}</span></span><span class="furniture" aria-hidden="true"><i>${String(t.id).padStart(2,'0')}</i></span><strong>${esc(t.name)}</strong><span>${t.order?money(total(t.order.lines))+' · '+t.order.guests+' personas':t.seats+' puestos'}</span></button>`).join('')+'</div>';
  } else if (page==='Carta') {
    $('#view').innerHTML=heading('Carta del negocio',button('+ Producto','product','','primary'))+
      `<div class="catalog-actions"><a href="?vista=carta" target="_blank" rel="noopener">Vista previa de cliente ↗</a>${button('Compartir enlace','menu-link')}${button('Descargar carta interactiva','download-menu')}${button('Imprimir o guardar PDF','print-menu')}</div>`+
      catalog(state.items,state.business.layout,true);
  } else if(page==='Caja') {
    $('#view').innerHTML=heading('Caja y ventas')+`<div class="metrics"><article><small>Total registrado · histórico</small><strong>${money(state.sales.reduce((sum,s)=>sum+s.total,0))}</strong></article><article><small>Cuentas cerradas</small><strong>${state.sales.length}</strong></article></div>`+
    (state.sales.length?`<div class="list">${state.sales.slice().reverse().map(s=>`<div class="row"><div><b>#${s.id} · ${esc(s.table)}</b><small>${new Date(s.closed).toLocaleString('es-CO')} · ${esc(s.method)}</small></div><b>${money(s.total)}</b>${button('Detalle','receipt',s.id)}</div>`).join('')}</div>`:'<p class="empty">Las cuentas aparecerán aquí cuando registres el primer cobro.</p>');
  } else if(page==='Integraciones'){
    $('#view').innerHTML=heading('Integraciones')+'<div class="tools-grid">'+integrations.map(([title,description,label,action,icon])=>`<article class="tool-card"><span aria-hidden="true">${icon}</span><h3>${title}</h3><p>${description}</p>${button(label,action)}</article>`).join('')+'</div>';
  } else {
    $('#view').innerHTML=heading('Personalizar negocio')+`<form data-form="business">${field('Nombre del establecimiento','name',state.business.name)}<label>WhatsApp público para consultas de pedido<input type="tel" name="phone" maxlength="15" pattern="[1-9][0-9]{6,14}" placeholder="Ej. 573001234567" value="${esc(state.business.phone||'')}"></label><label>Presentación de la carta<textarea maxlength="140" name="intro" rows="2">${esc(state.business.intro||'')}</textarea></label>${select('Diseño de la carta','layout',['Galería','Lista'],state.business.layout)}${select('Color de marca','color',['Bosque','Terracota','Índigo'],state.business.color)}<button class="primary">Guardar cambios</button></form>`;
  }
}
function show(title,html) {
  $('#detail').innerHTML=`<h2 id="dialog-title">${esc(title)}</h2>${html}`;
  if(!dialog.open) dialog.showModal();
}
function linesHtml(lines,editable=false) {
  return lines.map((l,i)=>`<div class="row"><span>${l.qty} × ${esc(l.name)}<small>${money(l.price)} c/u</small></span><b>${money(l.qty*l.price)}</b>${editable&&l.qty>(l.sent||0)?button('Quitar uno','subtract',i):''}</div>`).join('');
}
function tableDetail() {
  const t=state.tables.find(t=>t.id===selected);
  if(!t.order) return show(t.name,`<p>${esc(t.zone)} · ${t.seats} puestos</p><form data-form="open">${field('Personas en la mesa','guests',1,'number',`min="1" max="${t.seats}"`)}<button class="primary">Abrir mesa</button></form>`);
  const {lines,guests,tickets=[]}=t.order;
  const pending=lines.reduce((sum,l)=>sum+l.qty-(l.sent||0),0);
  const unserved=tickets.some(t=>t.stage!=='Entregada');
  const actions=pending?button('Enviar a preparación ('+pending+')','dispatch','','primary'):'';
  const summary=tickets.map(ticket=>`<div class="ticket-summary"><span>${ticket.station} · #${ticket.id}</span><b>${ticket.stage}</b></div>`).join('');
  show(t.name,`<p>${guests} personas · ${esc(t.zone)}</p><h3>Agregar a la cuenta</h3><div class="choices">${state.items.filter(i=>i.available).map(i=>button(i.name+' · '+money(sellingPrice(i)),'add',i.id)).join('')||'Sin productos disponibles'}</div><h3>Pedido actual</h3>${linesHtml(lines,true)||'<p>La cuenta está vacía.</p>'}<div class="sum">Total <strong>${money(total(lines))}</strong></div>${actions}${summary}${lines.length?button('Dividir la cuenta','split'):''}${lines.length?(unserved?'<p>Confirma la entrega en Comandas para habilitar el cobro.</p>':`<form data-form="pay">${select('Medio de pago','method',['Efectivo','Tarjeta','Transferencia'])}<button class="primary">Registrar cobro y liberar mesa</button></form>`):button('Liberar mesa','release')}`);
}
document.addEventListener('click',event=>{
  const el=event.target.closest('button'); if(!el||busy)return;
  if(el.classList.contains('close'))return dialog.close();
  if(el.dataset.jump){page=el.dataset.jump;zone=el.dataset.filter||'';dialog.close();render();$('#view').focus();return;}
  if(el.dataset.sample||el.dataset.action==='remove-photo'){setPhoto(el.form,el.dataset.sample?'./fotos/plato-'+el.dataset.sample+'.webp':'');return;}
  if(el.dataset.station){stationFilter=el.dataset.station;return render();}
  if(el.dataset.ticket)return save({type:'advance',ticket:Number(el.dataset.ticket),from:el.dataset.from});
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
    case 'download-menu':return downloadMenu();
    case 'menu-link':case 'whatsapp':case 'email':case 'csv':case 'copy':case 'print-menu':return integrate(el.dataset.action);
    case 'print-sale':{
      const sale=state.sales.find(s=>s.id===id);
      return printDocument('Comprobante #'+sale.id,`<p>${esc(sale.table)} · ${esc(sale.method)} · ${new Date(sale.closed).toLocaleString('es-CO')}</p>${linesHtml(sale.lines)}<div class="sum">Total <strong>${money(sale.total)}</strong></div>`);
    }
    case 'table': selected=id;return tableDetail();
    case 'new-table':return show('Nueva mesa',`<form data-form="table">${field('Nombre','name')}${field('Zona','zone',zone||'Salón')}${field('Puestos','seats',4,'number','min="1" max="30"')}<button class="primary">Crear mesa</button></form>`);
    case 'product':{
      const i=state.items.find(i=>i.id===id);
      return show(i?'Editar producto':'Nuevo producto',productForm(i,id));
    }
    case 'dispatch':return save({type:'dispatch',table:selected},true);
    case 'split':return splitView(state.tables.find(t=>t.id===selected).order.guests);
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
  if(f.dataset.form==='split'){splitView(Number(data.people));return;}
  if(f.dataset.form==='ask'){if(data.question.trim())ask(data.question.trim());return;}
  if(f.dataset.form==='product'){
    const url=f.querySelector('[data-image-url]').value.trim();
    if(url&&!validPhoto(url)){f.querySelector('.photo-status').textContent='Usa una URL HTTPS válida.';return;}
    if(url)data.photo=url;
    else if(data.photo.startsWith('https:'))data.photo='';
    data.featured=f.elements.featured.checked;
    data.promo=data.promo?Number(data.promo):null;
    if(data.promo!==null&&data.promo>=Number(data.price)){f.elements.promo.setCustomValidity('La oferta debe ser menor que el precio habitual.');f.elements.promo.reportValidity();f.elements.promo.setCustomValidity('');return;}
    if(f.querySelector('.primary').disabled)return;
  }
  for(const k of ['seats','price','guests'])if(k in data)data[k]=Number(data[k]);
  save({...data,type:f.dataset.form,table:selected,item:Number(f.dataset.id)||0,available:data.available==='on'},f.dataset.form==='open');
});
$('#mode').textContent=local?'Demo personal · este navegador':'Servidor local · SQLite';
$('#date').textContent=new Intl.DateTimeFormat('es-CO',{dateStyle:'full'}).format(new Date());
function guestMarkup(menu){
  const indexed=menu.items.map((item,menuIndex)=>({...item,menuIndex})).sort((a,b)=>Number(!!b.featured)-Number(!!a.featured));
  const categories=['',...new Set(menu.items.map(i=>i.category))];
  return heading('Nuestra carta')+`<form class="menu-search"><label>Buscar plato, bebida o categoría<input type="search" id="search-menu" placeholder="Por ejemplo, limonada"></label><label>Presupuesto máximo en COP<input type="number" min="0" id="budget-menu" placeholder="Sin límite"></label></form><div class="filters menu-categories">${categories.map(c=>`<button data-category="${esc(c)}" aria-pressed="${!c}">${esc(c||'Todo')}</button>`).join('')}</div><div class="guest-status" role="status"></div><div class="dishes ${menu.layout==='Lista'?'compact':''}">${indexed.map(i=>productCard(i)).join('')}</div><p class="empty zero-results" hidden>No hay productos para esa búsqueda o presupuesto.</p><section id="selection" aria-live="polite"></section>`;
}
async function downloadMenu(){
  const menu=publicMenu(state);
  if(!menu.items.length){notice('Agrega productos disponibles antes de exportar.');return;}
  async function resource(path){
    const r=await fetch(path);
    if(!r.ok)throw Error('No se pudo cargar un recurso de la carta.');
    return r;
  }
  async function embed(path){
    const blob=await (await resource(path)).blob();
    return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
  }
  try{
    const [css,js,hero]=await Promise.all([resource('./style.css?v=4').then(r=>r.text()),resource('./guest.mjs?v=4').then(r=>r.text()),embed('./salon.webp')]);
    for(const item of menu.items)if(item.photo?.startsWith('./fotos/'))item.photo=await embed(item.photo);
    const details=JSON.stringify({name:menu.name,phone:menu.phone,items:menu.items.map(({name,description,category,price})=>({name,description,category,price}))}).replaceAll('<','\\u003c');
    const html=`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(menu.name)} · Carta</title><style>${css.replaceAll('./salon.webp',hero)}</style><body class="customer" data-color="${esc(menu.color)}"><main><section class="hero"><div><small>Carta del establecimiento</small><h1>${esc(menu.name)}</h1><span>${esc(menu.intro||'Precios en pesos colombianos')}</span></div></section><section id="view">${guestMarkup(menu)}</section></main><script type="module">${js}
wireGuest(document.querySelector('#view'),${details});</script></body></html>`;
    const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='carta-del-establecimiento.html';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
    notice('Carta interactiva descargada. Puedes compartir el archivo con tus clientes.');
  }catch{notice('No se pudo descargar la carta. Revisa la conexión y vuelve a intentarlo.');}
}
function customerMenu(menu){
  document.body.classList.add('customer');
  $('.hero-pass').remove();
  document.querySelector('aside').remove();
  document.querySelector('header').remove();
  $('.hero small').textContent='Carta del establecimiento';
  $('#date').textContent='Precios en pesos colombianos';
  if(menu.intro)$('#date').textContent=menu.intro+' · Precios en COP';
  document.title=menu.name+' · Carta';
  $('#business').textContent=menu.name;
  document.body.dataset.color=menu.color;
  $('#view').innerHTML=guestMarkup(menu);
  wireGuest($('#view'),menu);
}
if(location.hash.startsWith('#carta=')){
  try{customerMenu(readMenu(location.hash));}catch{notice('Este enlace de carta está incompleto. Solicita uno nuevo al establecimiento.');}
}else if(new URLSearchParams(location.search).get('vista')==='carta'){
  try{customerMenu(publicMenu(await load()));}catch{notice('No se pudo abrir la vista previa.');}
}else{
  try {state=await load();render();} catch {notice('No se pudieron leer los datos guardados.');}
  async function refreshService(){
    if(document.hidden||dialog.open||busy||!['Mesas','Comandas'].includes(page))return;
    try{
      const updated=await load();
      if(!dialog.open&&!busy&&['Mesas','Comandas'].includes(page)&&updated.version>state.version){state=updated;render();}
    }catch{/* Retry on the next refresh. */}
  }
  window.addEventListener('storage',refreshService);
  window.addEventListener('focus',refreshService);
  if(!local)setInterval(refreshService,5000);
}
