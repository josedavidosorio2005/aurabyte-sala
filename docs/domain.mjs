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
      if (--lines[index].qty === 0) lines.splice(index,1);
      break;
    }
    case 'release':
      requireValue(table?.order && !table.order.lines.length, 'Solo se puede liberar una cuenta vacía.');
      table.order=null; break;
    case 'pay':
      requireValue(table?.order?.lines.length && ['Efectivo','Tarjeta','Transferencia'].includes(action.method), 'Revisa la cuenta y el medio de pago.');
      state.sales.push({id:state.sales.length+1,table:table.name,...table.order,method:action.method,closed:now,total:total(table.order.lines)});
      table.order=null; break;
    default: throw new Error('Operación desconocida.');
  }
  state.version++;
  return state;
}
