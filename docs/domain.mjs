const colors = ['Bosque', 'Terracota', 'Índigo'];
function requireValue(ok, message) { if (!ok) throw new Error(message); }
function label(value) {
  requireValue(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 60, 'Escribe un nombre de 1 a 60 caracteres.');
  return value.trim();
}
function integer(value, min, max) {
  requireValue(Number.isSafeInteger(value) && value >= min && value <= max, `Ingresa un número entero entre ${min} y ${max}.`);
  return value;
}
export function initialState() {
  const items = [
    ['Arepas de chócolo', 'Entradas', 14000], ['Trucha a la plancha', 'Fuertes', 38000],
    ['Limonada de coco', 'Bebidas', 12000], ['Cerveza artesanal', 'Bar', 15000],
    ['Flan de café', 'Postres', 11000], ['Papas criollas', 'Entradas', 9000]
  ];
  return {version: 0, business: {name: 'Casa Laurel', color: 'Bosque'}, sales: [],
    tables: Array.from({length: 8}, (_, i) => ({id: i+1, name: 'Mesa '+String(i+1).padStart(2,'0'), zone: i<4?'Salón':i<6?'Terraza':'Barra', seats: i<6?4:2, order:null})),
    items: items.map(([name, category, price], i) => ({id:i+1,name,category,price,available:true}))};
}
export function total(lines) { return lines.reduce((sum,line) => sum + line.price * line.qty, 0); }
export const stages = ['Recibida','En preparación','Lista','Entregada'];
export function stationFor(product) {
  return product.station || (/bebida|bar|coctel|cóctel|vino|cerveza/i.test(product.category) ? 'Barra' : 'Cocina');
}
export function activeTickets(state) {
  return state.tables.flatMap(table => (table.order?.tickets || [])
    .filter(ticket => ticket.stage !== 'Entregada')
    .map(ticket => ({...ticket,table:table.name,zone:table.zone})))
    .sort((a,b)=>a.id-b.id);
}
export function splitBill(amount, people) {
  integer(people,1,30);
  const base=Math.floor(amount/people);
  return Array.from({length:people},(_,i)=>base+(i<amount%people?1:0));
}
function dispatch(state, table, now) {
  requireValue(table?.order,'Selecciona una mesa abierta.');
  const batches=new Map();
  for (const line of table.order.lines) {
    const qty=line.qty-(line.sent||0);
    if (!qty) continue;
    const station=stationFor(state.items.find(item=>item.id===line.item));
    if (!batches.has(station)) batches.set(station,[]);
    batches.get(station).push({name:line.name,qty});
    line.sent=line.qty;
  }
  requireValue(batches.size,'La mesa no tiene productos nuevos para enviar.');
  table.order.tickets ||= [];
  for(const [station,lines] of batches) {
    state.ticketSequence=(state.ticketSequence||0)+1;
    table.order.tickets.push({id:state.ticketSequence,station,lines,stage:stages[0],created:now});
  }
}

export function apply(current, action, now = new Date().toISOString()) {
  const state = structuredClone(current);
  const {type} = action;
  const table = state.tables.find(row => row.id === action.table);
  const item = state.items.find(row => row.id === action.item);
  switch (type) {
    case 'business':
      requireValue(colors.includes(action.color), 'Selecciona un color válido.');
      state.business = {name:label(action.name),color:action.color}; break;
    case 'table': {
      const name = label(action.name);
      requireValue(!state.tables.some(row => row.name.toLowerCase() === name.toLowerCase()), 'Ya existe una mesa con ese nombre.');
      state.tables.push({id:state.tables.length+1,name,zone:label(action.zone),seats:integer(action.seats,1,30),order:null}); break;
    }
    case 'product': {
      requireValue(!action.item || item, 'Producto desconocido.');
      const values = {name:label(action.name),category:label(action.category),price:integer(action.price,1,10000000),available:action.available === true};
      const station=action.station ?? stationFor(item || values);
      requireValue(['Cocina','Barra'].includes(station),'Selecciona una estación válida.');
      values.station=station;
      if (item) Object.assign(item, values);
      else state.items.push({id:state.items.length+1,...values});
      break;
    }
    case 'open':
      requireValue(table && !table.order, 'La mesa debe estar libre.');
      table.order = {guests:integer(action.guests,1,table.seats),lines:[],opened:now}; break;
    case 'add': {
      requireValue(table?.order && item?.available, 'Revisa la mesa y la disponibilidad del producto.');
      const line = table.order.lines.find(row => row.item === item.id && row.price === item.price && row.name === item.name);
      if (line) line.qty = integer(line.qty+1,1,999);
      else table.order.lines.push({item:item.id,name:item.name,price:item.price,qty:1});
      break;
    }
    case 'subtract': {
      requireValue(table?.order, 'Selecciona una mesa abierta.');
      const lines = table.order.lines;
      const index = integer(action.index,0,lines.length-1);
      requireValue(lines[index].qty>(lines[index].sent||0),'Solo puedes retirar unidades pendientes de envío.');
      if (--lines[index].qty === 0) lines.splice(index,1);
      break;
    }
    case 'dispatch':
      dispatch(state,table,now); break;
    case 'advance': {
      const ticket=state.tables.flatMap(t=>t.order?.tickets||[]).find(ticket=>ticket.id===action.ticket);
      requireValue(ticket && ticket.stage===action.from && ticket.stage!==stages.at(-1),'Esta comanda ya cambió de estado.');
      ticket.stage=stages[stages.indexOf(ticket.stage)+1]; break;
    }
    case 'release':
      requireValue(table?.order && !table.order.lines.length, 'Solo se puede liberar una cuenta vacía.');
      table.order=null; break;
    case 'pay':
      requireValue(table?.order?.lines.length && ['Efectivo','Tarjeta','Transferencia'].includes(action.method), 'Revisa la cuenta y el medio de pago.');
      requireValue(!(table.order.tickets||[]).some(t=>t.stage!=='Entregada'),'Entrega las comandas antes de cerrar la mesa.');
      state.sales.push({id:state.sales.length+1,table:table.name,...table.order,method:action.method,closed:now,total:total(table.order.lines)});
      table.order=null; break;
    default: throw new Error('Operación desconocida.');
  }
  state.version++;
  return state;
}
