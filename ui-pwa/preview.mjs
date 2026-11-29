import http from 'node:http';
import {readFileSync} from 'node:fs';
const files={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/app.js':'app.js','/icon.svg':'icon.svg','/manifest.webmanifest':'manifest.webmanifest','/sw.js':'sw.js'};
const types={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',webmanifest:'application/manifest+json'};
http.createServer((req,res)=>{const path=new URL(req.url,'http://localhost').pathname;const name=files[path]||(/^\/assets\/icons\/[a-z-]+\.svg$/.test(path)?path.slice(1):null);if(!name){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',types[name.split('.').pop()]+'; charset=utf-8');res.setHeader('Cache-Control','no-cache');try{res.end(readFileSync(new URL(name,import.meta.url)));}catch{res.statusCode=404;res.end();}}).listen(8790,'127.0.0.1',()=>console.log('UI preview: http://127.0.0.1:8790'));
