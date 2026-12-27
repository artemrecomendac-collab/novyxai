import assert from 'node:assert/strict'
import {runAgent,historyStore} from './agent.js'
import {runtime} from './runtime.js'

const cases=[{name:'[1] Add one',steps:[{action:'click',selector:'#add'},{action:'text',selector:'#count',value:'1'}]}]
async function exercise(mode){
 const files=new Map(),events=[],logs=[],runs=[]
 const io={read:n=>files.get(n)??null,write:(n,old,s)=>files.set(n,s)}
 const task='Create website with a counter'
 const plan={plan:'counter',criteria:['Add increases count'],read:[],write:['index.html','app.js'],test:'syntax'}
 await runAgent(task,{
  io,history:historyStore(io),scan:()=>[],cloud:'mock',browser:true,lang:'en',repairs:2,
  normalize:s=>s,bytes:Buffer.byteLength,log:s=>logs.push(s),
  yes:async s=>!(mode==='decline'&&s.includes('extra test-generation')),
  async call(system,data,draft,role){
   events.push(role)
   if(role==='Architect')return JSON.stringify(plan)
   if(role==='Designer')return '<button id="add" data-action="add">Add</button><output id="count">0</output><script src="app.js"></script>'
   if(role==='Tester')return mode==='invalid'?'{"scenarios":[{"action":"eval"}]}':JSON.stringify(cases)
   assert.deepEqual(data.criteria,plan.criteria)
   assert.deepEqual(data.dom[0].actions,['add'])
   assert(data.team.peers.some(p=>p.name==='index.html'))
   if(runs.length)assert.match(data.diagnostics,/expected 1/)
   return runs.length?'add.onclick=()=>count.textContent="1"':'// missing handler'
  },
  async check(kind,names,suite){
   assert.equal(suite.page,'index.html')
   runs.push(structuredClone(suite.checks))
   if(mode==='unavailable')return {ok:false,unavailable:true}
   if(!suite.checks.length)return {ok:true,incomplete:true}
   return {ok:files.get('app.js').includes('onclick'),log:'expected 1'}
  }
 })
 assert.equal(events.filter(x=>x==='Tester').length,mode==='decline'?0:1)
 if(mode==='repair'){
  assert.deepEqual(runs,[cases,cases])
  assert(logs.some(s=>s.includes('listed checks passed')))
 }else{
  assert.equal(runs.length,1)
  assert(logs.some(s=>s.includes('Verification incomplete')))
  assert(!logs.some(s=>s.includes('passed')))
 }
}
for(const mode of ['repair','unavailable','invalid','decline'])await exercise(mode)
const messages=[]
const app=runtime({limits:{},lang:()=> 'en',info:s=>messages.push(s),yes:async()=>false})
await app.check('index.html',true,cases)
await app.before('/check','index.html')
await app.before('/check','other.html')
assert.equal(messages.filter(s=>s.includes('Add one')).length,2)
app.close()
console.log('PASS 0.5: role handoff, unchanged test contract, repair, invalid/declined/blocked verification')
