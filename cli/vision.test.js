import assert from 'node:assert/strict'
import {payload,supportsVision} from './api.js'
import {generate} from './core.ts'

// Stub image envelopes: no real screenshot, credentials, model or network.
const images=[1,2].map(i=>Buffer.from([255,216,255,224,i,255,217]).toString('base64'))
const messages=[{role:'system',content:'Inspect UI'},{role:'user',content:'Check cart',images}]
const original=structuredClone(messages)
for(const provider of ['gemini','openai','openrouter','anthropic','ollama']){
 assert(supportsVision(provider))
 const body=payload(provider,'model',messages)
 if(provider==='gemini'){
  assert.deepEqual(body.contents[0].parts,[{text:'Check cart'},...images.map(data=>({inlineData:{mimeType:'image/jpeg',data}}))])
 }else if(provider==='anthropic'){
  assert.equal(body.system,'Inspect UI')
  assert.deepEqual(body.messages[0].content,[...images.map(data=>({type:'image',source:{type:'base64',media_type:'image/jpeg',data}})),{type:'text',text:'Check cart'}])
 }else if(provider==='ollama'){
  assert.deepEqual(body.messages,original)
  assert.equal(body.options.num_predict,2048)
 }else{
  assert.deepEqual(body.messages[1].content,[{type:'text',text:'Check cart'},...images.map(data=>({type:'image_url',image_url:{url:'data:image/jpeg;base64,'+data}}))])
 }
 assert.deepEqual(messages,original)
}
for(const p of ['deepseek','groq','other']){
 assert.equal(supportsVision(p),false)
 assert.throws(()=>payload(p,'model',messages),/unavailable/)
}
for(const invalid of [[],[...images,images[0]],null,[null],['https://example.invalid/'],['YWJj'],['X'.repeat(3000000)]]){
 assert.throws(()=>payload('openai','model',[{...messages[1],images:invalid}]),/screenshot/i)
}
assert.throws(()=>payload('ollama','model',[...messages,{role:'user',content:'new turn'}]),/final user/)
assert.throws(()=>payload('gemini','model',[{...messages[1],role:'system'}]),/final user/)

const fetchBefore=globalThis.fetch
let sent=0,settled=false
try{
 globalThis.fetch=async(url,request)=>{
  sent++
  assert.deepEqual(JSON.parse(request.body),payload('gemini','model',messages))
  const chunk={candidates:[{content:{parts:[{text:'OK'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:450,candidatesTokenCount:2}}
  return new Response('data: '+JSON.stringify(chunk)+'\n\n')
 }
 const call=budget=>generate('gemini','model',messages,()=>{},AbortSignal.timeout(3000),()=> 'fake-credential',false,undefined,budget)
 await assert.rejects(call({reserve(){throw Error('budget exhausted')}}),/budget exhausted/)
 assert.equal(sent,0)
 const reply=await call({reserve(p,m,data){
  assert.deepEqual(data,original)
  return result=>{settled=true;assert.equal(result.input,450)}
 }})
 assert.equal(reply.answer,'OK')
 assert(settled)
 assert.equal(sent,1)
}finally{globalThis.fetch=fetchBefore}
console.log('PASS vision: five JPEG payloads, image validation, mock Gemini stream and budget')
