import fs from 'node:fs'
const id=process.argv[2]
if(!['pine','ash','elm','oak'].includes(id))throw Error()
const base=new URL('../dist/',import.meta.url).href
const {runAgent,historyStore}=await import(base+'agent.js')
const {fileText}=await import(base+'response.js')
const {contextSaver}=await import(base+'experience.js')
const {validateContracts}=await import(base+'contracts.js')
const shop=['pine','ash'].includes(id)
const task=(shop?
'Build a stationery shop website. Products Pen $3, Book $7 and Bag $20. Input #query filters .product cards by title immediately. Each card has .add. Group duplicate items in a cart with one .line per item, .plus .minus and .remove buttons per line, update output #total in dollars, persist cart after reload. Zero quantity removes a line. Button #clear empties cart. Keep cart usable during search.':
'Build a sales dashboard website. #month select values Jan Feb Mar. Jan sales 12 and 8, Feb sale 35, Mar empty. One tbody tr per sale, no placeholder rows. Output #total numeric. Add a decimal sale via input #amount and button #save. Reject blank and nonpositive amounts with visible #error. Persist changes after reload. Each sale has .delete button. Months are independent.')+
' Responsive at 390 and 1280 px. Exactly four files in this order index.html, style.css, data.js for data and state logic, app.js for UI. Vanilla JS, no external assets, packages or network. Compact code.'
fs.mkdirSync(id,{recursive:true})
const files=new Map(),io={read:k=>files.get(k)??null,write:(k,b,a)=>files.set(k,a)}
let i=0
const logs=[]
try{
 await runAgent(task,{io,scan:()=>[],history:historyStore(io),note:'',cloud:'',lang:'en',yes:async()=>true,log:s=>logs.push(s),preflight:true,parallel:1,repairs:1,saver:contextSaver(),normalize:fileText,bytes:s=>Buffer.byteLength(s),check:async()=>({incomplete:true}),call:async(system,data,draft,role)=>{
 const n=++i
 if(n>9)throw Error('budget')
 const req=id+'/q'+n+'.json',res=id+'/r'+n+'.txt'
 if(!fs.existsSync(res)){
 fs.writeFileSync(req,JSON.stringify({system,data},null,2))
 console.log(req,role,data.target||'');throw Error('pending')}
 return fs.readFileSync(res,'utf8').replace(/^\uFEFF/,'').trim()
 }})
 if(files.size===0)throw Error('No files')
 fs.writeFileSync(id+'/out.json',JSON.stringify({files:Object.fromEntries(files),task,issues:validateContracts(files,undefined,task),calls:i,logs}))
 console.log('DONE',id,i,[...files.keys()])
}catch(e){if(e.message!=='pending')throw e}
