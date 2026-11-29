import {total,activeTickets} from './domain.mjs?v=3';

export const money = value => new Intl.NumberFormat('es-CO',{
  style:'currency', currency:'COP', maximumFractionDigits:0
}).format(value);
const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const dayKey = value => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota'}).format(new Date(value));

export function menuText(state) {
  const available = state.items.filter(item => item.available);
  const categories = [...new Set(available.map(item => item.category))];
  return [state.business.name,...categories.map(category => [category,...available
    .filter(item => item.category===category).map(item => item.name+' · '+money(item.price))].join('\n'))].join('\n\n');
}

export function salesCsv(sales) {
  function cell(value) {
    const text=String(value);
    const safe=/^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'"+text : text;
    return '"'+safe.replaceAll('"','""')+'"';
  }
  const rows=[['Cuenta','Fecha UTC','Mesa','Medio de pago','Total COP'],
    ...sales.map(s=>[s.id,s.closed,s.table,s.method,s.total])];
  return '\uFEFF'+rows.map(row=>row.map(cell).join(';')).join('\r\n');
}

export function answer(state, question, now=new Date()) {
  const q=normalize(question);
  const occupied=state.tables.filter(t=>t.order);
  if(/comanda|preparaci[oó]n|para entregar|para llevar/.test(q)){
    const tickets=activeTickets(state).filter(t=>!q.includes('lista')||t.stage==='Lista');
    return {text:tickets.length?tickets.map(t=>t.table+' · '+t.station+' · '+t.stage).join('\n'):'No hay comandas que coincidan.',page:'Comandas'};
  }
  const product=state.items.find(i=>q.includes(normalize(i.name)));
  if(product) return {text:`${product.name} cuesta ${money(product.price)} y está ${product.available?'disponible':'agotado'}.`,page:'Carta'};
  if(/compart|whats|correo|export|excel|imprim/.test(q)) return {text:'En Integraciones puedes compartir la carta por WhatsApp o correo, imprimirla y exportar el historial de caja a CSV.',page:'Integraciones'};
  if(/agotad|disponib.*(plato|producto)|carta|menu|bebida/.test(q)) {
    const missing=/agotad/.test(q);
    const items=state.items.filter(i=>missing?!i.available:i.available);
    return {text:items.length?items.map(i=>missing?i.name:i.name+' · '+money(i.price)).join('\n'):missing?'Toda la carta está disponible.':'No hay productos disponibles.',page:'Carta'};
  }
  if(/caja|venta|vendid|vendim|factur|recaud|cobrad|ingres/.test(q)){
    const today=/hoy|dia/.test(q);
    const sales=state.sales.filter(s=>!today||dayKey(s.closed)===dayKey(now));
    return {text:`${today?'Hoy (hora de Colombia)':'En el historial'} hay ${sales.length} cuentas cerradas por ${money(sales.reduce((sum,s)=>sum+s.total,0))}.`,page:'Caja'};
  }
  if(/ocupad|servicio|abiert|consumo/.test(q)) {
    return {text:occupied.length?occupied.map(t=>t.name+' · '+money(total(t.order.lines))).join('\n'):'Todas las mesas están libres.',page:'Mesas'};
  }
  if(/mesa|libre|persona|puesto|comensal|terraza|barra|salon/.test(q)){
    const capacity=Number(q.match(/(?:para\s+|grupo de\s+)(\d+)|(\d+)\s*(?:personas|comensales|puestos)/)?.slice(1).find(Boolean)||1);
    const zone=[...new Set(state.tables.map(t=>t.zone))].find(z=>q.includes(normalize(z)));
    const free=state.tables.filter(t=>!t.order&&t.seats>=capacity&&(!zone||t.zone===zone)).sort((a,b)=>a.seats-b.seats);
    return {text:free.length?`Mesas libres${zone?' en '+zone:''}:\n`+free.map(t=>t.name+' · '+t.zone+' · '+t.seats+' puestos').join('\n'):'No hay mesas libres que cumplan esas condiciones.',page:'Mesas',zone:zone||''};
  }
  if(/marca|color|nombre|personaliz/.test(q))return {text:'En Personalizar puedes cambiar el nombre del establecimiento y elegir su paleta de color.',page:'Personalizar'};
  return {text:'Puedo consultar mesas, productos y ventas. Prueba «mesa para 4 en terraza», «productos agotados» o «ventas de hoy».'};
}

export function menuLink(state, location){
  const url=new URL(location);
  const items=state.items.filter(i=>i.available).map(({name,category,price})=>({name,category,price}));
  if(!items.length)throw Error('Agrega un producto disponible antes de compartir la carta.');
  const payload=JSON.stringify({name:state.business.name,color:state.business.color,items});
  url.hash='carta='+btoa(Array.from(new TextEncoder().encode(payload),b=>String.fromCharCode(b)).join(''));
  if(url.href.length>7800)throw Error('La carta es demasiado extensa para un enlace. Compártela por texto o PDF.');
  return url.href;
}
export function readMenu(hash){
  if(hash.length>7800)throw Error('Enlace de carta demasiado largo.');
  const data=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(hash.slice(7)),c=>c.charCodeAt(0))));
  const validName=value=>typeof value==='string'&&value.trim().length>0&&value.length<=60;
  if(!validName(data.name)||!Array.isArray(data.items)||!data.items.length||!data.items.every(i=>validName(i.name)&&validName(i.category)&&Number.isSafeInteger(i.price)&&i.price>0&&i.price<=10000000))throw Error('Carta inválida.');
  return data;
}
