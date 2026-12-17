import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,demo,empty,roles,status,summary,testStatus,latest} from '../public/model.js'

for(const [input,expected] of [
  [[], 'Not run'],[['Passed','Passed'],'Passed'],[['Passed','Not run'],'Not run'],
  [['Blocked','Failed'],'Failed'],[['Blocked','Passed'],'Blocked'],[['Failed','Passed'],'Failed']
]) test('Step aggregation '+JSON.stringify(input),()=>assert.equal(testStatus(input),expected))

function example(){
  const state=demo(),p=state.projects[0],t=p.tests[0],r=p.requirements[0],s=p.sprints[0]
  const update=(type,fields,role)=>apply(state,{project:p.id,...fields,type},role)
  const run=(id,mark)=>update('run',{id,results:[{mark:'Passed'},{mark}]},roles[2])
  return {state,p,t,r,s,update,run}
}
test('Zero cases, one new case, pass, failure and recovery',()=>{
  const {p,r,t,run,update,s}=example()
  const fresh=update('requirement',{title:'New',criteria:'Check',priority:'High',epic:r.epic},roles[1])
  assert.equal(status(p,fresh),'Waiting')
  const copy=update('copy',{id:t.id,req:fresh.id},roles[2])
  assert.notEqual(copy.steps,t.steps)
  assert.equal(latest(p,copy),undefined)
  run(copy.id,'Passed')
  assert.equal(status(p,fresh),'Verified')
  run(t.id,'Passed')
  const second=update('copy',{id:t.id})
  assert.equal(status(p,r),'Waiting')
  run(second.id,'Failed')
  assert.equal(summary(p,s)[0].status,'Failed')
  run(second.id,'Passed')
  assert.equal(summary(p,s)[0].status,'Verified')
})
test('Edits invalidate stale outcomes and preserve original evidence',()=>{
  const {p,r,t,run,update}=example()
  const old=latest(p,t)
  update('test',{...t,title:'Changed'})
  assert.equal(status(p,r),'Waiting')
  assert.notEqual(old.testName,t.title)
  assert.match(old.steps[1].note,/Second session/)
  run(t.id,'Passed')
  update('requirement',{...r,criteria:'New conditions'})
  assert.equal(status(p,r),'Waiting')
  assert.notEqual(old.criteria,r.criteria)
})
test('Sprint lifecycle and snapshot isolation',()=>{
  const {p,r,t,run,update,s}=example()
  const other=update('sprint',{title:'Next',start:s.start,end:s.end})
  assert.throws(()=>update('stage',{id:other.id,stage:'Active'}))
  update('stage',{id:s.id,stage:'Closed'})
  assert.throws(()=>run(t.id,'Passed'))
  update('move',{id:r.id,sprint:null})
  assert.equal(summary(p,s)[0].status,'Failed')
  assert.throws(()=>update('move',{id:r.id,sprint:s.id}))
  update('move',{id:r.id,sprint:other.id})
  assert.throws(()=>run(t.id,'Passed'))
  update('stage',{id:other.id,stage:'Active'})
  assert.equal(status(p,r),'Waiting')
  run(t.id,'Passed')
  assert.equal(status(p,r),'Verified')
  assert.equal(summary(p,s)[0].status,'Failed')
})
test('Reject invalid data and foreign references',()=>{
  const {p,r,t,update}=example()
  assert.throws(()=>update('run',{id:t.id,results:[{mark:'Failed'}]}))
  assert.throws(()=>update('test',{...t,steps:[]}))
  assert.throws(()=>update('requirement',{...r,criteria:'   '}))
  assert.throws(()=>update('sprint',{title:'Bad',start:'2026-02-30',end:'2026-03-01'}))
  const q=update('project',{title:'Another'})
  assert.throws(()=>update('requirement',{project:q.id,epic:r.epic,criteria:'Ready',title:'Cross',priority:'High'}))
  assert.equal(p.requirements.length,7)
})
test('Project edit, archive and restore',()=>{
  const state=empty(), p=apply(state,{type:'project',title:'First'})
  apply(state,{type:'project',id:p.id,title:'Renamed'})
  assert.equal(p.title,'Renamed')
  const toggle=()=>apply(state,{type:'archive',project:p.id})
  toggle()
  const add=()=>apply(state,{type:'epic',project:p.id,title:'Search',priority:'Low'})
  assert.throws(add)
  toggle()
  const e=add()
  apply(state,{type:'epic',project:p.id,id:e.id,title:'Search',priority:'High'})
  assert.equal(e.priority,'High')
})
test('Role restrictions apply to commands',()=>{
  const {r,update}=example()
  assert.throws(()=>update('requirement',{...r},roles[2]),{status:403})
  assert.throws(()=>update('run',{},roles[1]),{status:403})
  assert.throws(()=>update('archive',{},roles[2]),{status:403})
  assert.throws(()=>update('delete',{}),{status:400})
})
