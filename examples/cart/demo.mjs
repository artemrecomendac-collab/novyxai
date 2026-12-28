import {runAgent,historyStore} from '../../cli/agent.js'
import {checkProject} from '../../cli/workspace.js'
import {mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

// Offline demo. The model responses and permissions are scripted.
// The agent, filesystem edits, failure diagnosis and both Node runs are real.
const before=process.cwd(), dir=mkdtempSync(join(tmpdir(),'novyx-cart-'))
const test=`import {total} from './cart.mjs'
import assert from 'node:assert/strict'
assert.equal(total([7,3]),10)
assert.equal(total([7]),7)
assert.equal(total([]),0)
`
const task='Add up every price in the cart.'
const drafts=['export const total = prices => prices[0]','export const total = prices => prices.reduce((a,b) => a+b, 0)']
const outcomes=[]
try{
 process.chdir(dir)
 writeFileSync('cart.test.mjs',test)
 const io={
  read:name=>existsSync(name)?readFileSync(name,'utf8'):null,
  write:(name,old,value)=>{
   assert.equal(name,'cart.mjs')
   writeFileSync(name,value)
   console.log(value.trim())
  }
 }
 console.log(task)
 await runAgent(task,{io,history:historyStore(io),scan:()=>['cart.test.mjs'],preflight:true,cloud:'',debug:true,repairs:1,
  normalize:x=>x,bytes:Buffer.byteLength,log:s=>{if(s.startsWith('Repair'))console.log(s)},yes:async()=>true,
  call:async(system,data,draft,role)=>{
   if(role==='Architect')return JSON.stringify({plan:task,write:['cart.mjs'],read:['cart.test.mjs'],test:'node'})
   assert.equal(role,'Developer')
   if(outcomes.length)assert.match(data.diagnostics,/AssertionError|ERR_ASSERTION/)
   return drafts.shift()
  },
  check:async(kind,names)=>{
   assert.equal(kind,'node')
   console.log('node --test')
   const logs=[]
   const result=await checkProject(kind,names,async()=>true,s=>logs.push(s))
   outcomes.push(result.ok)
   console.log((result.log??logs.join("\n")).split('\n').filter(s=>/7 !== 10|pass \d|fail \d/.test(s)).map(s=>s.trim()).join('\n'))
   return result
  }})
 assert.deepEqual(outcomes,[false,true])
 assert.equal(io.read('cart.test.mjs'),test)
 console.log('cart.test.mjs unchanged')
}finally{
 process.chdir(before)
 rmSync(dir,{recursive:true,force:true})
}
