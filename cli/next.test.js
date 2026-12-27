import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {screen} from './screen.js'
import {pricing,decodeRates} from './pricing.js'
import {checkSite,localAsset} from './browser.js'
import {createMcp} from './mcp.js'
import {roleFor} from './team.js'
import {runAgent,historyStore} from './agent.js'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
const out=Object.assign(new EventEmitter(),{columns:96,rows:24,write:s=>{frames+=s}})
let frames=''
const view=screen(out,true,()=> 'en')
view.open('demo');view.status('Tester','page.html')
out.columns=55;out.emit('resize')
assert(!view.active)
out.columns=100;out.emit('resize')
view.close()
assert.match(frames,/Tester/)
assert(frames.endsWith('\x1b[?1049l'))
const table={data:[{id:'m',pricing:{prompt:'0.000001',completion:'0.0000025'}},{id:'free',pricing:{prompt:'0',completion:'0'}},{id:'bad',pricing:{prompt:'-1',completion:'0'}}]}
assert.deepEqual([...decodeRates(table)],[['m','1 2.5'],['free','0 0']])
let requests=0,rate
const price=pricing({rate(p,m,n){if(n)rate=n;return rate}},async()=>{requests++;return {ok:true,json:()=>table}})
await price.refresh('openrouter',['m'])
assert.equal(rate,'1 2.5')
price.rate('openrouter','m','3 4')
await price.refresh('openrouter',['m'])
assert.equal(rate,'3 4')
assert.equal(requests,1)
await price.refresh('openrouter',['m'],true)
assert.equal(rate,'1 2.5')
const db=new Map(),io={read:n=>db.get(n)??null,write:(n,b,a)=>db.set(n,a)}
const roles=[],stages=[]
let rounds=0
await runAgent('build',{scan:()=>[],history:historyStore(io),io,yes:async()=>true,normalize:s=>s,bytes:s=>s.length,log:()=>{},review:true,repairs:2,status:r=>stages.push(r),
 async call(system,data,draft,role){
  roles.push(role)
  if(role==='Architect')return JSON.stringify({plan:'two',read:[],write:['a.css','b.js'],test:'syntax'})
  if(role==='Reviewer')return 'OK'
  return 'content'+rounds
 },
 async check(){rounds++;return {ok:rounds===3,log:'test'+rounds}}
})
assert.equal(rounds,3)
assert.deepEqual(roles.slice(0,4),['Architect','Designer','Developer','Reviewer'])
assert(stages.includes('Tester'))
assert.equal(roleFor('a.test.js'),'Tester')
const dir=fs.mkdtempSync(path.resolve('novyx-04-'))
const signal=AbortSignal.timeout(20000)
const log=[]
const mcp=createMcp({yes:async()=>true,lang:()=> 'en',info:s=>log.push(s)})
try{
 const server=path.join(dir,'mock.mjs')
 fs.writeFileSync(server,"import {createInterface} from 'node:readline';for await(const l of createInterface({input:process.stdin})){const {id,method,params}=JSON.parse(l);if(id==null)continue;const result=method==='initialize'?{protocolVersion:params.protocolVersion,capabilities:{tools:{}}}:method==='tools/list'?{tools:[{name:'echo',inputSchema:{type:'object'}}]}:{content:[{type:'text',text:params.arguments.text}]};console.log(JSON.stringify({jsonrpc:'2.0',id,result}))}")
 await mcp.command('start '+JSON.stringify([process.execPath,server]),signal)
 await mcp.command('call echo {"text":"novyx-ok"}',signal)
 assert(log.join('').includes('novyx-ok'))
 await assert.rejects(mcp.command('call unknown {}',signal))
 const page=path.relative(process.cwd(),path.join(dir,'index.html')).replaceAll('\\','/')
 fs.writeFileSync(page,'<h1>ok</h1>')
 assert(localAsset('https://novyx.invalid/index.html',path.basename(dir)))
 assert.equal(localAsset('https://other.invalid/index.html','.'),null)
 let closed=false
 const fake={launch:async()=>({close:async()=>{closed=true},newContext:async()=>({route:async()=>{},routeWebSocket:async()=>{},newPage:async()=>({on(){},goto(){},waitForTimeout(){},setViewportSize(){},evaluate(){return {empty:false,overflow:true}}})})})}
 assert.match((await checkSite(page,signal,fake)).log,/Horizontal overflow/)
 assert(closed)
 const real=process.env.NOVYX_TEST_NO_BROWSER==='1'
  ?{unavailable:true,log:'NOVYX_TEST_NO_BROWSER=1 (run npm run test:browser separately)'}
  :await checkSite(page,signal)
 if(real.unavailable)console.log('SKIP browser: '+real.log)
 else{
  assert(real.ok,real.log)
  fs.writeFileSync(page,'<script>throw Error("test404")</script><h1>oops</h1>')
  assert.match((await checkSite(page,signal)).log,/test404/)
  console.log('PASS real browser')
 }
 const test=spawnSync(process.execPath,['dist/novyxai.js','--plain'],{env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,USERPROFILE:dir,HOME:dir},input:'/review on\n/repair 3\n/roles\n/exit\n',encoding:'utf8',timeout:15000})
 assert.equal(test.status,0,test.stderr)
 assert.match(test.stdout,/\/repair 3 .*\/review on/)
 console.log('PASS 0.4: roles, scoped repair loop, terminal, MCP subprocess, rate fixtures, browser adapter and CLI')
}finally{mcp.close();fs.rmSync(dir,{recursive:true,force:true})}
