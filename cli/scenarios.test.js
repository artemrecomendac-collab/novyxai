import assert from 'node:assert/strict'
import {checkSite} from './browser.js'
import {normalizeScenarios,generatedScenarios} from './scenarios.js'

const step=(action,selector,value)=>({action,selector,value})
const click=step('click','#add')
const result=step('text','#cart','1')
const plan=(...steps)=>[{name:'Cart',steps}]
for(const key of '0123456789.+-*/'){
 assert.equal(normalizeScenarios(plan(step('press','#search',key),result))[0].steps[0].value,key)
}
const rejected=[]
assert.deepEqual(generatedScenarios([{action:'eval'},...plan(click,result)],i=>rejected.push(i)),normalizeScenarios(plan(click,result)))
assert.deepEqual(rejected,[1])
for(const invalid of [
 null,'script',{},plan(click),plan(result,result),plan(click,click),
 plan(step('eval','#add'),result),plan({...click,code:'hide()'},result),
 plan(step('click','div >> iframe'),result),plan(step('press','#add','Control+V'),result),
 plan(step('click','a:has-text("x")'),result),plan(click,step('contains','#cart','')),
 plan(click,step('count','.item',-1)),plan(...Array(12).fill(click),result),
 Array(5).fill(plan(click,result)[0])
])assert.throws(()=>normalizeScenarios(invalid))

let sessions=[],closed=0,blocked=false,obstacle='',shots=0,lastProbe
function simulateProbe(fn,mode,state){
 lastProbe=fn
 const node={
  parentElement:null,style:{display:'block',opacity:'1',visibility:'visible',pointerEvents:'auto'},
  matches:()=>false,contains:target=>target===node,
  getBoundingClientRect:()=>({left:10,top:10,right:100,bottom:100}),
  getClientRects:()=>[{}],
  getAttribute:key=>({'aria-expanded':state.cart?'true':'false','aria-controls':'cart'})[key]
 }
 const parent={style:{...node.style},getAttribute:()=>null}
 if(mode==='expanded'&&obstacle==='opacity')parent.style.opacity='0'
 node.parentElement=parent
 if(mode==='action'&&obstacle==='pointer')node.style.pointerEvents='none'
 const doc={getElementById:()=>node,elementFromPoint:()=>obstacle==='overlay'?{}:node}
 const globals={document:doc,getComputedStyle:n=>n.style,innerWidth:state.width,innerHeight:820}
 const previous=new Map(Object.keys(globals).map(k=>[k,globalThis[k]]))
 Object.assign(globalThis,globals)
 try{return fn(node,mode)}
 finally{for(const [k,v] of previous)if(v===undefined)delete globalThis[k];else globalThis[k]=v}
}
const driver={launch:async()=>({
 close:async()=>{},
 newContext:async({viewport})=>{
  const state={width:viewport.width,cart:0}
  sessions.push(state)
  return {
   close:async()=>closed++,route:async()=>{},routeWebSocket:async()=>{},
   newPage:async()=>({
    url:()=> 'https://novyx.invalid/example.html',
    screenshot(){shots++;assert.equal(state.cart,0);return Buffer.from('test')},
    on(){},goto(){},setViewportSize(){},waitForTimeout(ms){if(ms<350)return new Promise(r=>setTimeout(r,ms))},evaluate(){return {empty:false,overflow:false}},
    locator(selector){
     return {
      click(){if(!blocked)state.cart++},
      fill(v){state.query=v},selectOption({value}){state.sort=value},press(k){state.key=k},
      inputValue(){return state.query},count(){return 1},
      waitFor(){},scrollIntoViewIfNeeded(){},
      evaluate(fn,mode){return simulateProbe(fn,mode,state)},
      evaluateAll(fn){return fn([])},
      innerText(){return selector==='css=#cart'?String(state.cart):state.key+' '+state.sort},
      isVisible(){return selector!=='css=.empty'}
     }
    }
   })
  }
 }
})}
import fs from 'node:fs'
const dir=fs.mkdtempSync('novyx-scenarios-')
const page=dir+'/example.html'
try{
 fs.writeFileSync(page,'<h1>Test</h1>')
 const verify=scenarios=>checkSite(page,AbortSignal.timeout(10000),driver,scenarios)
 assert.equal((await verify([])).incomplete,true)
 assert.equal((await verify(plan(click,click))).ok,false)
 const actions=plan(step('fill','#search','book'),step('value','#search','book'),
  step('select','#sort','price'),step('press','#search','Enter'),step('contains','#status','Enter price'),
  step('visible','#cart'),step('hidden','.empty'),step('count','.item',0))
 const good=await verify([...plan(click,result),...actions])
 assert.ok(good.ok,good.log)
 assert.deepEqual(sessions.map(s=>s.width),[1280,390,1280,1280,390,390])
 assert.equal(closed,6)
 blocked=true
 const broken=await verify(plan(click,result))
 assert.equal(broken.ok,false)
 assert.match(broken.log,/1280px: Cart step 2/)
 assert.match(broken.log,/390px: Cart step 2/)
 assert.equal(closed,8)
 assert.equal(shots,0)
 blocked=false
 assert(!good.incomplete,good.log)
 // A matching result already on screen cannot prove the last action worked.
 for(const weak of [
  plan(step('fill','#search','book'),step('value','#search','book')),
  plan(click,step('visible','#cart')),
  plan(click,step('hidden','.empty')),
  plan(click,step('count','.item',0)),
  plan(step('press','#search','Enter'),step('text','#cart','0')),
  plan(click,result,step('fill','#search','x'),result)
 ]){
  const weakResult=await verify(weak)
  assert.equal(weakResult.incomplete,true,weakResult.log)
  assert.match(weakResult.log,/1280px.*390px/)
 }
 const keyboard=await verify(plan(step('press','#search','/'),step('contains','#status','/')))
 assert.ok(keyboard.ok&&!keyboard.incomplete,keyboard.log)
 const realChange=await verify(plan(step('fill','#search','book'),click,result))
 assert.ok(realChange.ok&&!realChange.incomplete,realChange.log)
 const captured=await checkSite(page,AbortSignal.timeout(10000),driver,[...plan(click,result),...actions],true)
 assert.equal(shots,2)
 assert.deepEqual(captured.screenshots,[1280,390].map(width=>({width,data:'dGVzdA=='})))
 obstacle='opacity'
 const invisible=await verify(plan(click,result))
 assert.equal(invisible.ok,false)
 assert.match(invisible.log,/Expanded panel: transparent element or parent/)
 obstacle='overlay'
 assert.match(simulateProbe(lastProbe,'action',{width:390}),/covered/)
 obstacle='pointer'
 assert.match(simulateProbe(lastProbe,'action',{width:1280}),/pointer-events/)
 console.log('PASS browser scenarios: forms, isolated contexts, invisible cart, overlays, pointer events, opt-in capture')
}finally{
 fs.rmSync(page,{force:true})
 fs.rmdirSync(dir)
}
