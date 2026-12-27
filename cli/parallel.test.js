import assert from 'node:assert/strict'
import {runAgent,historyStore,missingSelectors} from './agent.js'

const paths=['page.html','one.js','two.js','three.js','test.js']
const schedule=[['page.html'],['one.js','two.js','three.js'],['test.js']]
const tick=()=>new Promise(resolve=>setImmediate(resolve))
{
 const html='<section id="catalog" class="grid cards" data-category="tea"></section>'
 const js="document.getElementById('catalogGrid').innerHTML=''"
 assert.deepEqual(missingSelectors([['index.html',html],['app.js',js]]),['app.js → #catalogGrid'])
 assert.deepEqual(missingSelectors([['index.html',html],['app.js',"document.querySelector('#catalog')"]]),[])
 const touched=[],prompts=[],workers=[]
 const io={read:n=>{touched.push(n);return null},write:()=>assert.fail('Unexpected write')}
 await runAgent('Создай сайт кофейни',{
  parallel:3,io,history:historyStore(io),scan:()=>['calculator.py'],normalize:s=>s,bytes:s=>s.length,
  log:()=>{},yes:async q=>{prompts.push(q);return !q.includes('dynamically')},
  saver:{related:()=>[],logs:s=>s},
  async call(system,data,draft){
   if(!draft){
    assert.deepEqual(data.files,[])
    return JSON.stringify({plan:'cafe',read:['calculator.py'],write:['index.html','main.css','app.js','calculator.py']})
   }
   if(data.target==='index.html')return html
   assert.deepEqual(data.dom,[{name:'index.html',ids:['catalog'],classes:['grid','cards'],categories:['tea']}])
   workers.push(data.target)
   await tick()
   assert.equal(workers.length,2)
   return data.target==='main.css'?'.grid{}':js
  }
 })
 assert.equal(touched.includes('calculator.py'),false)
 assert.match(prompts.at(-1),/dynamically/)
 console.log('PASS: coffee shop scope, shared DOM with saver, parallel consumers, mismatch veto')
}
function make(parallel=2,batches=schedule){
 const files=new Map(),calls=[],progress=[],prompts=[]
 const io={read:name=>files.get(name)??null,write:(name,_,text)=>files.set(name,text)}
 const h={
  parallel,io,scan:()=>[],log:()=>{},check:async()=>{},history:historyStore(io),
  progress:d=>progress.push(d),normalize:s=>s,bytes:s=>s.length,
  yes:async q=>{prompts.push(q);return true},
  active:0,peak:0,generate:async name=>name,
  async call(system,data,drafting){
   if(!drafting){
    assert.equal(system.includes('"batches"'),parallel>=2&&parallel<=4)
    return JSON.stringify({plan:'build',write:paths,read:[],batches})
   }
   calls.push(data)
   h.peak=Math.max(h.peak,++h.active)
   try{await tick();return 'fixture: '+await h.generate(data.target)}finally{h.active--}
  }
 }
 return {h,files,calls,progress,prompts}
}

{
 const {h,files,calls,progress}=make()
 const second=Promise.withResolvers()
 h.generate=async name=>{
  if(name==='one.js')await second.promise
  if(name==='two.js')second.resolve()
  return name
 }
 await runAgent('build',h)
 assert.equal(h.peak,2)
 assert.deepEqual([...files.keys()],paths)
 assert.deepEqual(calls[1].related,[['page.html','fixture: page.html']])
 assert.deepEqual(calls[2].related,calls[1].related)
 assert.deepEqual(calls[4].related.map(([name])=>name),paths.slice(0,4))
 assert.deepEqual(progress.map(d=>d?.drafts.length),[0,1,2,3,4,5,undefined])
}
for(const [width,groups] of [[1,schedule],[9,schedule],[2,null],[3,[['one.js','page.html'],paths.slice(2)]],[2,[paths,['other.js']]]]){
 const {h,files}=make(width,groups)
 await runAgent('build',h)
 assert.equal(h.peak,1)
 assert.deepEqual([...files.keys()],paths)
}
{
 const {h,progress,files,calls}=make(3)
 h.generate=async name=>{if(name==='two.js')throw Error('request rejected');return name}
 await assert.rejects(runAgent('build',h),/request rejected/)
 assert.equal(h.active,0)
 assert.equal(h.peak,3)
 assert.equal(files.size,0)
 assert.equal(h.history.latest,undefined)
 h.resume=progress.at(-1)
 assert.deepEqual(h.resume.drafts.map(([name])=>name),paths.slice(0,2))
 calls.length=0
 h.generate=async name=>name
 await runAgent('build',h)
 assert.deepEqual(calls.map(c=>c.target),paths.slice(2))
 assert.deepEqual([...files.keys()],paths)
}
{
 const {h,files}=make(3)
 const pending=new Set(['one.js','two.js'])
 const retries=[]
 let asking=false
 h.generate=async name=>{
  if(pending.delete(name))throw Error('truncated',{cause:'limit'})
  return name
 }
 h.yes=async q=>{
  assert.equal(asking,false)
  assert.equal(h.active,0)
  asking=true
  if(q.includes(' · '))retries.push(q.split(' · ')[0])
  await tick()
  asking=false
  return true
 }
 await runAgent('build',h)
 assert.deepEqual(retries,['one.js','two.js'])
 assert.deepEqual([...files.keys()],paths)
}
{
 const {h,files,prompts}=make(3)
 h.generate=async name=>{
  if(name==='one.js')throw Error('truncated',{cause:'limit'})
  if(name==='two.js')throw Error('cancelled')
  return name
 }
 await assert.rejects(runAgent('build',h),/cancelled/)
 assert.equal(prompts.length,1)
 assert.equal(files.size,0)
 assert.equal(h.active,0)
}
console.log('PASS: parallel drafts, dependency barriers, ordered resume, cancellation and serialized retries')
