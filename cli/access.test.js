import assert from 'node:assert/strict'
import {accessControl} from './access.js'
import {historyStore,runAgent} from './agent.js'
import {validateOutput} from './response.js'
let answer='',count=0
const opts={ask:async()=>answer,yes:async()=>{count++;return true},info:()=>{},language:()=>'en',interactive:true}
const a=accessControl(opts)
await a.select('full')
assert.equal(a.mode,'ask')
await a.task().permit('write','',['x.html'])
assert.equal(count,1)
await assert.rejects(accessControl({...opts,interactive:false}).select('full'))
answer='PROJECT'
await a.select('project')
const t=a.task()
for(const k of ['cloud','cloud','shots','shots','browser','syntax','retry','repair','write'])await t.permit(k,'',['x.css'])
assert.equal(count,3)
await a.task().permit('cloud','')
await t.permit('write','',['x.py'])
await t.permit('nativeTest','')
assert.equal(count,6)
answer='FULL'
await a.select('full')
await a.task().permit('launch','')
await a.task().permit('credentials','')
assert.equal(count,7)
await a.select('ask')
assert.equal(a.mode,'ask')
for(const s of ['index.html\n','"index.html"','<body></body>','<script>test()</script>','...'])assert.throws(()=>validateOutput('index.html',s,true))
const db=new Map()
const io={read:n=>db.get(n)??null,write:(n,b,v)=>db.set(n,v)}
let checks=0
const h={history:historyStore(io),io,strictPage:true,scan:()=>[],log:()=>{},yes:async()=>true,cloud:'',bytes:s=>s.length,normalize:s=>s,note:'',check:async()=>({ok:++checks===2,log:'SyntaxError'})}
const plan=n=>JSON.stringify({plan:'fix',read:[],write:[n],test:'syntax'})
let responses=[plan('index.html'),'index.html\n','index.html']
await assert.rejects(runAgent('website',{...h,call:async()=>responses.shift()}),/не записана/)
assert.equal(db.size,0)
responses=[plan('index.html'),'index.html\n','<button>OK</button>']
await runAgent('website',{...h,check:async()=>({ok:true}),call:async()=>responses.shift()})
assert.equal(db.get('index.html'),'<button>OK</button>')
await runAgent('create app.js',{...h,debug:true,repairs:2,call:async(sys,data,file,role)=>{
 if(role==='Architect')return plan('app.js')
 if(role==='Tester')throw Error('cut',{cause:'limit'})
 return checks?'const a=42':'const a=;'
}})
assert.equal(checks,2)
assert.equal(db.get('app.js'),'const a=42')
answer='PROJECT'
await a.select('project')
const session=a.task()
const start=count
const logs=[]
responses=[plan('main.js'),'main.js','const value=1']
await runAgent('create main.js',{...h,scoped:true,cloud:'mock',permit:session.permit,
 compact:a.autoWrite,cloudTask:q=>session.permit('cloud',q),retry:q=>session.permit('retry',q),
 yes:async()=>assert.fail('unexpected extra prompt'),log:s=>logs.push(s),
 check:async()=>({ok:true}),call:async()=>responses.shift()})
assert.equal(count-start,1)
assert.equal(db.get('main.js'),'const value=1')
assert.ok(logs.some(s=>s.startsWith('Δ main.js')))
console.log('PASS: access scopes, invalid draft rejection, retry, truncated diagnosis and recheck')
