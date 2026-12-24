export const WAIT_MS=120000
export function taskClock(now=()=>performance.now()){
 let left=WAIT_MS
 const fail=()=>new Error('Истекли 2 минуты ожидания модели. Текущий запрос остановлен. Попробуй задачу поменьше или другую модель.')
 return {
  remaining:()=>Math.max(0,Math.ceil(left/1000)),
  async run(signal,fn){
   if(left<=0)throw fail()
   const start=now()
   const timeout=AbortSignal.timeout(Math.max(1,Math.ceil(left)))
   const combined=AbortSignal.any([signal,timeout])
   try{
    const answer=await fn(combined)
    if(timeout.aborted||now()-start>=left)throw fail()
    return answer
   }catch(error){
    if(timeout.aborted)throw fail()
    throw error
   }finally{left-=now()-start}
  }
 }
}
export function statusLine(provider,model,tokens,width){
 const label=provider==='openrouter'&&model.startsWith('openrouter/')?model.slice(11):model
 const prefix=provider+' / '
 const suffix='  |  '+tokens+' tok'
 const room=Math.max(4,width-prefix.length-suffix.length)
 return prefix+(label.length>room?label.slice(0,room-3)+'...':label)+suffix
}
