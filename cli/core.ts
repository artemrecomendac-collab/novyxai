import fs from 'node:fs'
import path from 'node:path'
import {stripVTControlCharacters} from 'node:util'
import {cloud,headers,payload,claudeEvent,httpError,paymentError} from './api.js'
import {geminiId,geminiChunk,mergeGeminiUsage,geminiCounts,requestWithBackoff} from './api.js'
import {loadKey} from './vault.js'
import {streamLines,providerFailure,verifyReply} from './response.js'

export const clean=(s:string)=>stripVTControlCharacters(s).replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,c=>c==='\t'?'    ':'')
export function file(name:string){
 if(!name || path.isAbsolute(name)|| /[:*?"<>|]/.test(name))throw Error('Укажи относительный путь.')
 let full=fs.realpathSync('.')
 const parts=name.split(/[\\/]/)
 for(const part of parts){
  if(!part||part.startsWith('.')||/[ .]$/.test(part)||/^(con|nul|prn|aux|com\d|lpt\d|node_modules|id_rsa|id_ed25519|credentials|secrets?)(\.|$)|\.(pem|key|pfx|p12|env|sqlite|db|exe|cmd|bat|ps1)$/i.test(part))throw Error('Этот путь недоступен.')
  full=path.join(full,part)
  if(fs.lstatSync(full,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('Ссылки не поддерживаются.')
 }
 return full
}
export function read(f:string){
 const stat=fs.lstatSync(f,{throwIfNoEntry:false})
 if(!stat)return null
 if(!stat.isFile()||stat.nlink!==1||stat.size>48000)throw Error('Нужен обычный текстовый файл до 48 000 байт.')
 const s=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(f))
 if(s.includes('\0'))throw Error('Двоичный файл.')
 return s
}
export function commit(name:string,before:string|null,after:string|null){
 const f=file(name)
 if(read(f)!==before)throw Error('Файл изменился. Операция отменена.')
 if(after===null){if(before!==null)fs.unlinkSync(f);return}
 if(Buffer.byteLength(after)>48000||after.includes('\0'))throw Error('Результат слишком большой или двоичный.')
 if(before===null){fs.writeFileSync(f,after,{flag:'wx'});return}
 const tmp=f+'.novyx-'+crypto.randomUUID()
 fs.writeFileSync(tmp,after,{flag:'wx',mode:fs.statSync(f).mode})
 try{fs.renameSync(tmp,f)}finally{fs.rmSync(tmp,{force:true})}
}
export const base='http://127.0.0.1:11434'
export const providers={
 ollama:[base+'/api/chat',''],
 ...Object.fromEntries(Object.entries(cloud).map(([p,[url,name]])=>[p,[url+(p==='anthropic'?'/messages':'/chat/completions'),name]])) as Record<keyof typeof cloud,string[]>
}
export async function models(){
 const r=await fetch(base+'/api/tags',{signal:AbortSignal.timeout(4000),redirect:'error'})
 return (await r.json()).models.map((m:any)=>m.name).filter((n:string)=>!n.includes('cloud'))
}
export type Msg={role:string,content:string,images?:string[]}
export async function generate(provider:keyof typeof providers,model:string,messages:Msg[],print:(s:string)=>void,signal:AbortSignal,resolveKey=loadKey,fileDraft=false,onRetry=(seconds:number,attempt:number)=>{},budget?:any){
 if(provider!=='gemini'||!fileDraft)return generateOnce(provider,model,messages,print,signal,resolveKey,fileDraft,budget)
 // The entire draft attempt shares one retry budget, including errors after HTTP 200.
 const attempt=await requestWithBackoff(async()=>{
  try{
   const result=await generateOnce(provider,model,messages,()=>{},signal,resolveKey,true,budget)
   return {status:200,result}
  }catch(error:any){
   if(error?.geminiUnavailable)return error.geminiUnavailable
   throw error
  }
 },signal,onRetry)
 if(attempt.status===503){
  await attempt.body?.cancel().catch(()=>{})
  throw Error('Gemini 503 · Сервис пока недоступен. Черновик не завершён. Повтори /continue позже или выбери другую модель через /pick.')
 }
 signal.throwIfAborted()
 print(clean(attempt.result.answer))
 return attempt.result
}
async function generateOnce(provider:keyof typeof providers,model:string,messages:Msg[],print:(s:string)=>void,signal:AbortSignal,resolveKey:typeof loadKey,fileDraft:boolean,budget?:any){
 const local=provider==='ollama'
 const url=provider==='gemini'?cloud.gemini[0]+'/models/'+geminiId(model)+':streamGenerateContent?alt=sse':providers[provider][0]
 if(!model)throw Error('Выбери модель через /model.')
 const secret=local?'':resolveKey(provider)
 if(!local&&!secret)throw Error('Сначала выполни /connect '+provider)
 const body:any=payload(provider,model,messages,fileDraft)
 signal.throwIfAborted()
 const maxOutput=body.options?.num_predict??body.generationConfig?.maxOutputTokens??body.max_completion_tokens??body.max_tokens
 const settle=budget?.reserve(provider,model,messages,maxOutput)
 const send=()=>fetch(url,{method:'POST',signal,redirect:'error',
 headers:{'Content-Type':'application/json',...(local?{}:headers(provider,secret))},
 body:JSON.stringify(body)})
 const response=await send()
 if(provider==='gemini'&&fileDraft&&response.status===503)
  throw Object.assign(httpError(503),{geminiUnavailable:response})
 if(response.status===402)throw paymentError(provider,response.headers.get('retry-after'))
 if(provider==='gemini'&&response.status===404)throw Error('HTTP 404 · Google не нашёл '+model+' для генерации с этим ключом. Выбери другую модель через /connect gemini.')
 if(!response.ok||!response.body)throw httpError(response.status)
 const claude={input:0,output:0,cut:false,done:false}
 const usage={}
 let answer='',done=false,cut=false,input=0,output=0,finish=''
 for await(let l of streamLines(response.body.pipeThrough(new TextDecoderStream()))){
   if(!l||(!local&&!l.startsWith('data:')))continue
   if(!local)l=l.slice(5).trim()
   if(l==='[DONE]'){if(provider!=='anthropic')done=true;break}
   const p=JSON.parse(l)
   if(provider==='gemini'&&fileDraft&&(Number(p?.error?.code)===503||p?.error?.status==='UNAVAILABLE'))
    throw Object.assign(httpError(503),{geminiUnavailable:{status:503}})
   providerFailure(p)
   if(provider==='gemini'){
    mergeGeminiUsage(usage,p)
    const chunk=geminiChunk(p)
    if(chunk.text){answer+=chunk.text;print(clean(chunk.text))}
    input=chunk.input??input;output=chunk.output??output
    done=done||chunk.done;cut=cut||chunk.cut
    continue
   }
   if(provider==='anthropic'){
    claudeEvent(p,claude,(s:string)=>{answer+=s;print(clean(s))})
    input=claude.input;output=claude.output;cut=claude.cut;done=claude.done
    continue
   }
   const content=local?p.message?.content:p.choices?.[0]?.delta?.content
   if(content){answer+=content;print(clean(content))}
   if(local&&p.done){done=true;input=p.prompt_eval_count;output=p.eval_count;cut=p.done_reason==='length'}
   if(!local&&p.usage){input=p.usage.prompt_tokens;output=p.usage.completion_tokens}
   if(p.choices?.[0]?.finish_reason)finish=p.choices[0].finish_reason
   if(finish==='length')cut=true
 }
 verifyReply(answer,done,cut,finish)
 const result=provider==='gemini'?{answer,...geminiCounts(usage,messages,answer)}:{answer,input:input||0,output:output||0}
 settle?.(result)
 return result
}
