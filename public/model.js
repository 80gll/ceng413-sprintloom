// Pure business logic shared by the HTTP service and the standalone demo.
export class Problem extends Error {
  constructor(message, status = 422) { super(message); this.status = status }
}
export function requireThat(condition, message, code) {
  if (!condition) throw new Problem(message, code)
}
const text = (s, max = 120, required = true) => {
  const value = typeof s === 'string' ? s.trim() : ''
  requireThat((!required || value) && value.length <= max, 'Enter '+(required?'1':'0')+'–'+max+' characters.')
  return value
}
function oneOf(value, allowed) {
  requireThat(allowed.includes(value), 'Invalid selection.')
  return value
}
export function find(list, id) {
  const item = list.find(x => x.id === id)
  requireThat(item, 'Record not found in this project.', 404)
  return item
}
export const roles = ['Manager','Business analyst','QA analyst']
export const priorities = ['Critical','High','Medium','Low']
export const stages = ['Planned','Active','Closed']
export const marks = ['Not run','Passed','Failed','Blocked']
export const actions = {
  project:0, archive:0, epic:0, sprint:0, move:0, stage:0, requirement:1, test:2, copy:2, run:2
}
export function can(role, action) {
  return Object.hasOwn(actions,action) && (role === roles[0] || role === roles[actions[action]])
}
export function testStatus(results) {
  if (results.includes('Failed')) return 'Failed'
  if (results.length && results.every(x=>x==='Passed')) return 'Passed'
  if (results.includes('Blocked')) return 'Blocked'
  return 'Not run'
}
export function latest(p, test, sprintId) {
  const req = find(p.requirements,test.req)
  return p.runs.find(r=>r.test===test.id && r.testVersion===test.version &&
    r.reqVersion===req.version && r.sprint===(sprintId ?? req.sprint))
}
export function status(p, req) {
  const results = p.tests.filter(t=>t.req===req.id).map(t=>latest(p,t)?.result)
  if (results.includes('Failed')) return 'Failed'
  if (results.length && results.every(r=>r==='Passed')) return 'Verified'
  return 'Waiting'
}
export function summary(p, sprint) {
  if (sprint?.snapshot) return sprint.snapshot
  return p.requirements.filter(r=>!sprint || r.sprint===sprint.id)
    .map(r=>({ ...r, epicName:find(p.epics,r.epic).title, status:status(p,r) }))
}
export function empty() { return {next:1,projects:[]} }
export function apply(state, a, role=roles[0], now=new Date().toISOString()) {
  requireThat(a && Object.hasOwn(actions,a.type),'Unknown operation.',400)
  requireThat(can(role,a.type),'Your role cannot perform this action.',403)
  const title=()=>text(a.title), description=()=>text(a.description,1000,false)
  function save(list, fields) {
    if (a.id != null) return Object.assign(find(list,a.id),fields)
    const obj={id:state.next++,...fields}
    list.push(obj)
    return obj
  }
  if(a.type==='project') {
    if(a.id!=null) requireThat(!find(state.projects,a.id).archived,'Restore the project first.')
    const initial={archived:false,epics:[],requirements:[],tests:[],sprints:[],runs:[]}
    return save(state.projects,{...(a.id==null?initial:{}),title:title(),description:description()})
  }
  const p=find(state.projects,a.project)
  if(a.type==='archive') {p.archived=!p.archived; return p}
  requireThat(!p.archived,'Archived projects are read-only.',409)
  const requirement=id=>find(p.requirements,id)
  const sprint=id=>find(p.sprints,id)
  function editable(r) {
    requireThat(!r.sprint || sprint(r.sprint).stage!=='Closed','Move this requirement to the backlog first.',409)
  }
  switch(a.type) {
    case 'epic':
      return save(p.epics,{title:title(),description:description(),priority:oneOf(a.priority,priorities)})
    case 'requirement': {
      const prev=a.id==null?null:requirement(a.id)
      if(prev) editable(prev)
      return save(p.requirements,{title:title(),description:description(),epic:find(p.epics,a.epic).id,
        criteria:text(a.criteria,1500),priority:oneOf(a.priority,priorities),
        sprint:prev?.sprint??null,version:(prev?.version||0)+1})
    }
    case 'sprint': {
      const prev=a.id==null?null:sprint(a.id)
      requireThat(prev?.stage!=='Closed','This sprint is closed.')
      const valid=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) &&
        Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d)
      requireThat(valid(a.start)&&valid(a.end)&&a.end>=a.start,'Select a valid date range.')
      return save(p.sprints,{title:title(),description:description(),start:a.start,end:a.end,stage:prev?.stage||'Planned'})
    }
    case 'stage': {
      const s=sprint(a.id)
      requireThat(s.stage!=='Closed' && a.stage===stages[stages.indexOf(s.stage)+1],'Invalid sprint transition.',409)
      if(a.stage==='Active') requireThat(!p.sprints.some(x=>x.stage==='Active'),'Close the active sprint first.',409)
      if(a.stage==='Closed') s.snapshot=summary(p,s)
      s.stage=a.stage
      return s
    }
    case 'move': {
      const r=requirement(a.id)
      if(a.sprint!==null) requireThat(sprint(a.sprint).stage!=='Closed','Cannot add to a closed sprint.',409)
      r.sprint=a.sprint
      return r
    }
    case 'test': {
      const r=requirement(a.req)
      editable(r)
      const prev=a.id==null?null:find(p.tests,a.id)
      if(prev) {editable(requirement(prev.req));requireThat(prev.req===r.id,'Cannot move a test with history. Copy it instead.')}
      requireThat(Array.isArray(a.steps)&&a.steps.length>0&&a.steps.length<=30,'Use 1–30 ordered steps.')
      const steps=a.steps.map(x=>({action:text(x?.action,400),expected:text(x?.expected,400)}))
      return save(p.tests,{title:title(),description:description(),req:r.id,steps,version:(prev?.version||0)+1})
    }
    case 'copy': {
      const original=find(p.tests,a.id)
      const target=requirement(a.req??original.req)
      editable(target)
      const t={...structuredClone(original),id:state.next++,title:original.title.slice(0,113)+' (copy)',req:target.id,version:1}
      p.tests.push(t)
      return t
    }
    case 'run': {
      const t=find(p.tests,a.id),r=requirement(t.req)
      editable(r)
      if(r.sprint) requireThat(sprint(r.sprint).stage==='Active','Start the sprint before running tests.',409)
      requireThat(Array.isArray(a.results)&&a.results.length===t.steps.length,'Record one outcome per step.')
      const steps=t.steps.map((step,i)=>({...step,mark:oneOf(a.results[i]?.mark,marks),note:text(a.results[i]?.note,500,false)}))
      const run={id:state.next++,time:now,role,test:t.id,testName:t.title,testVersion:t.version,req:r.id,
        requirement:r.title,reqVersion:r.version,criteria:r.criteria,epic:find(p.epics,r.epic).title,
        sprint:r.sprint,sprintName:r.sprint?sprint(r.sprint).title:'Backlog',steps,result:testStatus(steps.map(x=>x.mark))}
      p.runs.unshift(run)
      return run
    }
  }
}
export function demo() {
  const state=empty()
  const add=(type,fields)=>apply(state,{type,project:1,...fields},roles[0])
  const p=add('project',{title:'Railway booking',description:'Release checks for a passenger booking service.'})
  const epics=['Journey search','Seat booking','Ticket delivery'].map((title,i)=>add('epic',{title,priority:priorities[i+1]}))
  const day=offset=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10)
  const s=add('sprint',{title:'Sprint 01',start:day(-3),end:day(10),description:'From station lookup to a valid ticket.'})
  add('stage',{id:s.id,stage:'Active'})
  const examples=[
    [1,'Prevent double booking','Only the first passenger may reserve a seat.','Reserve seat 12A','Try 12A in another session','Seat unavailable','Failed'],
    [0,'Filter direct routes','Only journeys without transfers appear.','Search Istanbul to Ankara','Select Direct','Every result has zero transfers','Passed'],
    [2,'Download a ticket','The PDF contains the booking reference.','Open a paid booking','Choose Download','Reference matches the booking',null],
    [1,'Release expired seats','Unpaid seats become available after the hold expires.','Hold seat 4B','Wait until expiry','Seat becomes available','Passed'],
    [0,'Reject past dates','Past departures cannot be booked.','Open the date picker','Select yesterday','The date is disabled','Passed'],
    [2,'Resend confirmation','A duplicate receipt retains the same reference.','Open the trip','Select Resend','One receipt is queued',null],
    [1,'Show carriage number','The summary includes the selected carriage.','Select a seat','Open summary','The carriage number is shown',null]]
  examples.forEach(([i,title,criteria,action,second,expected,mark],j)=>{
    const r=add('requirement',{title,criteria,epic:epics[i].id,priority:priorities[Math.min(j,3)]})
    if(j<6) add('move',{id:r.id,sprint:s.id})
    const t=add('test',{title:'Check '+title.toLowerCase(),req:r.id,steps:[{action,expected:'The requested view opens without an error.'},{action:second,expected}]})
    if(mark) apply(state,{type:'run',project:p.id,id:t.id,results:[{mark:'Passed'},{mark,note:mark==='Failed'?'Second session also received a reservation.':''}]},roles[2],new Date(Date.now()-(j+1)*120000).toISOString())
  })
  return state
}
