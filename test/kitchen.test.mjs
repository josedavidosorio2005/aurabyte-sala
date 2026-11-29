import test from 'node:test';
import assert from 'node:assert/strict';
import {apply,initialState,activeTickets,splitBill} from '../docs/domain.mjs';
const step=(s,type,extra={})=>apply(s,{table:1,type,...extra});
function order(){
  let s=step(initialState(),'open',{guests:2});
  s=step(s,'add',{item:1});
  return step(s,'add',{item:3});
}
test('Separa cocina y barra y envía solo las unidades nuevas de una mesa antigua',()=>{
  let s=step(order(),'dispatch');
  assert.deepEqual(activeTickets(s).map(t=>t.station),['Cocina','Barra']);
  assert.throws(()=>step(s,'dispatch'));
  assert.throws(()=>step(s,'subtract',{index:0}));
  s=step(s,'add',{item:1});
  s=step(s,'dispatch');
  assert.deepEqual(activeTickets(s)[2].lines,[{qty:1,name:'Arepas de chócolo'}]);
});
test('Una comanda pasa una sola vez por cada estado antes del cierre',()=>{
  let s=step(order(),'dispatch');
  assert.throws(()=>step(s,'pay',{method:'Efectivo'}));
  for(const ticket of activeTickets(s)){
    for(const from of ['Recibida','En preparación','Lista']){
      s=step(s,'advance',{ticket:ticket.id,from});
      assert.throws(()=>step(s,'advance',{ticket:ticket.id,from}));
    }
  }
  assert.equal(activeTickets(s).length,0);
  assert.equal(step(s,'pay',{method:'Efectivo'}).sales[0].total,26000);
});
test('Una estación personalizada tiene prioridad sobre la categoría',()=>{
  let s=order();
  s=step(s,'product',{...s.items[0],item:1,station:'Barra'});
  assert.equal(activeTickets(step(s,'dispatch')).length,1);
});
test('El reparto distribuye los pesos sobrantes y conserva el total',()=>{
  assert.deepEqual(splitBill(10000,3),[3334,3333,3333]);
  assert.throws(()=>splitBill(10000,0));
});
