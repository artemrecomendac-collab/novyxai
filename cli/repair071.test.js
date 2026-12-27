import assert from 'node:assert/strict'
import {historyStore,runAgent} from './agent.js'

const cart=['index.html','theme.css','src/cart.js','cart.test.js','package.json']
const scenario=[{name:'[1] Remove item',steps:[{action:'click',selector:'.remove'},{action:'text',selector:'#total',value:'0'}]}]
const original={
 'index.html':'<link rel="stylesheet" href="theme.css"><span id="total">3</span><script src="src/cart.js"></script>',
 'theme.css':'button{padding:1em}',
 'src/cart.js':"function remove(index){}; const row='<button class=\"remove\" onclick=\"remove(0)\">X</button>'",
 'cart.test.js':'// test invariant',
 'package.json':'{}'
}
const fixed=original['src/cart.js'].replaceAll('remove(','removeItem(')

function fixture(){
 const files=new Map(),requests=[],writes=[],runs=[],logs=[],progress=[]
 const io={read:n=>files.get(n)??null,write:(name,before,after)=>files.set(name,after)}
 const plan={plan:'shop',read:[],write:cart,test:'syntax',criteria:['Remove cart item']}
 const h={
  history:historyStore(io),io,scan:()=>[...files.keys()],debug:true,cloud:'mock',browser:true,
  normalize:s=>s,bytes:Buffer.byteLength,log:s=>logs.push(s),repairs:3,yes:async()=>true,
  progress:s=>progress.push(s),
  async permit(kind,text,paths){
   assert.equal(kind,'write')
   writes.push(paths)
   return true
  },
  async call(system,data,draft,role){
   requests.push(data.target||role)
   if(role==='Architect')return JSON.stringify(plan)
   if(!draft&&role==='Tester'){
    assert.equal(data.diagnostics,undefined,'static findings should not trigger another diagnosis request')
    return JSON.stringify(scenario)
   }
   if(!runs.length)return original[data.target]
   assert.equal(data.target,'src/cart.js')
   assert.match(data.diagnostics,/removeItem/)
   assert.equal(data.current,original['src/cart.js'])
   return fixed
  },
  async check(kind,names,suite){
   assert.deepEqual(names,cart)
   assert.deepEqual(suite.checks,scenario)
   runs.push(kind)
   return {ok:true}
  }
 }
 return {h,files,requests,writes,runs,logs,progress}
}

{
 const {h,files,requests,writes,runs,logs}=fixture()
 await runAgent('Build a website',h)
 assert.deepEqual(requests,['Architect',...cart,'Tester','src/cart.js'])
 assert.deepEqual(writes,[cart,['src/cart.js']])
 assert.deepEqual(runs,['syntax','syntax'])
 assert.equal(files.get('src/cart.js'),fixed)
 assert.ok(logs.some(s=>s.includes('listed checks passed')))
 h.history.undo()
 assert.equal(files.get('src/cart.js'),original['src/cart.js'])
}

{
 const {h,files,requests,progress,runs}=fixture()
 const call=h.call
 h.call=async(...args)=>{
  if(runs.length)throw Error('budget exhausted')
  return call(...args)
 }
 await assert.rejects(runAgent('Build a website',h),/budget exhausted/)
 const resume=progress.at(-1)
 assert.deepEqual(resume.repair.targets,['src/cart.js'])
 assert.equal(resume.repair.attempt,1)
 assert.equal(files.get('src/cart.js'),original['src/cart.js'])
 requests.length=0
 await runAgent('Build a website',{...h,resume,call})
 assert.deepEqual(requests,['src/cart.js'])
 assert.equal(files.get('src/cart.js'),fixed)
}

{
 const {h,files,runs}=fixture()
 const permit=h.permit
 h.permit=async(...args)=>{
  if(runs.length)files.set('theme.css','manual edit')
  return permit(...args)
 }
 await assert.rejects(runAgent('Build a website',h),/File changed during repair/)
 assert.equal(files.get('src/cart.js'),original['src/cart.js'])
 assert.equal(files.get('theme.css'),'manual edit')
}

{
 const {h,files,requests,runs}=fixture()
 h.yes=async q=>!q.startsWith('Попробовать исправить')
 await runAgent('Build a website',h)
 assert.deepEqual(requests,['Architect',...cart,'Tester'])
 assert.equal(runs.length,1)
 assert.equal(files.get('src/cart.js'),original['src/cart.js'])
}

for(const [log,target] of [
 ['C:\\demo\\src\\cart.js:9:1\nSyntaxError: unexpected token','src/cart.js'],
 ['Horizontal overflow at 390px','theme.css'],
 ['Step 2 expected cart total 0','src/cart.js']
]){
 const {h,requests,logs}=fixture()
 const files={...original,'src/cart.js':'const total=3;'}
 const call=h.call
 h.debug=false
 h.call=async(s,d,draft,role)=>{
  if(!draft)return call(s,d,draft,role)
  requests.push(d.target)
  return files[d.target]+(d.diagnostics?' /* fixed */':'')
 }
 h.check=async()=>({ok:false,log})
 await runAgent('Build a website',h)
 assert.deepEqual(requests,['Architect',...cart,'Tester',target])
 assert.ok(logs.some(s=>s.includes('Same failure')))
}
console.log('PASS: targeted repair, static diagnosis, unchanged suite, resume, test protection, consent, manual edits and repeated failures')
