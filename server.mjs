import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {apply, initialState} from './docs/domain.mjs';

const db = new DatabaseSync(process.env.SALA_DB || 'sala.sqlite');
db.exec('CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, data TEXT NOT NULL)');
db.prepare('INSERT OR IGNORE INTO workspace VALUES (1,0,?)').run(JSON.stringify(initialState()));
const read = db.prepare('SELECT data FROM workspace WHERE id=1');
const update = db.prepare('UPDATE workspace SET version=?, data=? WHERE id=1 AND version=?');
const files = {'/':'index.html','/app.mjs':'app.mjs','/guest.mjs':'guest.mjs','/domain.mjs':'domain.mjs','/style.css':'style.css','/service-tools.mjs':'service-tools.mjs','/salon.webp':'salon.webp'};
for(let i=1;i<=6;i++) files['/fotos/plato-'+i+'.webp']='fotos/plato-'+i+'.webp';
const mime = {html:'text/html',mjs:'text/javascript',css:'text/css'};
const port = Number(process.env.PORT || 3000);
const server = http.createServer(async (req,res) => {
  function json(status, payload) {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(payload));
  }
  try {
    if (req.headers.host !== '127.0.0.1:'+port && req.headers.host !== 'localhost:'+port) return json(403,{error:'Host no permitido.'});
    if (req.url === '/api/state' && req.method === 'GET') return json(200,JSON.parse(read.get().data));
    if (req.url === '/api/actions' && req.method === 'POST') {
      if (req.headers.origin && req.headers.origin !== 'http://'+req.headers.host) return json(403,{error:'Origen no permitido.'});
      if (req.headers['content-type'] !== 'application/json') return json(415,{error:'Se requiere JSON.'});
      let body = '';
      for await (const chunk of req) {
        body += chunk.toString('binary');
        if (body.length > 150000) return json(413,{error:'Solicitud demasiado grande.'});
      }
      let next, version;
      try {
        const input = JSON.parse(Buffer.from(body,'binary').toString('utf8'));
        version = input.version;
        const current = JSON.parse(read.get().data);
        if (version !== current.version) return json(409,{error:'Otro cambio se guardó primero. Revisa la cuenta e intenta de nuevo.'});
        next = apply(current,input.action);
      } catch (error) { return json(400,{error:error.message}); }
      if (!update.run(next.version,JSON.stringify(next),version).changes) return json(409,{error:'Actualiza la vista.'});
      return json(200,next);
    }
    const path = req.url.split('?')[0];
    if (req.method !== 'GET' || !Object.hasOwn(files,path)) return json(404,{error:'Ruta desconocida.'});
    const file = files[path];
    if (file.endsWith('.webp')) {
      const image = await readFile(new URL('./docs/'+file,import.meta.url));
      res.writeHead(200,{'Content-Type':'image/webp'});
      return res.end(image);
    }
    let content = await readFile(new URL('./docs/'+file,import.meta.url),'utf8');
    if (file === 'index.html') content = content.replace('data-mode="demo"', 'data-mode="server"');
    res.writeHead(200,{'Content-Type':mime[file.split('.').pop()]+'; charset=utf-8','X-Content-Type-Options':'nosniff'});
    res.end(content);
  } catch { if (!res.headersSent) json(500,{error:'No se pudo completar la operación.'}); }
});
server.listen(port,'127.0.0.1',()=>console.log('Aurabyte Sala · http://127.0.0.1:'+port));
