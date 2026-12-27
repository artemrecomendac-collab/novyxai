// Keep user-entered rates exact, even for fractional dollars per million tokens.
const million=1_000_000n
const local={input:0n,output:0n}
const key=(provider,model)=>JSON.stringify([provider,model])
const quote=(rates,provider,model)=>provider==='ollama'?local:rates.get(key(provider,model))
const cost=(rate,input,output)=>rate.input*BigInt(input)+rate.output*BigInt(output)
function decimal(value,usage){
 if(!/^\d{1,9}(?:\.\d{1,9})?$/.test(value))throw Error(usage)
 const [whole,fraction='']=value.split('.')
 return BigInt(whole+fraction.padEnd(9,'0'))
}
function money(value,digits=9){
 const s=value.toString().padStart(digits+1,'0')
 return '$'+s.slice(0,-digits)+('.'+s.slice(-digits)).replace(/0+$/,'').replace(/\.$/,'')
}

// The model is selected before any code is sent. Once selected, keep it for
// the whole command including retries. These weights rank models only, never
// authorize a request. reserve() still checks the actual payload and limit.
function workload(task,{files=0,contextBytes=0,repair=false}={}){
 const text=task.trim().toLowerCase()
 const namedFiles=new Set(text.match(/[\w./-]+\.(?:[cm]?[jt]sx?|html?|css|py|rs|go|java|vue|svelte|json)\b/g))
 const broad=/\b(?:app|apps|application|website|project|refactor\w*|architect\w*|debug\w*|migrat\w*|security|auth\w*|database|integrat\w*|checkout|payment\w*|backend|frontend|api|full[ -]?stack|multi[ -]?file|concurrency|race condition)\b|архитект|архітект|рефактор|проект|проєкт|приложен|додаток|сайт|ошиб|помилк|миграц|міграц|безопас|безпек|авториз|баз[уыаі] дан|интеграц|інтеграц|корзин|кошик|оплат/u
 const steps=/[;\n]|\b(?:then|and also)\b|затем|после этого|потім/u
 if(repair||files>1||contextBytes>16384||namedFiles.size>1||text.length>=120||broad.test(text)||steps.test(text))return null
 const edit=/\b(?:rename|replace|typo|format|color|label|comment|text|spacing)\b|переимен|замен|опечат|отступ|текст|цвет|переймен|заміни|колір/u.test(text)
 return {input:1200+Math.ceil((contextBytes+Buffer.byteLength(text))/3),output:edit?400:1600}
}

export function createLimits(){
 let settings
 const rates=new Map()
 function budget(arg=''){
  const text=arg.trim()
  if(text==='off')settings=undefined
  else if(text){
   const usage='Use /budget REQUESTS [USD] or /budget off. Example: /budget 10 0.05'
   const [requests,usd,...extra]=text.split(/\s+/)
   if(extra.length||!/^\d+$/.test(requests)||!Number.isSafeInteger(+requests)||+requests<1)throw Error(usage)
   const cap=usd===undefined?undefined:decimal(usd,usage)*million
   if(cap===0n)throw Error(usage)
   settings={requests:+requests,cap}
  }
  if(!settings)return 'Task budget OFF'
  const usd=settings.cap?' · '+money(settings.cap,15)+' estimated limit based on /rate (provider charges may differ)':''
  return 'Task budget · '+settings.requests+' requests per command including retries'+usd
 }
 function rate(provider,model,arg=''){
  if(!model)throw Error('Select a model first with /model or /connect.')
  const text=arg.trim()
  if(provider==='ollama')return 'Ollama · local generation counts toward the request limit only.'
  const id=key(provider,model)
  const usage='Use /rate INPUT OUTPUT in USD per million tokens or /rate off. Example: /rate 0.2 0.5'
  if(text==='off')rates.delete(id)
  else if(text){
   const parts=text.split(/\s+/)
   if(parts.length!==2)throw Error(usage)
   const [input,output]=parts.map(n=>decimal(n,usage))
   rates.set(id,{input,output})
  }
  const current=rates.get(id)
  return provider+' / '+model+' · '+(current
   ?money(current.input)+' input · '+money(current.output)+' output per million tokens'
   :'rates unset. '+usage)
 }
 function routing(provider,model,route,task,lang='en',context){
  const pick=(id,en,ru)=>({model:id,reason:lang==='ru'?ru:en})
  if(!route||route===model||!model)return pick(model,'Primary only','Только основная модель')
  const work=workload(task,context)
  if(!work)return pick(model,'Primary for complex tasks or repairs','Основная модель для сложной задачи или исправления')
  if(provider==='ollama')return pick(route,'Local alternative for a simple task','Локальная альтернатива для простой задачи')
  const primary=quote(rates,provider,model),alternate=quote(rates,provider,route)
  if(!alternate){
   if(primary||settings?.cap)return pick(model,'Alternative rate unknown, keeping primary','Тариф альтернативы неизвестен, оставлена основная модель')
   return pick(route,'Simple task, prices unknown','Простая задача, цены неизвестны')
  }
  if(!primary)return pick(route,'Simple task, only alternative has a known rate','Простая задача, известен только тариф альтернативы')
  const estimate=r=>cost(r,work.input,work.output)
  const a=estimate(primary),b=estimate(alternate)
  const choice=pick(b<a?route:model,'Sample cost (primary vs alternative)','Пример стоимости (основная и альтернативная)')
  choice.reason+=' · '+money(a,15)+' / '+money(b,15)+' → '+choice.model
  return choice
 }
 const choose=(...args)=>routing(...args).model
 function begin(){
  const policy=settings
  const prices=new Map(rates)
  let attempts=0,spent=0n
  function reserve(provider,model,messages,maxOutput){
   if(!policy)return ()=>{}
   if(attempts>=policy.requests)throw Error('Task request limit reached. Review /budget before continuing.')
   const price=quote(prices,provider,model)
   let held=0n
   if(policy.cap){
    if(!price)throw Error('No /rate for '+provider+' / '+model+'. Set its input and output rates before continuing.')
    if(!Number.isSafeInteger(maxOutput)||maxOutput<1)throw Error('Missing output limit. Request blocked.')
    // Approximate prompt tokens conservatively by UTF-8 bytes plus message framing.
    // Neither this estimate nor supplied rates can guarantee the final invoice.
    const input=Buffer.byteLength(JSON.stringify(messages))+64
    held=cost(price,input,maxOutput)
    if(spent+held>policy.cap)throw Error('Estimated task cost '+money(spent+held,15)+' exceeds /budget '+money(policy.cap,15)+'. Request blocked.')
   }
   // No await between testing and reserving: parallel workers share this balance.
   attempts++
   spent+=held
   let settled=false
   return result=>{
    if(settled||!policy.cap)return
    settled=true
    // Failed, partial and unmetered calls retain the full reservation.
    if(!result||result.estimated||![result.input,result.output].every(n=>Number.isSafeInteger(n)&&n>0))return
    spent+=cost(price,result.input,result.output)-held
   }
  }
  function report(){
   if(!policy)return ''
   const usd=policy.cap?' · estimated incl. reservations '+money(spent,15)+' / '+money(policy.cap,15):''
   return 'Task budget · '+attempts+'/'+policy.requests+' requests'+usd
  }
  return {reserve,report,get used(){return attempts>0}}
 }
 return {budget,rate,choose,routing,begin}
}
