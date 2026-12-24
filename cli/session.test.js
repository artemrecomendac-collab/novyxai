import {statusLine,taskClock} from './session.js'
async function verify(){
 const check=(x)=>{if(!x)throw Error('Failed check')}
 const status=statusLine('openrouter','openrouter/free',5475,72)
 check(status==='openrouter / free  |  5475 tok')
 check(!status.includes('ollama'))
 check(statusLine('ollama','qwen3.5:4b',0,56).includes('qwen3.5:4b'))
 check(statusLine('openrouter','x'.repeat(90),22,48).length<=48)
 let now=0
 const clock=taskClock(()=>now)
 const signal=new AbortController().signal
 check(clock.remaining()===120)
 await clock.run(signal,async()=>{now+=35000})
 now+=500000
 check(clock.remaining()===85)
 await clock.run(signal,async()=>{now+=83500})
 check(clock.remaining()===2)
 let failed=false
 try{await clock.run(signal,async()=>{now+=1600})}catch(e){failed=e.message.includes('2 минуты')}
 check(failed&&clock.remaining()===0)
 let called=false
 try{await clock.run(signal,async()=>{called=true})}catch{}
 check(!called)
 return 'PASS: model label, width, shared deadline, user pause and exhaustion'
}
console.log(await verify())
