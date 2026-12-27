const url='https://openrouter.ai/api/v1/models'
export function decodeRates(data){
 const table=new Map()
 for(const {id,pricing:p} of data.data||[]){
  if(!id||!p||!['prompt','completion'].every(k=>typeof p[k]==='string'&&/^\d+(?:\.\d+)?$/.test(p[k])))continue
  if(['request','internal_reasoning'].some(k=>p[k]!==undefined&&Number(p[k])!==0))continue
  const rates=[p.prompt,p.completion].map(n=>Number(n)*1e6)
  if(rates.some((v,i)=>!Number.isFinite(v)||v>=1e9||v>0&&v<1e-9||v===0&&/[1-9]/.test(p[i?'completion':'prompt'])))continue
  table.set(id,rates.map(v=>v.toFixed(9).replace(/\.?0+$/,'')||'0').join(' '))
 }
 return table
}
export function pricing(limits,request=fetch){
 let table,until=0,manual=new Set()
 function rate(p,id,arg){
  const result=limits.rate(p,id,arg)
  if(p==='openrouter'&&arg)manual.add(id)
  return result
 }
 async function refresh(p,ids,forced=false){
  if(p!=='openrouter')return []
  if(forced||Date.now()>until){
   try{
    const r=await request(url,{redirect:'error',signal:AbortSignal.timeout(4000)})
    if(!r.ok)throw Error('HTTP '+r.status)
    table=decodeRates(await r.json())
    until=Date.now()+900000
   }catch{
    table=new Map()
    until=Date.now()+30000
   }
  }
  const result=[]
  for(const id of new Set(ids.filter(Boolean))){
   if(forced)manual.delete(id)
   if(manual.has(id))continue
   limits.rate(p,id,table.get(id)||'off')
   result.push(table.has(id)?limits.rate(p,id,''):'OpenRouter · '+id+' · /rate ?')
  }
  return result
 }
 return {rate,refresh}
}
