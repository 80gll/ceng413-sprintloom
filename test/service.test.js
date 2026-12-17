import assert from 'node:assert/strict'
import test from 'node:test'
import {Readable} from 'node:stream'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {handler} from '../server.js'
import {openStore} from '../store.js'

async function request(store,url,body,headers={}) {
  const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
  Object.assign(req,{method:body?'POST':'GET',url,headers:{'content-type':'application/json',...headers}})
  const response={headers:{},setHeader(k,v){this.headers[k]=v},writeHead(n,h){this.status=n;Object.assign(this.headers,h)},end(raw){if(raw)this.data=JSON.parse(raw)}}
  await handler(store,true)(req,response)
  return response
}
test('Liveness, readiness and invalid API calls',async()=>{
  const db=await openStore({file:':memory:'})
  try{
    assert.equal((await request(db,'/healthz')).status,200)
    assert.equal((await request(db,'/readyz')).status,200)
    assert.equal((await request(db,'/api/state')).status,401)
    assert.equal((await request(db,'/api/create',{}, {'sec-fetch-site':'cross-site'})).status,403)
    assert.equal((await request(db,'/api/create',{}, {'content-type':'text/plain'})).status,415)
    assert.equal((await request(db,'/api/create',{big:'x'.repeat(70000)})).status,413)
    assert.equal((await request(db,'/secret')).status,404)
  }finally{await db.close()}
  assert.equal((await request(db,'/readyz')).status,503)
  await assert.rejects(openStore({production:true}),/DATABASE_URL/)
})
test('API authentication, role rotation, stale writes and isolation',async()=>{
  const db=await openStore({url:process.env.TEST_DATABASE_URL,file:':memory:'})
  try {
    const created=await request(db,'/api/create',{demo:true})
    assert.equal(created.status,201)
    const cookie=created.headers['Set-Cookie']
    assert.match(cookie,/HttpOnly.*SameSite=Strict.*Secure/)
    const owner={cookie}, first=await request(db,'/api/state',null,owner)
    assert.equal(first.data.code,undefined)
    const invite=revision=>request(db,'/api/change',{revision,action:{type:'invite',role:'QA analyst'}},owner)
    const issued=await invite(1)
    const login=await request(db,'/api/login',{code:issued.data.code})
    assert.equal(login.data.role,'QA analyst')
    const qa={cookie:login.headers['Set-Cookie']}
    const denied=await request(db,'/api/change',{revision:2,action:{type:'archive',project:1}},qa)
    assert.equal(denied.status,403)
    const run=await request(db,'/api/change',{revision:2,action:{type:'run',project:1,id:first.data.state.projects[0].tests[0].id,results:[{mark:'Passed'},{mark:'Passed'}]}},qa)
    assert.equal(run.data.state.projects[0].runs[0].result,'Passed')
    assert.equal((await invite(2)).status,409)
    assert.equal((await invite(3)).status,200)
    assert.equal((await request(db,'/api/state',null,qa)).status,401)
    assert.equal((await db.read(await db.create(false))).state.projects.length,0)
    assert.equal((await request(db,'/api/state',null,{...owner,'if-none-match':'"4"'})).status,304)
  } finally {await db.close()}
})
test('Reopening the database preserves the project',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'sprintloom-'))
  const options={file:join(dir,'db.sqlite'),url:process.env.TEST_DATABASE_URL}
  let db=await openStore(options)
  try {
    const key=await db.create(false)
    await db.update(key,1,{type:'project',title:'Persisted'})
    await db.close()
    db=await openStore(options)
    assert.equal((await db.read(key)).state.projects[0].title,'Persisted')
  } finally {await db.close();rmSync(dir,{recursive:true,force:true})}
})
