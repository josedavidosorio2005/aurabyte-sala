import test from 'node:test';
import assert from 'node:assert/strict';
import {apply,initialState,photoFor} from '../docs/domain.mjs';
import {menuLink,readMenu,menuText,answer} from '../docs/service-tools.mjs';
const edit=(s,changes)=>apply(s,{...s.items[0],type:'product',item:1,...changes});
test('Oferta consistente en enlace, asistente, carta y nuevas unidades del pedido',()=>{
  let s=apply(initialState(),{type:'open',table:1,guests:2});
  const add={type:'add',table:1,item:1};
  s=apply(s,add);
  s=edit(s,{promo:10000,description:'Con queso',featured:true});
  const data=readMenu(new URL(menuLink(s,'https://example.org')).hash);
  assert.deepEqual([data.items[0].before,data.items[0].price],[14000,10000]);
  assert.equal(data.items[0].description,'Con queso');
  assert.match(menuText(s),/10.000/);assert.match(answer(s,s.items[0].name).text,/10.000/);
  s=apply(s,add);
  s=edit(s,{promo:null});
  s=apply(s,add);
  assert.deepEqual(s.tables[0].order.lines.map(l=>[l.price,l.qty]),[[14000,2],[10000,1]]);
});
test('Validación de promociones, fotos y contacto público',()=>{
  const s=initialState();
  for(const promo of [0,-1,14000,16000])assert.throws(()=>edit(s,{promo}));
  assert.throws(()=>edit(s,{photo:'javascript:alert(1)'}));
  const brand={type:'business',name:'Nácar',color:'Índigo',layout:'Lista',phone:'573001234567',intro:'Bar de barrio'};
  assert.throws(()=>apply(s,{...brand,phone:'un número'}));
  const shared=readMenu(new URL(menuLink(apply(s,brand),'https://example.org')).hash);
  assert.equal(shared.phone,brand.phone);assert.equal(shared.layout,'Lista');
  assert.equal(photoFor(s.items[0]),'./fotos/plato-1.webp');
  assert.equal(photoFor(edit(s,{photo:''}).items[0]),'');
});
test('Fotografías del negocio por URL y enlaces de carta anteriores',()=>{
  const s=edit(initialState(),{photo:'https://example.org/foto.jpg'});
  assert.equal(readMenu(new URL(menuLink(s,'https://example.org')).hash).items[0].photo,'https://example.org/foto.jpg');
  const legacy={name:'Bar',color:'Bosque',items:[{name:'Café',price:3000,category:'Bebida'}]};
  assert.deepEqual(readMenu('#carta='+Buffer.from(JSON.stringify(legacy)).toString('base64')),legacy);
});
