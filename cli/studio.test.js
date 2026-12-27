import assert from 'node:assert/strict'
import fs from 'node:fs'
import {runAgent,historyStore} from './agent.js'
import {liveDraft} from './live.js'
import {dashboard,visualAudit,fingerprint} from './studio.js'
import {projectStorage} from './storage.js'
import {createTeamContext} from './project.js'

const dir=fs.mkdtempSync('novyx-studio-')
try{
 const store=projectStorage(dir,'a')
 const files=new Map([['index.html','<link href="main.css">'],['main.css','button{}']])
 store.rememberMap(createTeamContext('test',files).architecture())
 store.addNote('Preference: use TypeScript')
 assert.deepEqual(projectStorage(dir,'a').architecture()['index.html'],['main.css'])
 assert.deepEqual(projectStorage(dir,'b').architecture(),{})
 assert.match(projectStorage(dir,'a').getNote(),/TypeScript/)
 assert.throws(()=>store.rememberMap([['../x.js',[]]]))
 store.clearMap()
 assert.deepEqual(store.architecture(),{})
 const live=await liveDraft()
 try{
  const html=await (await fetch(live.url)).text()
  assert.match(html,/sandbox="allow-same-origin"/)
  assert.equal((await fetch(new URL('/',live.url))).status,404)
  live.update('index.html',files,'index.html')
  const read=async()=>await (await fetch(live.url+'state?v=-1')).json()
  const first=await read()
  assert.equal(first.css,'button{}')
  assert.equal((await fetch(live.url+'state?v='+first.version)).status,204)
  files.set('main.css','button{color:red}')
  files.set('script.js','doNotShare()')
  live.update('index.html',files,'main.css')
  const second=await read()
  assert.match(second.css,/red/)
  assert(!JSON.stringify(second).includes('doNotShare'))
 }finally{live.close()}
}finally{fs.rmSync(dir,{recursive:true,force:true})}

const rect={x:10,y:10,width:50,height:20,top:10,left:10,bottom:30,right:60}
const btn={localName:'button',getBoundingClientRect:()=>rect,scrollWidth:90,clientWidth:50,textContent:'hello',closest:()=>null,matches:s=>s.startsWith('button'),contains:()=>false}
const audit=Function('document','getComputedStyle','innerWidth','innerHeight','return ('+visualAudit+')()')
const check=()=>audit({querySelectorAll:()=>[btn],elementFromPoint:()=>btn},()=>({visibility:'visible',opacity:'1',overflowX:'hidden'}),390,820)
assert.match(check().errors[0],/clipped label/)
btn.scrollWidth=49
assert.equal(check().errors.length,0)
const log=[],events=[],board=dashboard((...e)=>events.push(e),s=>log.push(s))
await Promise.all(['Designer','Developer'].map(role=>board.track(role,'x',async()=>true)))
assert(events.some(([s])=>s.includes('Designer + Developer')))
assert.match(board.report(),/Developer .*done/)
assert.equal(fingerprint('Error 124ms'),fingerprint('Error 99ms'))
let checks=0,diagnosed=0
const db=new Map(),io={read:n=>db.get(n)??null,write:(n,b,a)=>db.set(n,a)}
const previews=[]
await runAgent('build a website',{scan:()=>[],history:historyStore(io),io,debug:true,yes:async()=>true,normalize:s=>s,bytes:s=>s.length,log:s=>log.push(s),repairs:2,track:board.track,cloud:'',
 live:(p,f,label)=>previews.push([p,f.get(p),label,db.size]),
 async call(system,data,draft,role){
  if(role==='Architect')return JSON.stringify({plan:'fix',read:[],write:['index.html'],test:'syntax'})
  if(role==='Tester'){diagnosed++;return 'fix width'}
  if(checks)assert.match(data.diagnostics,/fix width/)
  return '<button style="width:'+(checks?80:2000)+'px">Add</button>'
 },
 async check(){checks++;return {ok:checks===2,log:'Horizontal overflow at 390px'}}
})
assert.equal(checks,2)
assert.equal(diagnosed,1)
assert.match(db.get('index.html'),/80px/)
assert.equal(previews[1][3],0)
assert.match(board.report(),/Tester .*failed/)
console.log('PASS 0.7: scoped memory, live drafts, visual audit, parallel dashboard, diagnose and retest')
