import {apply,demo,find,status,latest,summary,roles,priorities,marks,can} from './model.js'
const offline=false
const $=q=>document.querySelector(q)
const app=$('#app'),dlg=$('#dialog')
const h=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const keyOf=(prefix,id)=>prefix+'-'+String(id).padStart(2,'0')
const hint=s=>`<p class="quiet">${h(s)}</p>`
const badge=s=>`<span class="badge ${s.split(' ')[0]}">${h(s)}</span>`
const btn=(label,cmd,id='',cls='')=>`<button type="button" data-cmd="${cmd}" data-id="${id}" class="${cls}">${h(label)}</button>`
const select=(name,list,value,caption)=>`<select aria-label="${caption||name}" name="${name}">${list.map(o=>{
  const [id,title]=typeof o==='object'?[o.id,o.title]:[o,o]
  return `<option value="${h(id)}" ${String(id)===String(value)?'selected':''}>${h(title)}</option>`
}).join('')}</select>`
const logo=`<div class="logo"><svg viewBox="0 0 40 40" width="32" height="32" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M6 14L17 4h14M5 25L26 5M11 35L34 13M22 35l12-11"/></svg>Sprintloom</div>`
const pages=['Sprint board','Requirements','Test cases','Sprints','Epics','Run history','Projects']
const paths=['M3 4h18v16H3z M9 4v16 M15 4v16','M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1','M4 4h16v16H4z M8 12l3 3 5-6','M3 7h16l-4-4m6 14H5l4 4','M2 8l10-5 10 5-10 5zM2 13l10 5 10-5M2 17l10 5 10-5','M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v6l4 2','M3 6h7l2 3h9v11H3z']
let data,pid,sid,page=0,filters={},busy=false,timer
const project=()=>data.state.projects.find(x=>x.id===pid)
const allowed=type=>can(data.role,type)&&(!project()?.archived||type==='project'||type==='archive')
const addButton=(name,type,id='',cls='primary')=>allowed(({assign:'move',linked:'test'})[type]||type)?btn(name,type,id,cls):''
const currentSprint=p=>p.sprints.find(s=>s.id===sid)||p.sprints.find(s=>s.stage==='Active')||p.sprints.at(-1)
function notify(msg) {
  clearTimeout(timer)
  $('#notice').textContent=msg
  timer=setTimeout(()=>$('#notice').textContent='',4000)
}
function show(title,html,save,callback) {
  dlg.innerHTML=`<form><header><h2>${h(title)}</h2>${btn('×','close','','x')}</header>${html}<p class="error" role="alert"></p>
    <footer>${btn(save?'Cancel':'Close','close')}${save?`<button class="primary">${h(save)}</button>`:''}</footer></form>`
  if(!dlg.open) dlg.showModal()
  dlg.scrollTop=0
  dlg.querySelector('form').onsubmit=e=>{ e.preventDefault(); perform(()=>callback(new FormData(e.target))) }
}
function landing(){
  app.innerHTML=`<main class="landing">${logo}<h1>Trace a requirement<br>to its last test.</h1>
    <p>Plan sprints, record each step and see what still needs work.</p>
    <div class="row">${btn('Explore sample project','sample','','primary')+btn('New workspace','new')}</div>
    <form id="login"><label>Return or join with a workspace key<input type="password" name="code" required autocomplete="off" placeholder="Paste your private key"></label><button>Open workspace</button></form></main>`
  $('#login').onsubmit=e=>{e.preventDefault();perform(()=>enter('login',{code:new FormData(e.target).get('code').trim()}))}
}
function bar(p) {
  return `<aside>${logo}<small>WORKSPACE</small>
    ${select('project',data.state.projects.map(r=>({...r,title:(r.archived?'[Archived] ':'')+r.title})),pid,'Select project')}
    <nav>${pages.map((title,i)=>`<button data-cmd="nav" data-id="${i}" class="${page===i?'chosen':''}" ${!p&&i!==6?'disabled':''}><svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[i]}"/></svg>${title}</button>`).join('')}</nav>
    <div class="team"><small>${offline?'LOCAL PREVIEW':'SIGNED IN AS'}</small>${h(data.role)}
    ${offline?'':(data.role===roles[0]?btn('Manage keys','invite'):'')+btn('Sign out','logout')}</div></aside>`
}
function item(title,sub,right,cmd,id){
  return `<article class="item"><div>${cmd?btn(title,cmd,id,'plain'):`<b>${h(title)}</b>`}${hint(sub)}</div><div class="row">${right}</div></article>`
}
const counts=['Waiting','Failed','Verified']
function board(p){
  const s=currentSprint(p)
  if(!s) return hint('Create a sprint and assign requirements to see the board.')+addButton('New sprint','sprint')
  sid=s.id
  const rows=summary(p,s),total=rows.length,groups=counts.map(c=>rows.filter(r=>r.status===c))
  const verified=groups[2].length,percent=total?Math.round(100*verified/total):0
  return `<div class="row between"><div class="row">${select('boardSprint',p.sprints,sid,'Board sprint')}${badge(s.stage)}<span class="quiet">${s.start} → ${s.end}</span></div>
    ${s.stage==='Closed'?'Snapshot at close':addButton('Manage scope','move')}</div>
    <section class="metrics"><div><small>VERIFIED</small><strong>${percent}%</strong><progress max="${total||1}" value="${verified}"></progress></div>
    ${['In scope','Pending checks','Failed','Verified'].map((t,i)=>`<div><small>${t}</small><strong>${[total,...groups.map(g=>g.length)][i]}</strong></div>`).join('')}</section>
    <section class="columns">${groups.map((g,i)=>`<section><header>${badge(counts[i])}<b>${g.length}</b></header>${g.map(r=>{
      const tests=p.tests.filter(t=>t.req===r.id)
      return `<article class="card"><header><code>${keyOf('FR',r.id)}</code>${badge(r.priority)}</header>
        ${btn(r.title,s.stage==='Closed'?'snapshot':'detail',r.id,'plain')}${hint(r.epicName)}
        <footer>${s.stage==='Closed'?'At close':tests.filter(t=>latest(p,t)?.result==='Passed').length+' / '+tests.length+' tests passed'}
        ${s.stage==='Active'&&tests.length&&allowed('run')?btn('Run →','run',tests[0].id,'link'):''}</footer></article>`
    }).join('')||hint('No requirements')}</section>`).join('')}</section>`
}
function render(){
  if(!data)return landing()
  const list=data.state.projects
  if(!project()){pid=list.find(v=>!v.archived)?.id??list[0]?.id;sid=null}
  const p=project()
  if(!p)page=6
  const configs=[['Requirement','requirement'],['Requirement','requirement'],['Test case','test'],['Sprint','sprint'],['Epic','epic'],[],['Project','project']]
  const [label,type]=configs[page]
  let body=''
  if(page===0) body=board(p)
  if(page===1){
    const all=(title,opts)=>[{id:'',title:'All '+title},...opts]
    body=`<div class="filters"><input name="search" aria-label="Search requirements" placeholder="Search requirements…" value="${h(filters.search)}">
    ${select('epicFilter',all('epics',p.epics),filters.epicFilter)+select('priorityFilter',all('priorities',priorities),filters.priorityFilter)+select('statusFilter',all('statuses',counts),filters.statusFilter)+select('sprintFilter',all('sprints',[{id:'backlog',title:'Backlog'},...p.sprints]),filters.sprintFilter)}</div><div id="results"></div>`
  }
  if(page===2)body=p.tests.map(t=>item(t.title,keyOf('TC',t.id)+' · '+find(p.requirements,t.req).title+' · '+t.steps.length+' steps',badge(latest(p,t)?.result||'Not run')+addButton('Copy','copy',t.id,'')+addButton('Run','run',t.id),'testView',t.id)).join('')||hint('Add a requirement, then write a test case.')
  if(page===3)body=p.sprints.map(s=>item(s.title,s.start+' → '+s.end+' · '+summary(p,s).length+' requirements · '+s.description,
    badge(s.stage)+(s.stage==='Closed'?'':addButton('Edit','sprint',s.id,'')+addButton('Scope','move',s.id,'')+addButton(s.stage==='Active'?'Close sprint':'Start sprint','stage',s.id)),'board',s.id)).join('')||hint('Create a sprint to plan work.')
  if(page===4)body=p.epics.map(e=>item(e.title,p.requirements.filter(r=>r.epic===e.id).length+' requirements · '+e.description,badge(e.priority)+addButton('Edit','epic',e.id,''),'epicList',e.id)).join('')||hint('Add the first epic to start organizing requirements.')
  if(page===5)body=p.runs.map(r=>item(r.testName,new Date(r.time).toLocaleString()+' · '+r.sprintName+' · '+r.role,badge(r.result)+btn('Details','history',r.id),'history',r.id)).join('')||hint('Saved test runs will appear here.')
  if(page===6)body=list.map(q=>item(q.title,(q.archived?'Archived · ':'')+q.requirements.length+' requirements · '+q.description,(q.archived?'':addButton('Edit','project',q.id,''))+addButton(q.archived?'Restore':'Archive','archive',q.id,''),'open',q.id)).join('')||hint('Start by creating your first project.')
  app.innerHTML=bar(p)+`<main><header class="top"><span>${h(p?.title||'Workspace')} / ${pages[page]}</span><span id="sync">${offline?'Local demo':'Connected'}</span></header>
    <div class="wrap"><header class="title"><h1>${pages[page]}</h1>${type?addButton('+ '+label,type):''}</header>
    ${p?.archived?hint('Archived project · Restore it in Projects to make changes.'):''}${body}</div></main>`
  if(page===1)results()
}
function results(){
  const p=project(),f=filters
  $('#results').innerHTML=p.requirements.filter(r=>
    (!f.epicFilter||r.epic===+f.epicFilter)&&(!f.priorityFilter||r.priority===f.priorityFilter)&&
    (!f.statusFilter||status(p,r)===f.statusFilter)&&(!f.sprintFilter||String(r.sprint||'backlog')===f.sprintFilter)&&
    [r.title,r.criteria,r.description,keyOf('FR',r.id)].join(' ').toLowerCase().includes((f.search||'').toLowerCase())
  ).map(r=>item(r.title,[keyOf('FR',r.id),find(p.epics,r.epic).title,r.sprint?find(p.sprints,r.sprint).title:'Backlog',p.tests.filter(t=>t.req===r.id).length+' tests'].join(' · '),
    badge(r.priority)+badge(status(p,r))+btn('Open','detail',r.id),'detail',r.id)).join('')||hint('No matching requirements.')
}
const field=(name,label,value='',kind='text',max=120,required=true)=>`<label>${label}${kind==='area'?`<textarea name="${name}" maxlength="${max}" ${required?'required':''}>${h(value)}</textarea>`:`<input type="${kind}" name="${name}" value="${h(value)}" maxlength="${max}" ${required?'required':''}>`}</label>`
const choice=(name,label,list,value)=>`<label>${label}${select(name,list,value,label)}</label>`
const paragraph=v=>`<p class="prose">${h(v)}</p>`
function stepRow(step={}){
  return `<li>${field('action','Action',step.action,'text',400)+field('expected','Expected result',step.expected,'text',400)}
  <div class="row">${btn('↑ Up','up')+btn('↓ Down','down')+btn('Remove','remove')}</div></li>`
}
function edit(type,id,parent){
  const p=project()
  const [title,list]=({project:['project',data.state.projects],epic:['epic',p?.epics],requirement:['requirement',p?.requirements],sprint:['sprint',p?.sprints],test:['test case',p?.tests]})[type]
  const v=id?find(list,id):{}
  let html=field('title','Title',v.title)+field('description',type==='test'?'Preconditions (optional)':'Description (optional)',v.description,'area',1000,false)
  if(type==='epic'||type==='requirement')html+=choice('priority','Priority',priorities,v.priority||'Medium')
  if(id&&['requirement','test'].includes(type))html+=hint('Saving creates a new version. Run the affected tests again to verify it.')
  if(type==='requirement'){
    if(!p.epics.length)return show('An epic is required',hint('Ask a manager to add an epic in Epics.')+addButton('New epic','epic'))
    html+=choice('epic','Epic',p.epics,v.epic)+field('criteria','Acceptance criteria',v.criteria,'area',1500)
  }
  if(type==='sprint')html+=field('start','Start date',v.start,'date')+field('end','End date',v.end,'date')
  if(type==='test'){
    if(!p.requirements.length)return show('A requirement is required',hint('Write a functional requirement before linking tests.')+addButton('New requirement','requirement'))
    html+=choice('req','Requirement',id?[find(p.requirements,v.req)]:p.requirements,v.req||parent)+
      `<h3>Ordered steps</h3><ol id="steps">${(v.steps||[{}]).map(stepRow).join('')}</ol>`+btn('+ Add step','step')
  }
  show((id?'Edit ':'New ')+title,html,'Save',async f=>{
    const a={type,id:id||undefined,title:f.get('title'),description:f.get('description'),priority:f.get('priority')}
    if(type==='sprint')Object.assign(a,{start:f.get('start'),end:f.get('end')})
    if(type==='requirement')Object.assign(a,{epic:+f.get('epic'),criteria:f.get('criteria')})
    if(type==='test')Object.assign(a,{req:+f.get('req'),steps:f.getAll('action').map((action,i)=>({action,expected:f.getAll('expected')[i]}))})
    await change(a)
  })
}
function detail(id){
  const p=project(),r=find(p.requirements,id)
  const tests=p.tests.filter(t=>t.req===id)
  show(r.title,badge(status(p,r))+hint(find(p.epics,r.epic).title+' · '+keyOf('FR',id)+' · v'+r.version)+paragraph(r.description)+
  '<h3>Acceptance criteria</h3>'+paragraph(r.criteria)+`<div class="row">${addButton('Edit','requirement',id,'')+addButton('Assign sprint','assign',id,'')+addButton('+ Test case','linked',id)}</div>`+
  '<h3>Linked tests</h3>'+ (tests.map(t=>item(t.title,t.steps.length+' steps',badge(latest(p,t)?.result||'Not run')+addButton('Run','run',t.id),'testView',t.id)).join('')||hint('No tests linked.')))
}
function runDialog(id){
  const p=project(),t=find(p.tests,id),r=find(p.requirements,t.req)
  if(r.sprint&&find(p.sprints,r.sprint).stage!=='Active')return show('Sprint is not active',hint('Start a planned sprint or move the requirement to an open sprint.'))
  show('Run · '+t.title,hint(r.title)+paragraph(r.criteria)+(t.description?paragraph('Preconditions — '+t.description):'')+
    t.steps.map((s,i)=>`<fieldset><legend>Step ${i+1}</legend><b>${h(s.action)}</b>${paragraph('Expected — '+s.expected)+choice('mark','Outcome',marks)+field('note','Actual result or evidence (optional)','','area',500,false)}</fieldset>`).join(''),
    'Save run',f=>change({type:'run',id,results:f.getAll('mark').map((mark,i)=>({mark,note:f.getAll('note')[i]}))}))
}
function navigate(index){
  filters={};page=index;dlg.close();render()
}
async function command(cmd,id,node){
  const p=project()
  if(['project','epic','requirement','test','sprint'].includes(cmd))return edit(cmd,id)
  switch(cmd){
    case 'new':return enter('create',{demo:false})
    case 'sample':return enter('create',{demo:true})
    case 'close':return dlg.close()
    case 'nav':return navigate(id)
    case 'open':pid=id;sid=null;return navigate(0)
    case 'board':sid=id;return navigate(0)
    case 'epicList':filters={epicFilter:id};page=1;return render()
    case 'detail':return detail(id)
    case 'linked':return edit('test',0,id)
    case 'step':
      if($('#steps').children.length>=30)throw Error('Maximum 30 steps.')
      return $('#steps').insertAdjacentHTML('beforeend',stepRow())
    case 'up':case 'down':case 'remove':{
      const li=node.closest('li')
      if(cmd==='remove'&&li.parentNode.children.length>1)li.remove()
      if(cmd==='up'&&li.previousElementSibling)li.previousElementSibling.before(li)
      if(cmd==='down'&&li.nextElementSibling)li.nextElementSibling.after(li)
      return
    }
    case 'copy':{
      const t=find(p.tests,id)
      return show('Copy test case',hint(t.title)+choice('req','Link the copy to',p.requirements,t.req),'Create copy',f=>change({type:'copy',id,req:+f.get('req')}))
    }
    case 'testView':{
      const t=find(p.tests,id)
      return show(t.title,hint(keyOf('TC',id)+' · v'+t.version)+btn(find(p.requirements,t.req).title,'detail',t.req,'link')+paragraph(t.description)+
        '<ol>'+t.steps.map(s=>`<li><b>${h(s.action)}</b>${paragraph(s.expected)}</li>`).join('')+'</ol><div class="row">'+
        addButton('Edit','test',id,'')+addButton('Copy','copy',id,'')+addButton('Run','run',id)+'</div><h3>Previous runs</h3>'+
        (p.runs.filter(r=>r.test===id).map(r=>item(new Date(r.time).toLocaleString(),r.sprintName,badge(r.result),'history',r.id)).join('')||hint('No executions yet.')))
    }
    case 'history':{
      const r=find(p.runs,id)
      return show(r.testName,badge(r.result)+hint(new Date(r.time).toLocaleString()+' · '+r.role+' · '+r.sprintName)+
        paragraph(r.epic+' → '+r.requirement+' (v'+r.reqVersion+') → '+keyOf('TC',r.test)+' (v'+r.testVersion+')')+
        paragraph(r.criteria)+'<ol>'+r.steps.map(s=>`<li>${badge(s.mark)} ${h(s.action)}${paragraph('Expected — '+s.expected)+paragraph(s.note)}</li>`).join('')+'</ol>')
    }
    case 'snapshot':{
      const r=find(currentSprint(p).snapshot,id)
      return show(r.title,badge(r.status)+hint('At close · '+r.epicName)+paragraph(r.criteria))
    }
    case 'run':return runDialog(id)
    case 'assign': case 'move': {
      const one=cmd==='assign',s=one?null:(id?find(p.sprints,id):currentSprint(p))
      if(!p.requirements.length)return show('No requirements',addButton('New requirement','requirement'))
      const r=one?find(p.requirements,id):p.requirements[0]
      const target=[{id:'',title:'Backlog (remove from sprint)'},...p.sprints.filter(v=>v.stage!=='Closed')]
      return show('Sprint assignment',(one?paragraph(r.title):choice('req','Requirement',p.requirements.map(v=>({...v,title:v.title+' · '+(v.sprint?find(p.sprints,v.sprint).title:'Backlog')}))))+
        choice('sprint','Move to',target,s?.id??r.sprint)+hint('Results are tracked separately for each sprint.'),'Move',f=>change({type:'move',id:one?id:+f.get('req'),sprint:+f.get('sprint')||null}))
    }
    case 'stage':{
      const s=find(p.sprints,id),stage=s.stage==='Active'?'Closed':'Active'
      return show(s.title,hint(stage==='Closed'?'Closing freezes this board permanently.':'Only one sprint can be active at a time.'),stage==='Closed'?'Close sprint':'Start sprint',()=>change({type:'stage',id,stage}))
    }
    case 'archive':return show('Change project status',hint(find(data.state.projects,id).title),find(data.state.projects,id).archived?'Restore':'Archive',()=>change({type:'archive',id}))
    case 'invite':return show('Role access',choice('role','Workspace role',roles.slice(1))+hint('A new key immediately replaces the previous key for that role across this workspace. Share it privately.'),'Issue key',f=>change({type:'invite',role:f.get('role')}))
    case 'logout':return show('Sign out',hint('You need your private workspace key to return.'),'Sign out',async()=>{await api('logout',{});data=null;pid=sid=null;dlg.close();landing()})
  }
}
async function api(path,body){
  const res=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{headers:data?{'If-None-Match':'"'+data.revision+'"'}:{}})
  if(res.status===304)return null
  const value=await res.json()
  if(!res.ok)throw Object.assign(Error(value.error),{status:res.status})
  return value
}
function keyDialog(code,role){
  show(role+' key',hint('Save this private key now. It is shown once. Use it to reopen this workspace.')+`<input readonly aria-label="Workspace key" value="${h(code)}">`)
}
async function enter(path,body){
  data=await api(path,body)
  pid=sid=null
  navigate(0)
  if(data.code){keyDialog(data.code,data.role);delete data.code}
}
async function change(a){
  a.project=pid
  let saved
  if(offline){
    saved=structuredClone(data)
    saved.record=apply(saved.state,a,saved.role).id
    saved.revision++
    try{localStorage.setItem('sprintloom-v1',JSON.stringify(saved))}catch{notify('This browser allows in-memory changes only.')}
  }else saved=await api('change',{revision:data.revision,action:a})
  data=saved
  if(a.type==='project'&&!a.id){pid=data.record;sid=null;page=4}
  if(a.type==='sprint'||a.type==='stage')sid=data.record
  if(a.type==='requirement'){page=1;filters={}}
  if(a.type==='test'||a.type==='copy')page=2
  if(a.type==='run'){page=0;sid=project().runs[0].sprint;if(!sid)page=1;filters={}}
  if(a.type==='archive')page=6
  dlg.close();render()
  if(data.code){keyDialog(data.code,a.role);delete data.code}
  else notify(a.type==='run'?'Run saved · '+project().runs[0].result:'Changes saved')
}
async function perform(fn){
  if(busy)return
  busy=true
  try{await fn()}catch(e){
    if(e.status===409&&e.message.includes('workspace changed')){dlg.close();data=await api('state');render()}
    if(dlg.open)dlg.querySelector('.error').textContent=e.message
    else notify(e.message)
  }finally{busy=false}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-cmd]')
  if(b)perform(()=>command(b.dataset.cmd,+b.dataset.id,b))
})
app.addEventListener('input',e=>{if(e.target.name==='search'){filters.search=e.target.value;results()}})
app.addEventListener('change',e=>{
  const {name,value}=e.target
  if(name==='project'){pid=+value;sid=null;navigate(0)}
  else if(name==='boardSprint'){sid=+value;render()}
  else if(name.endsWith('Filter')){filters[name]=value;results()}
})
async function refresh(){
  if(busy||dlg.open||document.hidden)return
  const previous=data
  try{
    const result=await api('state')
    if(previous!==data||busy||dlg.open)return
    if(result){data=result;render()}
    if($('#sync'))$('#sync').textContent='Connected'
  }catch(e){
    if(e.status===401){data=null;landing()}
    else if($('#sync'))$('#sync').textContent='Reconnecting…'
    else {landing();notify('Cannot reach the service. Please reload.')}
  }
}
if(offline){
  try{data=JSON.parse(localStorage.getItem('sprintloom-v1'))}catch{}
  data??={state:demo(),role:roles[0],revision:1}
  render()
}else{
  refresh()
  setInterval(()=>{if(data)refresh()},3000)
}
