export function mergeGeminiUsage(state,event){
 const u=event.usageMetadata??event.usage_metadata??event.usage
 if(!u)return
 const fields={
  input:u.promptTokenCount??u.prompt_token_count??u.prompt_tokens,
  output:u.candidatesTokenCount??u.candidates_token_count??u.completion_tokens,
  total:u.totalTokenCount??u.total_token_count??u.total_tokens,
  thinking:u.thoughtsTokenCount??u.thoughts_token_count,
  cached:u.cachedContentTokenCount??u.cached_content_token_count
 }
 for(const [field,value] of Object.entries(fields)){
  if(Number.isSafeInteger(value)&&value>=0)state[field]=Math.max(state[field]||0,value)
 }
}
export function geminiCounts(state,messages,answer){
 const estimate=s=>Math.max(1,Math.ceil(Array.from(s).length/3))
 const generated=(state.output||0)+(state.thinking||0)
 const knownIn=state.input||0
 const knownOut=Math.max(generated,knownIn?(state.total||0)-knownIn:0)
 const input=knownIn||estimate(messages.map(m=>m.content).join('\n'))
 const output=knownOut&&state.output?knownOut:Math.max(knownOut,state.thinking?state.thinking+estimate(answer):estimate(answer))
 const complete=!!(knownIn&&(state.output||(state.total>knownIn&&state.total-knownIn>(state.thinking||0))))
 return {input,output:complete?knownOut:output,estimated:!complete,cached:Math.min(state.cached||0,input)}
}
export function meter(){
 let input=0,output=0,estimated=false,usd=0,priced=0,other=0
 return {
  record(provider,model,r){
   input+=r.input;output+=r.output
   if(r.estimated||!r.input||!r.output)estimated=true
   if(provider==='gemini'&&model.replace(/^models\//,'')==='gemini-3.5-flash-lite'){
    const cached=r.cached||0
    usd+=((r.input-cached)*0.30+cached*0.03+r.output*2.50)/1000000
    priced++
   }else other++
  },
  total(){return (estimated?'~':'')+(input+output)},
  report(){
   const total='За сеанс · вход '+input+' · выход '+output+' токенов'+(estimated?' (есть оценки или неполные данные)':'')
   const price=priced?'\nGemini 3.5 Flash-Lite · по платному тарифу ≈ $'+usd.toFixed(7)+' · на бесплатном $0'+(other?' · другие модели не включены':''):''
   return total+price
  }
 }
}
export function geminiId(value){
 const id=String(value).replace(/^models\//,'')
 if(id==='gemini-2.5-flash')throw Error('Gemini 2.5 Flash устарела. Выбери /model gemini gemini-3.5-flash-lite или /connect gemini.')
 if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(id))throw Error('Неверный ID Gemini. Выбери модель через /connect gemini.')
 return id
}
export function geminiCatalog(page){
 if(!Array.isArray(page.models))throw Error('Google не вернул каталог моделей.')
 return page.models.flatMap(m=>{
  if(!m?.supportedGenerationMethods?.includes('generateContent')||!m.name)return []
  try{
   const id=geminiId(m.name)
   return /(?:image|robotics|computer-use|audio|tts|embedding|deep-research|live-|aqa$)/i.test(id)?[]:[{id}]
  }catch{return []}
 })
}
export async function requestWithBackoff(request,signal,report=()=>{},wait=pause){
 for(let attempt=0;attempt<=2;attempt++){
  signal.throwIfAborted()
  const response=await request()
  if(response.status!==503||attempt===2)return response
  const hint=response.headers?.get('retry-after')
  const minimum=hint?(/^\d+$/.test(hint)?Number(hint)*1000:Date.parse(hint)-Date.now()):0
  const delay=Math.max(2000*2**attempt,minimum||0)
  if(delay>15000)return response
  await response.body?.cancel().catch(()=>{})
  report(Math.ceil(delay/1000),attempt+1)
  await wait(delay,signal)
 }
}
function pause(ms,signal){
 return new Promise((resolve,reject)=>{
  signal.throwIfAborted()
  const abort=()=>{clearTimeout(timer);reject(signal.reason)}
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},ms)
  signal.addEventListener('abort',abort,{once:true})
 })
}
const visionProviders=new Set(['gemini','openai','openrouter','anthropic','ollama'])
export function supportsVision(provider){return visionProviders.has(provider)}
// Determine transport type from bytes, not the file extension supplied by a caller.
export function imageType(image){
 if(image.length>=5&&image[0]===255&&image[1]===216&&image[2]===255&&image.at(-2)===255&&image.at(-1)===217)return 'image/jpeg'
 if(image.length>=45&&image.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&
    image.readUInt32BE(8)===13&&image.toString('latin1',12,16)==='IHDR'&&image.toString('latin1',image.length-8,image.length-4)==='IEND')return 'image/png'
 if(image.length>=24&&image.toString('latin1',0,4)==='RIFF'&&image.readUInt32LE(4)===image.length-8&&
    /^WEBPVP8[ LX]$/.test(image.toString('latin1',8,16)))return 'image/webp'
 throw Error('Expected a JPEG, PNG or WebP screenshot.')
}
const mime=data=>imageType(Buffer.from(data,'base64'))
function validateImages(provider,messages){
 for(const [index,message] of messages.entries()){
  if(message.images===undefined)continue
  if(!supportsVision(provider))throw Error('Visual review is unavailable for this provider.')
  if(index!==messages.length-1||message.role!=='user'||typeof message.content!=='string'||!message.content.trim())
   throw Error('Screenshots require a final user message with a prompt.')
  if(!Array.isArray(message.images)||message.images.length<1||message.images.length>2)
   throw Error('Visual review expects one or two screenshots.')
  const limit=2*1024*1024
  for(const data of message.images){
   if(typeof data!=='string'||data.length>4*Math.ceil(limit/3))throw Error('Invalid or oversized screenshot.')
   const image=Buffer.from(data,'base64')
   if(image.length>limit||image.toString('base64')!==data)throw Error('Invalid or oversized screenshot.')
   imageType(image)
  }
 }
}
export function geminiPayload(messages,fileDraft=false){
 validateImages('gemini',messages)
 const text=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n')
 return {
  ...(text?{systemInstruction:{parts:[{text}]}}:{}),
  contents:messages.filter(m=>m.role!=='system').map(m=>({
   role:m.role==='assistant'?'model':'user',
   parts:[{text:m.content},...(m.images||[]).map(data=>({inlineData:{mimeType:mime(data),data}}))]
  })),
  generationConfig:{maxOutputTokens:fileDraft?8192:2048}
 }
}
export function geminiChunk(p){
 if(p.promptFeedback?.blockReason)throw Error('Google отклонил запрос.')
 const c=p.candidates?.[0],u=p.usageMetadata
 const reason=c?.finishReason
 if(reason&&!['STOP','MAX_TOKENS','FINISH_REASON_UNSPECIFIED'].includes(reason))throw Error('Google остановил генерацию. Ответ не записан.')
 return {
  text:(c?.content?.parts||[]).filter(v=>!v.thought&&typeof v.text==='string').map(v=>v.text).join(''),
  done:reason==='STOP',cut:reason==='MAX_TOKENS',
  input:u?.promptTokenCount,output:u?.candidatesTokenCount
 }
}
export const cloud={
 groq:['https://api.groq.com/openai/v1','GROQ_API_KEY'],
 openrouter:['https://openrouter.ai/api/v1','OPENROUTER_API_KEY'],
 openai:['https://api.openai.com/v1','OPENAI_API_KEY'],
 deepseek:['https://api.deepseek.com','DEEPSEEK_API_KEY'],
 gemini:['https://generativelanguage.googleapis.com/v1beta','GEMINI_API_KEY'],
 anthropic:['https://api.anthropic.com/v1','ANTHROPIC_API_KEY']
}
export function requireProvider(p){
 if(!Object.hasOwn(cloud,p))throw Error('Неизвестный провайдер. Используй /connect.')
 return cloud[p]
}
export function headers(p,key){
 requireProvider(p)
 if(!key||!/^[!-~]{6,1024}$/.test(key))throw Error('Проверь формат ключа.')
 if(p==='gemini')return {'x-goog-api-key':key}
 return p==='anthropic'?{'x-api-key':key,'anthropic-version':'2023-06-01'}:{Authorization:'Bearer '+key}
}
export function paymentError(provider,retry){
 const seconds=Number(retry)
 if(provider==='openrouter'&&Number.isSafeInteger(seconds)&&seconds>0)
  return Error('HTTP 402 · Временный лимит OpenRouter. Повтори через '+seconds+' с.')
 const hint=provider==='openrouter'?' Бесплатные модели: /model openrouter openrouter/free.':''
 return Error('HTTP 402 · Проверь остаток кредитов и лимит ключа.'+hint+' Локальная модель: /pick.')
}
export function httpError(n){
 if(n===503)return Error('HTTP 503 · Сервис временно недоступен. Подожди немного. Если есть черновик, выполни /continue.')
 if(n===402)return paymentError()
 return Error('HTTP '+n+' · '+({401:'Ключ не принят.',403:'Доступ запрещён. Проверь разрешения ключа.',429:'Лимит запросов или квоты. Повтори позже.',400:'Модель или параметры не поддерживаются.',404:'Модель или адрес не найдены.'}[n]||'Ошибка провайдера.'))
}
export async function catalog(p,key,signal,request=fetch){
 const [base]=requireProvider(p)
 async function get(path){
  const r=await request(base+path,{headers:headers(p,key),signal,redirect:'error'})
  if(r.status===402)throw paymentError(p,r.headers?.get('retry-after'))
  if(!r.ok)throw httpError(r.status)
  return r.json()
 }
 if(p==='openrouter'&&!(await get('/key'))?.data)throw Error('Проверка ключа не удалась.')
 const ids=new Set()
 let next='/models'
 for(let i=0;i<12&&next;i++){
  const page=await get(next)
  if(p==='gemini')page.data=geminiCatalog(page)
  if(!Array.isArray(page.data))throw Error('Провайдер не вернул каталог.')
  for(const m of page.data){
   if(typeof m?.id!=='string'||m.active===false)continue
   const id=p==='gemini'?m.id.replace(/^models\//,''):m.id
   if(!/^[\w./:+-]{1,180}$/.test(id)||/embed|moderation|whisper|transcrib|tts|image|dall-e|realtime|video|audio|sora|rerank|veo-|imagen-|guard|safeguard|^babbage|^davinci/i.test(id))continue
   ids.add(id)
  }
  next=page.has_more&&page.last_id?'/models?after_id='+encodeURIComponent(page.last_id):page.nextPageToken?'/models?pageToken='+encodeURIComponent(page.nextPageToken):''
 }
 if(!ids.size)throw Error('В каталоге нет подходящих моделей.')
 return [...ids].sort()
}
export function payload(p,model,messages,fileDraft=false){
 if(p==='gemini')return geminiPayload(messages,fileDraft)
 validateImages(p,messages)
 if(p==='ollama')return {model,messages,stream:true,...(model.startsWith('qwen3.5')?{think:false}:{}),options:{num_predict:fileDraft?4096:2048}}
 if(messages.at(-1)?.images){
  messages=messages.map(m=>{
   if(!m.images)return m
   const text={type:'text',text:m.content}
   const images=m.images.map(data=>p==='anthropic'?
    {type:'image',source:{type:'base64',media_type:mime(data),data}}:
    {type:'image_url',image_url:{url:'data:'+mime(data)+';base64,'+data}})
   return {role:m.role,content:p==='anthropic'?[...images,text]:[text,...images]}
  })
 }
 if(fileDraft&&p==='openrouter'&&(model==='openrouter/free'||model.endsWith(':free')))
  return {model,messages,stream:true,max_tokens:8192,stream_options:{include_usage:true}}
 if(p==='anthropic')return {model,stream:true,max_tokens:2048,system:messages.filter(m=>m.role==='system').map(m=>m.content).join('\n'),messages:messages.filter(m=>m.role!=='system')}
 return {model,messages,stream:true,...(p==='openai'?{max_completion_tokens:2048}:{max_tokens:2048}),...(p==='gemini'?{}:{stream_options:{include_usage:true}})}
}
export function claudeEvent(event,state,emit){
 if(event.type==='message_start')state.input=event.message?.usage?.input_tokens||0
 if(event.type==='content_block_delta'&&event.delta?.type==='text_delta')emit(event.delta.text)
 if(event.type==='message_delta'){
  state.output=event.usage?.output_tokens||0
  state.cut=event.delta?.stop_reason==='max_tokens'
 }
 if(event.type==='message_stop')state.done=true
}
