import test from 'node:test';
import assert from 'node:assert/strict';
import {apply,initialState,total} from '../docs/domain.mjs';
const open={type:'open',table:1,guests:2};
const add={type:'add',table:1,item:1};
const pay={type:'pay',table:1,method:'Tarjeta'};
test('El precio de una línea se conserva después de editar la carta',()=>{
  let s=apply(apply(initialState(),open),add);
  s=apply(s,{type:'product',item:1,name:'Arepas',category:'Entradas',price:16000,available:true});
  s=apply(s,add);
  assert.equal(total(s.tables[0].order.lines),30000);
  s=apply(s,pay);
  assert.equal(s.sales[0].total,30000);
  assert.equal(s.tables[0].order,null);
  assert.throws(()=>apply(s,pay));
});
test('Rechaza exceso de comensales, duplicados y cobros vacíos',()=>{
  const s=initialState();
  assert.throws(()=>apply(s,{...open,guests:5}));
  const occupied=apply(s,open);
  assert.throws(()=>apply(occupied,open));
  assert.throws(()=>apply(occupied,pay));
  assert.equal(s.tables[0].order,null);
});
test('Un agotado desaparece de pedidos nuevos y permite corregir una línea previa',()=>{
  let s=apply(apply(initialState(),open),add);
  s=apply(s,{...s.items[0],item:1,type:'product',available:false});
  assert.throws(()=>apply(s,add));
  s=apply(s,{type:'subtract',table:1,index:0});
  assert.equal(apply(s,{type:'release',table:1}).tables[0].order,null);
});
test('Personaliza el local y crea zonas sin duplicar nombres de mesa',()=>{
  let s=apply(initialState(),{type:'business',name:'Bar Nácar',color:'Índigo'});
  const table={type:'table',name:'Ventana',zone:'Patio',seats:3};
  s=apply(s,table);
  assert.equal(s.business.name,'Bar Nácar');
  assert.equal(s.tables.at(-1).zone,'Patio');
  assert.throws(()=>apply(s,table));
});
