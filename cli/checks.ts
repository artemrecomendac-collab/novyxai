import assert from 'node:assert/strict'
import fs from 'node:fs'
import {file,read,commit,clean,generate} from './core.ts'
const name='check-'+crypto.randomUUID()+'.txt'
const f=file(name)
try{
 for(const p of ['../outside','.env','a/.git/x','a/../file','secret.key','C:/outside','NUL','a:b'])assert.throws(()=>file(p))
 assert.equal(read(f),null)
 commit(name,null,'old')
 commit(name,'old','new')
 assert.equal(read(f),'new')
 fs.writeFileSync(f,'manual')
 assert.throws(()=>commit(name,'new','old'))
 assert.equal(read(f),'manual')
 commit(name,'manual',null)
 assert.equal(read(f),null)
 assert.equal(clean('\x1b[31mred\x1b[0m'),'red')
 console.log('PASS: paths, write, manual edit conflict, undo, terminal formatting')
}finally{fs.rmSync(f,{force:true})}
const real=globalThis.fetch
try{
 globalThis.fetch=async()=>new Response('data: {"choices":[{"delta":{"content":"Hello"}}]}\n\ndata: {"usage":{"prompt_tokens":4,"completion_tokens":1}}\n\ndata: [DONE]\n\n')
 const r=await generate('openrouter','test',[],()=>{},new AbortController().signal,()=> 'mock-key')
 assert.deepEqual(r,{answer:'Hello',input:4,output:1})
 globalThis.fetch=async()=>new Response('{"message":{"content":"partial"}}\n')
 await assert.rejects(generate('ollama','test',[],()=>{},new AbortController().signal))
 console.log('PASS: simulated SSE, incomplete local response')
}finally{globalThis.fetch=real}
// A partial response followed by UNAVAILABLE must never become part of the saved file.
const originalFetch=globalThis.fetch
try{
 let calls=0,shown='',retries=0
 const event=(o:any)=>'data: '+JSON.stringify(o)+'\n\n'
 const text=(value:string)=>event({candidates:[{content:{parts:[{text:value}]}}]})
 globalThis.fetch=async()=>new Response(++calls===1?
  text('unfinished')+event({error:{code:503,status:'UNAVAILABLE'}}):
  text('complete')+event({candidates:[{finishReason:'STOP'}]}))
 const result=await generate('gemini','gemini-3.5-flash-lite',[],s=>{shown+=s},new AbortController().signal,()=> 'mock-key',true,()=>{retries++})
 assert.equal(result.answer,'complete')
 assert.equal(shown,'complete')
 assert.equal(calls,2)
 assert.equal(retries,1)
 console.log('PASS: Gemini mid-stream 503, clean retry')
}finally{globalThis.fetch=originalFetch}
