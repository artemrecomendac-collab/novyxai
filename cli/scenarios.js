export const scenarioPrompt = [
 'Return a JSON array of 1-4 {name,steps} objects with no extra keys. One per criterion. Short names like "[1] Search".',
 'Start fresh on desktop and mobile for each scenario. Use 2-12 steps with action, selector and only when required value.',
 'Actions: click, fill, select (option value), press (Enter, Tab, Escape, Space, ArrowDown, ArrowUp, or one digit or arithmetic key 0-9 . + - * /).',
 'Assertions: text (exact), contains, value (field), count (visible matches), visible, hidden.',
 'Omit value for click, visible, hidden. Use an integer for count and a string otherwise.',
 'Use simple CSS from these files. Match one element except count. Only :first-child, :last-child, :nth-child(N) are allowed. No scripts or XPath.',
 'Each scenario needs a user action and a final assertion of its effect. To test an initial list, search then clear and verify the restored list. Check panel contents and totals after cart edits, not just badges or input echo.',
 'After the last interaction assert a result that differs from before it. For search, verify a changed product count or an item disappearing. Never just read back the value you typed.',
 'Example: [{"name":"[1] Search","steps":[{"action":"fill","selector":"#search","value":"pen"},{"action":"count","selector":".item","value":1},{"action":"contains","selector":".item","value":"Pen"}]}]'
].join(' ')

const inputs = new Set(['click','fill','select','press'])
const assertions = new Set(['text','contains','value','count','visible','hidden'])
const keys = new Set(['Enter','Tab','Escape','Space','ArrowDown','ArrowUp',...'0123456789.+-*/'])
const simple = (s,max) => typeof s==='string' && s.length<=max && !/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(s)
function object(item,fields){
 return item && typeof item==='object' && !Array.isArray(item) &&
  Object.keys(item).every(k=>fields.includes(k))
}

export function normalizeScenarios(raw=[]){
 if(!Array.isArray(raw)||raw.length>4)throw Error('Expected at most 4 browser scenarios')
 return Array.from(raw,(item,i)=>{
  if(!object(item,['name','steps'])||!simple(item.name,80)||!item.name.trim()||
    !Array.isArray(item.steps)||item.steps.length<2||item.steps.length>12)
   throw Error('Invalid browser scenario '+(i+1))
  let interacted=false
  const steps=Array.from(item.steps,(step,j)=>{
   const error=()=>{throw Error('Invalid browser scenario '+(i+1)+' step '+(j+1))}
   if(!object(step,['action','selector','value']))error()
   const {action,selector,value}=step
   if(!simple(selector,160)||!selector.trim()||!/^[-\w.#\[\] "'=*>~:+()]+$/.test(selector)||
      />>|:(?!first-child\b|last-child\b|nth-child\(\d+\))/.test(selector))error()
   if(inputs.has(action))interacted=true
   else if(!assertions.has(action))error()
   if(['click','visible','hidden'].includes(action)){
    if(value!==undefined)error()
    return {action,selector}
   }
   if(action==='count'){
    if(!Number.isInteger(value)||value<0||value>10000)error()
   }else if(!simple(value,180)||(action==='press'&&!keys.has(value))||
      (['contains','text','select'].includes(action)&&!value.trim()))error()
   return {action,selector,value}
  })
  if(!interacted||!assertions.has(steps.at(-1).action))
   throw Error('Browser scenario '+(i+1)+' needs an interaction and a final assertion')
  return {name:item.name.trim(),steps}
 })
}

// Accept alternate JSON spellings only from the model. Files, resumed tasks
// and browser input must still pass the original strict schema above.
function field(obj,a,b){
 if(Object.hasOwn(obj,a)&&Object.hasOwn(obj,b))throw Error('Ambiguous field')
 return Object.hasOwn(obj,a)?obj[a]:obj[b]
}
function generatedStep(step){
 if(!object(step,['action','type','selector','value','expected']))throw Error('Invalid step')
 const verb=field(step,'action','type')
 if(!simple(verb,32))throw Error('Invalid action')
 const lower=verb.trim().toLowerCase()
 const assertion=lower.replace(/^assert[ _-]?/,'')
 const action=assertions.has(assertion)?assertion:lower
 if(Object.hasOwn(step,'expected')&&!assertions.has(action))throw Error('Unexpected assertion')
 const selector=step.selector
 let value=field(step,'value','expected')
 if(['click','visible','hidden'].includes(action)&&(value===null||value===''))value=undefined
 if(action==='count'&&typeof value==='string'&&/^(?:0|[1-9]\d{0,4})$/.test(value))value=Number(value)
 if(['text','contains','value'].includes(action)&&Number.isSafeInteger(value))value=String(value)
 return {action,selector,value}
}
function generatedScenario(entry){
 if(!object(entry,['name','steps','criterion','criterionIndex'])||!simple(entry.name,80)||!entry.name.trim()||
    !Array.isArray(entry.steps)||entry.steps.length>12)throw Error('Invalid generated scenario')
 // Never infer coverage from position, e.g. after rejecting the first test.
 const criterion=field(entry,'criterion','criterionIndex')
 let name=entry.name.trim()
 const prefix=/^(?:\[\s*([1-4])\s*\]|criterion\s+([1-4])\s*[:.-])\s*(\S.*)$/i.exec(name)
 const id=prefix?.[1]||prefix?.[2]
 if(!id&&/^(?:\[\s*\d|criterion\s+\d)/i.test(name))throw Error('Invalid criterion label')
 if(criterion!==undefined&&(![1,2,3,4,'1','2','3','4'].includes(criterion)||
    (id&&id!==String(criterion))))throw Error('Invalid criterion')
 if(id||criterion)name='['+(id||criterion)+'] '+(prefix?.[3]||name)
 return {name,steps:entry.steps.map(generatedStep)}
}
export function generatedScenarios(raw,onInvalid){
 if(object(raw,['scenarios','tests']))raw=field(raw,'scenarios','tests')
 else if(raw&&Object.hasOwn(raw,'steps'))raw=[raw]
 if(!Array.isArray(raw)||raw.length>4)throw Error('Invalid scenario list')
 return raw.flatMap((entry,i)=>{
  try{return normalizeScenarios([generatedScenario(entry)])}
  catch{onInvalid(i+1);return []}
 })
}

const compact=s=>s.replace(/\s+/g,' ').trim()

// Serialized by Playwright. Its isVisible() alone accepts fully transparent
// elements. Hit testing also catches clipped panels and full-page overlays.
function probe(element,mode){
 if(mode==='expanded'){
  if(element.getAttribute('aria-expanded')!=='true')return ''
  const ids=(element.getAttribute('aria-controls')||'').trim().split(/\s+/).filter(Boolean)
  let panels=ids.map(id=>document.getElementById(id))
  if(!ids.length && element.getAttribute('aria-haspopup')==='dialog')
   panels=[...document.querySelectorAll('dialog,[role="dialog"]')]
  if(!panels.length)return ''
  element=panels.find(panel=>panel?.getClientRects().length)
  if(!element)return 'expanded panel missing or hidden'
 }
 let opacity=1
 for(let node=element;node;node=node.parentElement){
  const style=getComputedStyle(node)
  if(style.display==='none'||style.visibility!=='visible'||style.contentVisibility==='hidden')return 'hidden by CSS'
  opacity*=Number(style.opacity)
  if(opacity<=0.01)return 'transparent element or parent'
  if(mode==='action'&&(node.inert||node.getAttribute('aria-disabled')==='true'))return 'disabled element or parent'
 }
 if(mode==='action'&&(element.matches(':disabled')||getComputedStyle(element).pointerEvents==='none'))return 'disabled or pointer-events:none'
 if(mode==='baseline')return ''
 const r=element.getBoundingClientRect()
 const x=Math.max(0,r.left),y=Math.max(0,r.top)
 const w=Math.min(innerWidth,r.right)-x,h=Math.min(innerHeight,r.bottom)-y
 if(w<=0||h<=0)return 'outside viewport'
 for(const [a,b] of [[.5,.5],[.1,.1],[.9,.9],[.1,.9],[.9,.1]]){
  const hit=document.elementFromPoint(x+a*w,y+b*h)
  if(hit&&(element.contains(hit)||(mode==='read'&&hit.contains(element))))return ''
 }
 return 'covered, clipped or unreachable'
}

async function ready(locator,mode,signal){
 if(mode==='action'){
  await locator.waitFor({state:'visible',timeout:1800})
  await locator.scrollIntoViewIfNeeded({timeout:1200})
 }
 const deadline=Date.now()+1100
 while(true){
  signal.throwIfAborted()
  if(mode==='expanded'&&!await locator.count())return
  const problem=await locator.evaluate(probe,mode,{timeout:900})
  if(!problem)return
  if(Date.now()>=deadline)throw Error((mode==='expanded'?'Expanded panel: ':'')+problem)
  await new Promise(resolve=>setTimeout(resolve,70))
 }
}

async function matches(locator,{action,value},baseline=false){
 if(action==='count'){
  const rendered=await locator.evaluateAll(nodes=>nodes.filter(n=>n.getClientRects().length&&n.checkVisibility({opacityProperty:true,visibilityProperty:true})).length)
  return rendered===value
 }
 let visible=await locator.isVisible()
 // Off-screen content is still present. Do not treat a scroll as a state change.
 if(action==='hidden')return !visible||Boolean(await locator.evaluate(probe,'baseline',{timeout:900}))
 if(visible){
  if(baseline)visible=!await locator.evaluate(probe,'baseline',{timeout:900})
  else{
   await locator.scrollIntoViewIfNeeded({timeout:900})
   visible=!await locator.evaluate(probe,'read',{timeout:900})
  }
 }
 if(!visible||action==='visible')return visible
 if(action==='value')return await locator.inputValue({timeout:500})===value
 const actual=compact(await locator.innerText({timeout:500}))
 return action==='text'?actual===compact(value):actual.includes(compact(value))
}

export async function runScenario(page,scenario,signal){
 const last=scenario.steps.findLastIndex(s=>inputs.has(s.action))
 const results=scenario.steps.slice(last+1)
 const changed=new Set()
 for(const [index,step] of scenario.steps.entries()){
  signal.throwIfAborted()
  const {action,selector,value}=step
  const locator=page.locator('css='+selector)
  const opts={timeout:1800}
  try{
   if(inputs.has(action))await ready(locator,'action',signal)
   if(index===last){
    // Baselines are read-only. Complete all probes before the interaction.
    await Promise.all(results.map(async expected=>{
     signal.throwIfAborted()
     if(expected.action==='value'&&scenario.steps.some(s=>
      (s.action==='fill'||s.action==='select')&&s.selector===expected.selector&&s.value===expected.value))return
     try{
      if(!await matches(page.locator('css='+expected.selector),expected,true))changed.add(expected)
     }catch{signal.throwIfAborted()} // An ambiguous baseline cannot prove a change.
    }))
    signal.throwIfAborted()
   }
   if(action==='click'){
    await locator.click(opts)
    await ready(locator,'expanded',signal)
   }
   else if(action==='fill')await locator.fill(value,opts)
   else if(action==='press')await locator.press(value,opts)
   else if(action==='select')await locator.selectOption({value},opts)
   else {
    const deadline=Date.now()+1600
    while(!await matches(locator,step)){
     signal.throwIfAborted()
     if(Date.now()>=deadline)throw Error('Expected '+action+' '+(value??''))
     await page.waitForTimeout(80)
    }
   }
  }catch(e){
   signal.throwIfAborted()
   throw Error(scenario.name+' step '+(index+1)+' '+action+' '+selector+' — '+e.message.split('\n')[0])
  }
 }
 // All assertions passed. They may still describe the initial page.
 return {confirmed:changed.size>0}
}
