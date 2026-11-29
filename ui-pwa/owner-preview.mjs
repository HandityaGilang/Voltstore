import http from 'node:http';
import {readFileSync} from 'node:fs';
http.createServer((req,res)=>{if(!['/','/owner.html'].includes(new URL(req.url,'http://localhost').pathname)){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(readFileSync(new URL('owner.html',import.meta.url)));}).listen(8791,'127.0.0.1',()=>console.log('Owner preview: http://127.0.0.1:8791'));
