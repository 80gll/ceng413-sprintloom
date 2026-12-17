import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {openStore} from './store.js'
import {Problem,requireThat} from './public/model.js'

const assets=new Map(['index.html','app.js','model.js','style.css'].map(file=>[
  file==='index.html'?'/':'/'+file,
  [file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html',readFileSync(new URL('./public/'+file,import.meta.url))]
]))
async function parse(req) {
  requireThat(req.headers['content-type']?.split(';')[0]==='application/json','JSON required.',415)
  requireThat(!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site']==='same-origin','Use the same origin.',403)
  let bytes=0
  const parts=[]
  for await(const chunk of req) {
    bytes+=chunk.length
    requireThat(bytes<=65536,'Request too large.',413)
    parts.push(chunk)
  }
  try {
    const obj=JSON.parse(Buffer.concat(parts))
    if(obj && typeof obj==='object' && !Array.isArray(obj)) return obj
  } catch {}
  throw new Problem('Malformed request.',400)
}
export function handler(store, production=false) {
  return async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    const send=(status,obj)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(obj))
    }
    const cookie=(value,age=2592000)=>res.setHeader('Set-Cookie','sl='+value+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(production?'; Secure':''))
    try {
      const path=req.url.split('?')[0]
      const key=req.headers.cookie?.match(/(?:^|;\s*)sl=([\w-]{32})(?:;|$)/)?.[1]
      if(req.method==='GET') {
        if(assets.has(path)) {
          const [mime,bytes]=assets.get(path)
          res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'})
          return res.end(bytes)
        }
        if(path==='/healthz'||path==='/health')return send(200,{status:'ok'})
        if(path==='/readyz') {
          try {await store.ping();return send(200,{ready:true})}
          catch {return send(503,{ready:false})}
        }
        if(path==='/api/state') {
          requireThat(key,'Open a workspace.',401)
          const data=await store.read(key)
          if(req.headers['if-none-match']==='"'+data.revision+'"') {res.writeHead(304);return res.end()}
          res.setHeader('ETag','"'+data.revision+'"')
          return send(200,data)
        }
      }
      if(req.method==='POST') {
        const body=await parse(req)
        if(path==='/api/create') {
          const code=await store.create(body.demo===true)
          cookie(code)
          return send(201,{...await store.read(code),code})
        }
        if(path==='/api/login') {
          requireThat(typeof body.code==='string'&&/^[\w-]{32}$/.test(body.code),'Invalid workspace key.',401)
          const data=await store.read(body.code)
          cookie(body.code)
          return send(200,data)
        }
        if(path==='/api/logout') {cookie('',0);return send(200,{ok:true})}
        if(path==='/api/change') {
          requireThat(key,'Open a workspace.',401)
          return send(200,await store.update(key,body.revision,body.action))
        }
      }
      return send(404,{error:'Route not found.'})
    } catch(e) {
      if(e instanceof Problem) return send(e.status,{error:e.message})
      console.error('Request failed',e.name,e.code||'unknown')
      return send(500,{error:'Storage unavailable. Please retry.'})
    }
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const production=process.env.NODE_ENV==='production'
  const store=await openStore({url:process.env.DATABASE_URL,file:process.env.SQLITE_PATH,production})
  const server=createServer(handler(store,production))
  server.requestTimeout=15000
  server.listen(Number(process.env.PORT||8080),production?'0.0.0.0':'127.0.0.1',()=>console.log('Sprintloom ready'))
  function shutdown() {
    setTimeout(()=>process.exit(1),20000).unref()
    server.close(async()=>{await store.close();process.exit(0)})
  }
  process.once('SIGTERM',shutdown)
  process.once('SIGINT',shutdown)
}
