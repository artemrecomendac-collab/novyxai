import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
import path from 'node:path'
import {taskClock} from './session.js'

// No external requests, pre-existing preferences or provider credentials.
const mock=()=>{
 globalThis.fetch=async(url,options)=>{
  if(url.endsWith('/api/tags'))return Response.json({models:[{name:'first'},{name:'second'}]})
  if(!url.endsWith('/api/chat'))throw Error('Unexpected network access')
  const {model,messages}=JSON.parse(options.body)
  const input=messages.at(-1).content
  let content='reply-'+model
  if(input.startsWith('{')){
   const data=JSON.parse(input)
   const write=['a.txt','b.txt']
   if(data.note!=='one\ntwo')throw Error('missing project notes')
   content=data.target?'file-'+data.target:JSON.stringify({plan:'pair',write,read:[],test:'none',batches:[write]})
  }else if(messages.length!==1)throw Error('Unexpected history')
  return Response.json({message:{content},done:true,prompt_eval_count:6,eval_count:3})
 }
}
const home=fs.mkdtempSync(path.resolve('novyx-it-'))
const cli=fileURLToPath(new URL('./dist/novyxai.js',import.meta.url))
function run(...lines){
 const preload='data:text/javascript;base64,'+Buffer.from('('+mock.toString()+')()').toString('base64')
 const res=spawnSync(process.execPath,['--import',preload,cli,'--plain'],{
  cwd:home,env:{HOME:home,USERPROFILE:home,PATH:process.env.PATH,SystemRoot:process.env.SystemRoot},
  encoding:'utf8',input:[...lines,'/exit',''].join('\n'),timeout:15000,windowsHide:true
 })
 assert.equal(res.status,0,res.stderr||String(res.error))
 return res.stdout
}
try{
 const first=run('/budget 1','/compare second | hello')
 assert.match(first,/reply-first/)
 assert.match(first,/request limit reached/i)
 assert.doesNotMatch(first,/reply-second/)
 const both=run('/budget 2','/compare second | hello','/history')
 assert.match(both,/reply-first[\s\S]+reply-second/)
 assert.match(both,/2\/2 requests/)
 assert.match(both,/No messages yet/)
 const stage=run('/memory one','yes','/memory add two','yes','/checkpoints on','yes','/parallel 2','/budget 3','/agent make two files','yes','yes','no')
 assert.match(stage,/Agent batches: a.txt \+ b.txt/)
 assert.match(stage,/3\/3 requests/)
 for(const n of ['a.txt','b.txt'])assert.equal(fs.readFileSync(path.join(home,n),'utf8'),'file-'+n)
 const undo=run('/memory','/checkpoints','/undo','yes','/checkpoints off','yes')
 assert.match(undo,/one\r?\ntwo/)
 assert.match(undo,/\[disk\] a.txt, b.txt/)
 for(const n of ['a.txt','b.txt'])assert(!fs.existsSync(path.join(home,n)),undo)
 let now=0
 const clock=taskClock(()=>now),signal=new AbortController().signal
 const gate=Promise.withResolvers()
 const a=clock.run(signal,async()=>gate.promise)
 now=10000
 await clock.run(signal,async()=>{now=50000})
 now=60000
 gate.resolve()
 await a
 assert.equal(clock.remaining(),60)
 console.log('PASS: built CLI comparison, shared budget and timer, parallel Agent, notes and undo after restart')
}finally{fs.rmSync(home,{force:true,recursive:true})}
