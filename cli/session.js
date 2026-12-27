export const WAIT_MS=120000
export function taskClock(now=()=>performance.now()){
 let left=WAIT_MS,active=0,start=0
 const remaining=()=>left-(active?now()-start:0)
 const fail=()=>new Error('Истекли 2 минуты ожидания модели. Текущий запрос остановлен. Попробуй задачу поменьше или другую модель.')
 return {
  remaining:()=>Math.max(0,Math.ceil(remaining()/1000)),
  async run(signal,fn){
   const available=remaining()
   if(available<=0)throw fail()
   if(!active)start=now()
   active++
   const timeout=AbortSignal.timeout(Math.max(1,Math.ceil(available)))
   const combined=AbortSignal.any([signal,timeout])
   try{
    const answer=await fn(combined)
    if(timeout.aborted||now()-start>=left)throw fail()
    return answer
   }catch(error){
    if(timeout.aborted)throw fail()
    throw error
   }finally{if(--active===0)left-=now()-start}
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
