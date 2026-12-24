import {meter,geminiCounts,mergeGeminiUsage} from './api.js'
function checkUsage(){
 const ok=b=>{if(!b)throw Error('Gemini accounting failed')}
 const state={}
 mergeGeminiUsage(state,{usageMetadata:{promptTokenCount:100,candidatesTokenCount:2}})
 mergeGeminiUsage(state,{usage_metadata:{prompt_token_count:100,candidates_token_count:15,thoughts_token_count:5,total_token_count:120}})
 mergeGeminiUsage(state,{usageMetadata:{promptTokenCount:0}})
 const a=geminiCounts(state,[],'hello')
 ok(a.input===100&&a.output===20&&!a.estimated)
 const s=meter()
 s.record('gemini','gemini-3.5-flash-lite',a)
 ok(s.total()==='120'&&s.report().includes('$0.0000800'))
 const r=geminiCounts({},[{content:'привет'}],'hello')
 s.record('gemini','gemini-3.5-flash-lite',r)
 ok(r.estimated&&s.total()==='~124')
 const b=geminiCounts({input:12,total:46},[],'short')
 ok(b.output===34&&!b.estimated)
 s.record('ollama','local',{input:1,output:1})
 ok(s.report().includes('другие модели не включены'))
 return s.report()
}
checkUsage()
import {geminiId,geminiCatalog,geminiPayload,geminiChunk} from './api.js'
import {requestWithBackoff} from './api.js'
async function checkBackoff(){
 for(const [code,expected] of [[503,3],[401,1],[402,1],[429,1],[200,1]]){
  let calls=0
  const waits=[]
  await requestWithBackoff(async()=>({status:++calls===3?200:code}),new AbortController().signal,()=>{},async ms=>{waits.push(ms)})
  if(calls!==expected||(code===503&&waits.join(',')!=='2000,4000'))throw Error('Retry failure')
 }
 if(geminiPayload([]).generationConfig.maxOutputTokens!==2048||geminiPayload([],true).generationConfig.maxOutputTokens!==8192)throw Error('Gemini output limits')
}
await checkBackoff()
function checkGemini(){
 const ok=x=>{if(!x)throw Error('Gemini check failed')}
 const models=['gemini-2.5-flash','gemini-3.5-flash-lite','image-preview'].map(id=>({name:'models/'+id,supportedGenerationMethods:['generateContent']}))
 models.push({name:'models/chat-other',supportedGenerationMethods:['embedContent']})
 const list=geminiCatalog({models})
 ok(list.length===1&&list[0].id==='gemini-3.5-flash-lite')
 const body=geminiPayload([{role:'system',content:'sys'},{role:'user',content:'hi'},{role:'assistant',content:'ok'}])
 ok(body.contents[1].role==='model'&&body.systemInstruction.parts[0].text==='sys')
 const last=geminiChunk({candidates:[{content:{parts:[{thought:true,text:'skip'},{text:'Привет'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:3,candidatesTokenCount:1}})
 ok(last.text==='Привет'&&last.done&&last.input===3&&last.output===1)
 ok(geminiChunk({candidates:[{finishReason:'MAX_TOKENS'}]}).cut)
 let rejected=false
 try{geminiId('../abc')}catch{rejected=true}
 ok(rejected)
 return 'PASS: Gemini catalog, body, streaming, truncation, path validation'
}
console.log(checkGemini())
import {cloud,catalog,payload,claudeEvent,paymentError} from './api.js'
if(!paymentError('openrouter').message.includes('/model openrouter openrouter/free'))throw Error('Missing free model hint')
if(!paymentError('openrouter','12').message.includes('12 с.'))throw Error('Missing retry delay')
async function tests(){
 const ok=(condition)=>{if(!condition)throw Error('test failed')}
 const mock='dummy-test-value'
 for(const p of Object.keys(cloud)){
  const calls=[]
  const result=await catalog(p,mock,undefined,async(url,options)=>{
   calls.push(url)
   ok(url.startsWith('https://')&&!url.includes(mock)&&options.redirect==='error')
   if(p==='gemini'){
    ok(options.headers['x-goog-api-key']===mock)
    return {ok:true,json:async()=>({models:[{name:'models/chat-test',supportedGenerationMethods:['generateContent']}]})}
   }
   ok(p==='anthropic'?options.headers['x-api-key']===mock:options.headers.Authorization==='Bearer '+mock)
   return {ok:true,json:async()=>({data:url.endsWith('/key')?{label:'fake'}:[{id:'chat-test'},{id:'embed-test'},{id:'chat-test'}]})}
  })
  ok(result.join(',')==='chat-test')
  ok(calls.length===(p==='openrouter'?2:1))
  let rejected=false
  try{await catalog(p,mock,undefined,async()=>({ok:false,status:401}))}catch(e){rejected=e.message.includes('401')&&!e.message.includes(mock)}
  ok(rejected)
 }
 const body=payload('anthropic','model',[{role:'system',content:'instructions'},{role:'user',content:'hello'}])
 ok(body.system==='instructions'&&body.messages.length===1)
 let text='',state={}
 for(const e of [{type:'message_start',message:{usage:{input_tokens:5}}},{type:'content_block_delta',delta:{type:'text_delta',text:'Hi'}},{type:'message_delta',usage:{output_tokens:2}},{type:'message_stop'}])claudeEvent(e,state,s=>text+=s)
 ok(state.done&&state.input===5&&state.output===2&&text==='Hi')
 return 'PASS: six mock catalogs, headers, filtering, 401, Anthropic payload and stream'
}
console.log(await tests())
