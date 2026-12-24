import {createUI} from './ui.js'
async function checkUI(createUI){
 const handlers={}
 const stdin={on:(e,f)=>{handlers[e]=f}}
 const rl={on(){},setPrompt(s){this.promptValue=s},prompt(){}}
 let log=''
 const stdout={columns:72,write:s=>{log+=s}}
 const test=(ok,why)=>{if(!ok)throw Error(why)}
 const ui=createUI(rl,stdin,stdout,true)
 ui.banner('C:/demo')
 const key=name=>handlers.keypress('',{name})
 const line=await ui.input(async()=>{key('tab');return 'Привет'},'qwen3.5:4b','ollama',101)
 test(line==='Привет'&&ui.mode==='Plan'&&log.includes('101 tok'),'prompt')
 const selected=await ui.pick(async()=>{key('down');return ''},['a','b'],'a')
 test(selected==='b','picker')
 test(await ui.pick(async()=>'0',['a'],'a')===null,'cancel')
 const stream=ui.stream(false)
 stream.push('**те');stream.push('ст**\n```py\nprint(1)\n```\n');stream.finish()
 test(log.includes('тест')&&!log.includes('**')&&log.includes('print(1)'),'markdown')
 const raw=ui.stream(true);raw.push('**a**');raw.finish()
 test(log.endsWith('**a**'),'file preview')
 const simple=createUI(rl,stdin,stdout,false)
 test(await simple.input(async s=>s,'local','ollama',0)==='local > ','plain')
 return 'PASS: prompt, Tab, picker, cancel, Markdown, raw preview, plain'
}
console.log(await checkUI(createUI))
