import assert from 'node:assert/strict'
import {qualityGate,inspectVisual,uncovered} from './quality.js'
import {runtime} from './runtime.js'
import {validateContracts} from './contracts.js'

const contracts=validateContracts(new Map([
 ['demo.html','<div class="drawer" hidden><button data-close></button></div>'],
 ['demo.css','.drawer{opacity:0;pointer-events:none}.drawer.open{opacity:1;pointer-events:auto}'],
 ['demo.js',`panel.style.display='flex';panel.querySelectorAll('[data-action="close"]')`]
]))
assert(contracts.warnings.some(w=>w.includes('.drawer requires .open')))
assert(contracts.warnings.some(w=>w.includes('data-action=close')))
const logs=[]
const h={lang:'en',log:s=>logs.push(s),yes:async()=>false,visionSupported:true,reviewTarget:'mock / reviewer'}
const criteria=['Open panel','Update quantity']
const checks=[{name:'[1] open'},{name:'[2] quantity'}]
const suite={page:'index.html',criteria,checks,result:{ok:true},contracts:{errors:[],warnings:[]}}
assert.deepEqual(uncovered(criteria,[checks[0],checks[0]]),['Update quantity'])
assert((await qualityGate(h,suite)).ok)
for(const patch of [{contracts},{reviewed:{incomplete:true}},{result:{unavailable:true}},{result:null},{criteria:[]},{checks:checks.slice(0,1)}]){
 assert((await qualityGate(h,{...suite,...patch})).incomplete)
}
assert.equal((await qualityGate(h,{...suite,contracts:{errors:['bad'],warnings:[]}})).ok,false)
const shots=[{width:1280,data:'jpeg-a'},{width:390,data:'jpeg-b'}]
assert((await inspectVisual(h,'task',criteria,shots)).incomplete)
let called=0
const enabled={...h,visual:true,yes:async()=>true,call:async(system,data,draft,role,images)=>{
 called++
 assert.equal(role,'Reviewer')
 assert.deepEqual(images,['jpeg-a','jpeg-b'])
 assert(!JSON.stringify(data).includes('jpeg'))
 return '{"issues":["Overlapping buttons at 390px"]}'
}}
assert((await inspectVisual(enabled,'task',criteria,[])).incomplete)
const fail=await qualityGate(enabled,{...suite,result:{ok:true,screenshots:shots}})
assert.equal(called,1)
assert.match(fail.log,/Overlapping/)
assert.equal(fail.ok,false)
assert((await inspectVisual({...enabled,call:async()=>'oops'},'task',criteria,shots)).incomplete)
const app=runtime({limits:{},lang:()=> 'en',info:()=>{},yes:async()=>false})
assert.equal(app.cfg.visual,false)
await app.before('/reviewer','org/model','openrouter')
assert.equal(app.cfg.reviewer,'org/model')
assert.equal(app.cfg.review,true)
await app.before('/visual','on','openrouter')
assert.equal(app.cfg.visual,true)
await app.before('/roles','','gemini')
assert.equal(app.cfg.reviewer,'')
app.close()
console.log('PASS 0.6: invisible panels, selector mismatch, coverage, visual consent, failures and reviewer isolation')

const partialControls=validateContracts(new Map([['index.html','<button data-action="add">Add</button><button data-action="percent">%</button><script>if(el.dataset.action==="add")add()</script>']]))
assert.equal((await qualityGate(h,{task:'Calculator',criteria,checks,page:'index.html',contracts:partialControls,result:{ok:true}})).incomplete,true)
