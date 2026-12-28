import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const cli=fileURLToPath(new URL('dist/novyxai.js',import.meta.url))
const root=fs.mkdtempSync(path.resolve('debug-test-'))
function mock(){
 globalThis.fetch=async(url,options)=>{
  if(url.endsWith('/api/tags'))return Response.json({models:[{name:'offline'}]})
  if(!url.endsWith('/api/chat'))throw Error('No network allowed')
  const {messages}=JSON.parse(options.body)
  const data=JSON.parse(messages.at(-1).content)
  let content
  if(data.target)content=data.diagnostics?.includes('SyntaxError')?JSON.stringify({edits:[{search:'const value = ;',replace:'const value = 42;'}]}):'const value = ;'
  else if(data.diagnostics){
   if(!data.diagnostics.includes('SyntaxError'))throw Error('Expected real syntax error')
   content='assign a number'
  }else content=JSON.stringify({plan:'one JS file',read:[],write:['index.js'],test:'syntax'})
  return Response.json({done:true,message:{content},prompt_eval_count:40,eval_count:20})
 }
}
try{
 const preload='data:text/javascript;base64,'+Buffer.from('('+mock.toString()+')()').toString('base64')
 const input=['/debug on','/repair 1','/budget 4','/agent Write a JS constant','yes','yes','yes','/dashboard','/exit',''].join('\n')
 const result=spawnSync(process.execPath,['--import',preload,cli,'--plain'],{cwd:root,env:{HOME:root,USERPROFILE:root,PATH:process.env.PATH,SystemRoot:process.env.SystemRoot},input,encoding:'utf8',timeout:20000,windowsHide:true})
 assert.equal(result.status,0,result.stderr)
 const out=result.stdout
 assert.match(out,/SyntaxError/)
 assert.match(out,/3\/4 requests/)
 assert.match(out,/Tester .*failed[\s\S]*Tester .*done/)
 assert.match(fs.readFileSync(path.join(root,'index.js'),'utf8'),/value = 42/)
 assert.equal((out.match(/--check /g)||[]).length,1)
 assert.doesNotMatch(out,/Invalid edit|Group not written/)
 console.log('PASS: compiled CLI, offline model, real JS syntax failure, in-memory repair and recheck, 3/4 requests')
}finally{fs.rmSync(root,{recursive:true,force:true})}
