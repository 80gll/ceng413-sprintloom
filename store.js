import { createHash,randomBytes,randomUUID } from 'node:crypto'
import { apply, demo, empty, requireThat, roles } from './public/model.js'
const hash = key=>createHash('sha256').update(key).digest('hex')
const secret = ()=>randomBytes(24).toString('base64url')

export async function openStore({url, file='sprintloom.sqlite',production=false}={}) {
  let execute, close
  if (url) {
    const {default:postgres}=await import('postgres')
    const sql=postgres(url,{max:4,connect_timeout:8,idle_timeout:20,onnotice:()=>{}})
    execute=async(q,args=[])=>Array.from(await sql.unsafe(q,args))
    close=()=>sql.end({timeout:5})
  } else {
    if(production) throw Error('DATABASE_URL must be set in production.')
    const {DatabaseSync}=await import('node:sqlite')
    const db=new DatabaseSync(file)
    db.exec('PRAGMA busy_timeout=3000')
    execute=async(q,args=[])=>db.prepare(q.replace(/\$\d+/g,'?')).all(...args)
    close=()=>db.close()
  }
  await execute('CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, contents TEXT NOT NULL, manager TEXT UNIQUE NOT NULL, analyst TEXT UNIQUE, qa TEXT UNIQUE)')
  async function lookup(key) {
    const digest=hash(key)
    const [row]=await execute('SELECT * FROM workspaces WHERE manager=$1 OR analyst=$2 OR qa=$3',[digest,digest,digest])
    requireThat(row,'Invalid or replaced workspace key.',401)
    const role=roles[[row.manager,row.analyst,row.qa].indexOf(digest)]
    return {state:JSON.parse(row.contents),revision:row.revision,role,id:row.id}
  }
  return {
    close, ping:()=>execute('SELECT 1'),
    async create(example) {
      const key=secret()
      await execute('INSERT INTO workspaces (id,revision,contents,manager) VALUES ($1,1,$2,$3)',[randomUUID(),JSON.stringify(example?demo():empty()),hash(key)])
      return key
    },
    async read(key) {
      const {state,revision,role}=await lookup(key)
      return {state,revision,role}
    },
    async update(key,revision,action) {
      const current=await lookup(key)
      const stale='This workspace changed. Refresh and try again.'
      requireThat(revision===current.revision,stale,409)
      let rows,code,record
      if(action?.type==='invite') {
        requireThat(current.role===roles[0],'Manager access required.',403)
        requireThat(roles.slice(1).includes(action.role),'Choose an analyst role.')
        const field=action.role===roles[1]?'analyst':'qa'
        code=secret()
        rows=await execute('UPDATE workspaces SET '+field+'=$1,revision=revision+1 WHERE id=$2 AND revision=$3 RETURNING revision',[hash(code),current.id,revision])
      } else {
        record=apply(current.state,action,current.role).id
        const json=JSON.stringify(current.state)
        requireThat(Buffer.byteLength(json)<=8*1024*1024,'Workspace limit reached.',413)
        rows=await execute('UPDATE workspaces SET contents=$1,revision=revision+1 WHERE id=$2 AND revision=$3 RETURNING revision',[json,current.id,revision])
      }
      requireThat(rows.length===1,stale,409)
      return {state:current.state,revision:revision+1,role:current.role,record,code}
    }
  }
}
