import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('API: protege el cobro concurrente y conserva la venta después del reinicio',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'sala-'));
  const port=String(18000+Math.floor(Math.random()*20000));
  const base='http://127.0.0.1:'+port;
  let processHandle;
  async function start(){
    processHandle=spawn(process.execPath,['server.mjs'],{env:{...process.env,SALA_DB:join(folder,'test.sqlite'),PORT:port}});
    await Promise.race([once(processHandle.stdout,'data'),once(processHandle,'exit').then(()=>{throw Error('No se pudo iniciar el servidor');})]);
  }
  async function stop(){
    if (!processHandle || processHandle.exitCode!==null || processHandle.signalCode) return;
    const end=once(processHandle,'exit');processHandle.kill();await end;
  }
  const post=(version,action)=>fetch(base+'/api/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version,action})});
  try{
    await start();
    assert.equal((await post(0,{type:'open',table:1,guests:2})).status,200);
    assert.equal((await post(1,{type:'add',table:1,item:2})).status,200);
    const pay=()=>post(2,{type:'pay',table:1,method:'Efectivo'});
    assert.deepEqual((await Promise.all([pay(),pay()])).map(r=>r.status).sort(),[200,409]);
    await stop();await start();
    const s=await (await fetch(base+'/api/state')).json();
    assert.equal(s.sales.length,1);assert.equal(s.sales[0].total,38000);
    assert.equal(s.tables[0].order,null);
  }finally{await stop();await rm(folder,{recursive:true,force:true});}
});
