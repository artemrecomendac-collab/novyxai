import assert from 'node:assert/strict'
import {syntaxIssue,answerIssues} from './preflight.js'
import {runAgent,historyStore} from './agent.js'
assert.equal(syntaxIssue('a.mjs','throw Error("must not run")'),'')
assert.match(syntaxIssue('a.cjs','export const x=1'),/SyntaxError/)
assert.match(syntaxIssue('a.json','{"a":}'),/Invalid JSON/)
assert.equal(syntaxIssue('a.html','<script type="application/json">not JS</script>'),'')
assert.match(syntaxIssue('a.html','<script>let x=;</script>'),/SyntaxError/)
assert.equal(answerIssues('~~~\n\x60\x60\x60javascript\nconst a=;\n\x60\x60\x60').length,1)
async function simulate(answers,repairs,fail=false){
 const disk=new Map(),writes=[],requests=[],tests=[],logs=[]
 const io={read:n=>disk.get(n)??null,write:(n,old,value)=>{disk.set(n,value);writes.push(value)}}
 await runAgent('implement sum',{io,history:historyStore(io),scan:()=>[],preflight:true,cloud:'',debug:true,repairs,
 normalize:x=>x,bytes:Buffer.byteLength,log:m=>logs.push(m),yes:async()=>true,retry:async()=>true,
 call:async(system,data,draft,role)=>{
  if(role==='Architect')return JSON.stringify({plan:'sum',write:['sum.js'],read:[],test:'node'})
  assert.equal(role,'Developer')
  requests.push(data)
  return answers.shift()
 },
 check:async kind=>{
  assert.equal(kind,'node')
  tests.push(disk.get('sum.js'))
  return fail&&tests.length===1?{ok:false,log:'AssertionError sum.js:1 expected 3 actual 0'}:{ok:true}
 }})
 return {writes,requests,tests,logs}
}
const invalid='export const sum = ;',wrong='export const sum = ()=>0',good='export const sum = (a,b)=>a+b'
const a=await simulate([invalid,good],1)
assert.deepEqual(a.writes,[good]);assert.match(a.requests[1].diagnostics,/SyntaxError/)
assert.deepEqual((await simulate([invalid],0)).writes,[])
assert.deepEqual((await simulate([invalid,invalid],3)).writes,[])
const b=await simulate([wrong,good],1,true)
assert.deepEqual(b.tests,[wrong,good])
assert.match(b.requests[1].diagnostics,/expected 3 actual 0/)
assert.deepEqual((await simulate([invalid,wrong],1,true)).tests,[wrong])
console.log('PASS 0.9.0 syntax, blocked writes, targeted repair, shared attempt limit, retest')

// Exercise a real failing test runner with controlled, offline model responses.
import fs from 'node:fs'
import path from 'node:path'
import {checkProject,emptySuite} from './workspace.js'
const previous=process.cwd()
const folder=fs.mkdtempSync(path.join(previous,'regression090-'))
try{
 process.chdir(folder)
 const missing=await checkProject('npm',['sum.mjs'],async()=>assert.fail('unexpected syntax fallback'),()=>{})
 assert.equal(missing.ok,false)
 assert.equal(missing.incomplete,true)
 assert.match(missing.log,/package\.json/)
 const empty=await checkProject('node',[],async()=>true,()=>{})
 assert.equal(empty.ok,false)
 assert.equal(empty.incomplete,true)
 const suite="import assert from 'node:assert/strict';import {sum} from './sum.mjs';assert.equal(sum(1,2),3)"
 fs.writeFileSync('sum.test.mjs',suite)
 const io={read:n=>fs.existsSync(n)?fs.readFileSync(n,'utf8'):null,write:(n,old,value)=>fs.writeFileSync(n,value)}
 const runs=[]
 let calls=0
 await runAgent('implement sum',{io,history:historyStore(io),scan:()=>['sum.test.mjs'],preflight:true,cloud:'',debug:true,repairs:1,
  normalize:x=>x,bytes:Buffer.byteLength,log:()=>{},yes:async()=>true,
  call:async(system,data,draft,role)=>{
   if(role==='Architect')return JSON.stringify({plan:'sum',write:['sum.mjs'],read:['sum.test.mjs'],test:'node'})
   assert.equal(role,'Developer')
   if(++calls===1)return wrong
   assert.match(data.diagnostics,/AssertionError|ERR_ASSERTION/)
   return good
  },
  check:async(kind,names)=>{
   const r=await checkProject(kind,names,async()=>true,()=>{})
   runs.push(r.ok);return r
  }})
 assert.deepEqual(runs,[false,true])
 assert.equal(io.read('sum.test.mjs'),suite)
 console.log('PASS real node --test failure, correction and green retest with unchanged suite')
}finally{
 process.chdir(previous)
 for(const file of ['sum.mjs','sum.test.mjs'])fs.rmSync(path.join(folder,file),{force:true})
 fs.rmdirSync(folder)
}

for(const line of ['ℹ tests 0','# tests 0','Ran 0 tests in 0.000s','Tests: 0 total','0 passing (1ms)','ℹ pass 0'])assert.ok(emptySuite(line),line)
assert.equal(emptySuite('# tests 2\n# pass 2\n# fail 0'),false)
for(const html of [
 '<script data-src="demo">const x=;</script>',
 '<script title="src=a > b" data-type="application/json">let x=;</script>',
 '<script>let x=1',
 '<script src="ok.js"></script><script type="module">export const x=;</script>'
])assert.ok(syntaxIssue('index.html',html),html)
for(const html of [
 '<!-- <script>const x=;</script> -->',
 '<textarea><script>invalid.</script></textarea>',
 '<script>const msg="<!-- keep -->"</script>',
 '<script type="application/ld+json">{"key":true}</script>'
])assert.equal(syntaxIssue('index.html',html),'')
assert.deepEqual(answerIssues('const a = \x60\n\nHello world\n\x60;'),[])
assert.equal(answerIssues('{\n "a":\n}').length,1)
const modules='<script type="module">export const n=1;throw Error("never run")</script>'.repeat(30)
assert.equal(syntaxIssue('index.html',modules),'')
assert.match(syntaxIssue('index.html',modules+'<script type="module">export const x=;</script>'),/script 31/)
const many='<script>void 0</script>'.repeat(30)
assert.equal(syntaxIssue('index.html',many),'')
assert.match(syntaxIssue('index.html',many+'<script>let x=;</script>'),/script 31/)
assert.deepEqual(answerIssues('const x = 1;\n\nThis code sets x to 1.'),[])
assert.deepEqual(answerIssues('const x = 1;\nЭтот код задаёт значение.'),[])
assert.equal(answerIssues('let x=;\n\n~~~python\nprint(1)\n~~~').length,1)
assert.equal(answerIssues('Example:\n\nconst x = ;\n\nThis example fails.').length,1)
const fence=String.fromCharCode(96).repeat(3)
const block=code=>fence+'js\n'+code+'\n'+fence+'\n'
assert.equal(answerIssues('const x=;').length,1)
assert.equal(answerIssues('  '+fence+'\nconst x=;\n  '+fence).length,1)
assert.equal(answerIssues('~~~js\nconst x=;\n~~~').length,1)
assert.deepEqual(answerIssues('Here is an explanation.'),[])
assert.deepEqual(answerIssues(block(good).repeat(7)),[])
assert.match(answerIssues(block(good).repeat(6)+block(invalid))[0],/^#7 /)
assert.equal(answerIssues(fence+'js\nconst x=1').length,1)

async function resumeTest(repairs){
 let pending,approved=false,used=0
 const disk=new Map()
 const io={read:n=>disk.get(n)??null,write:(n,old,v)=>disk.set(n,v)}
 const h={history:historyStore(io),io,scan:()=>[],preflight:true,cloud:'',debug:true,repairs,
  normalize:x=>x,bytes:Buffer.byteLength,log:()=>{},yes:async()=>true,retry:async()=>true,
  permit:async()=>approved,progress:p=>pending=p,
  call:async(system,data,draft,role)=>{
   if(role==='Architect')return JSON.stringify({plan:'sum',write:['sum.js'],read:[],test:'node'})
   if(data.diagnostics)used++
   return [invalid,wrong,good][used]
  },check:async()=>({ok:used===2,log:'AssertionError sum.js:1 expected 3 actual 0'})}
 await runAgent('sum',h)
 assert.equal(used,1)
 assert.equal(pending.syntaxRepairs,1)
 assert.equal(disk.size,0)
 const resume=JSON.parse(JSON.stringify(pending))
 approved=true
 await runAgent('sum',{...h,resume})
 assert.equal(used,repairs)
 assert.equal(io.read('sum.js'),repairs===1?wrong:good)
}
await resumeTest(1)
await resumeTest(2)
import {validateContracts} from './contracts.js'
const classic='<main>Demo</main><script src="./app.js?v=2"></script>'
const modulePage=classic.replace('<script','<script type="module"')
const moduleJS='export const n=1;'
const linked=(html,js)=>validateContracts(new Map([['site/index.html',html],['site/app.js',js]]))
assert.match(linked(classic,moduleJS).errors.join(''),/type="module"/)
assert.equal(linked(modulePage,moduleJS).errors.length,0)
assert.equal(linked(classic,'const n=1').errors.length,0)
assert.match(linked(modulePage,'with({}){}').errors.join(''),/SyntaxError/)
assert.equal(linked('<script type="application/json" src="app.js"></script>',moduleJS).errors.length,0)
async function verifyLinks(repairs){
 const disk=new Map(),diagnoses=[]
 const io={read:n=>disk.get(n)??null,write:(n,b,v)=>disk.set(n,v)}
 await runAgent('Build a website',{history:historyStore(io),io,scan:()=>[],preflight:true,cloud:'',repairs,
  normalize:x=>x,bytes:Buffer.byteLength,log:()=>{},yes:async()=>true,retry:async()=>true,
  call:async(system,data,draft,role)=>{
   if(role==='Architect')return JSON.stringify({plan:'page',write:['index.html','app.js'],read:[],test:'syntax'})
   if(data.diagnostics){diagnoses.push(data.diagnostics);return modulePage}
   return data.target==='index.html'?classic:moduleJS
  },check:async()=>({ok:true})})
 if(!repairs)assert.equal(disk.size,0)
 else{
  assert.equal(diagnoses.length,1)
  assert.match(diagnoses[0],/type="module"/)
  assert.equal(disk.get('index.html'),modulePage)
  assert.equal(disk.get('app.js'),moduleJS)
 }
}
await verifyLinks(0)
await verifyLinks(1)
console.log('PASS missing npm manifest, long HTML, prose and scripts, blocked writes and module repair')
console.log('PASS zero tests, script attributes and tags, raw and fenced answers, persisted repair allowance')
