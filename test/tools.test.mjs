import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,apply} from '../docs/domain.mjs';
import {answer,menuText,salesCsv} from '../docs/service-tools.mjs';
test('El asistente encuentra mesas libres según zona y puestos',()=>{
  const s=apply(initialState(),{type:'open',table:5,guests:3});
  const result=answer(s,'¿Mesa para 4 en terraza?');
  assert.match(result.text,/Mesa 06/);assert.doesNotMatch(result.text,/Mesa 05|Mesa 01/);
  assert.match(answer(s,'mesa para 8').text,/No hay/);
});
test('El resumen diario usa la fecha colombiana',()=>{
  const s=initialState();
  s.sales=[{closed:'2026-12-01T01:00:00Z',total:15000},{closed:'2026-12-01T06:00:00Z',total:12000}];
  assert.match(answer(s,'ventas de hoy','2026-12-01T04:00:00Z').text,/15.000/);
});
test('La carta compartida excluye los agotados y el CSV escapa texto de hoja de cálculo',()=>{
  const s=initialState();s.items[0].available=false;
  assert.doesNotMatch(menuText(s),/chócolo/);
  assert.match(answer(s,'productos agotados').text,/chócolo/);
  assert.match(salesCsv([{id:1,table:'=A1;"B"',closed:'2026-12-01',method:'Efectivo',total:5000}]),/"'=A1;""B"""/);
});

import {menuLink,readMenu} from '../docs/service-tools.mjs';
test('La vista del cliente conserva tildes y precios sin datos internos',()=>{
  const s=initialState();s.items[0].available=false;
  s.sales=[{table:'Información interna'}];
  const hash=new URL(menuLink(s,'https://example.com/')).hash;
  const shared=readMenu(hash);
  assert.deepEqual(Object.keys(shared).sort(),['color','items','name']);
  assert.ok(shared.items.some(i=>i.name==='Flan de café'));
  assert.ok(!shared.items.some(i=>i.name===s.items[0].name));
  assert.throws(()=>readMenu('#carta=incorrecto'));
});
