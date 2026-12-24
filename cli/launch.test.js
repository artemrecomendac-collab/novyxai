import {intent,entry,commandFor,launchFile} from './launch.js'
async function verify(){
 let count=0
 const ok=value=>{if(!value)throw Error('Failed launch test '+(count+1));count++}
 const act=intent('Сделай и запусти калькулятор на пайтон?')
 ok(act.create&&act.run)
 ok(intent('запусти на моем пк').run)
 ok(!intent('Как запустить калькулятор?').run)
 ok(!intent('создай приложение, но не запускай').run)
 ok(!intent('Напиши сказку').create)
 ok(entry(['index.html','app.js'],'')===null)
 ok(entry(['helper.py','main.py'],'')==='main.py')
 ok(!entry(['one.py','two.py'],''))
 ok(commandFor('тест 1.py').args.at(-1)==='./тест 1.py')
 ok(commandFor('main.js').tool==='node')
 for(const n of ['../hack.py','x.exe','file;calc.py','/x.js','test&echo.js']){
  let refused=false
  try{commandFor(n)}catch{refused=true}
  ok(refused)
 }
 const name='calculator.py',order=[]
 let source='print(42)',choices=['Show command','No']
 const h={cwd:'demo',log:()=>{},read:()=>source,
  check:async()=>{order.push('check');return {ok:true}},
  pick:async(options,selected)=>{ok(options[0]==='No'&&selected==='No');order.push('pick');return choices.shift()},
  start:async()=>{order.push('start');return {ok:true}}}
 await launchFile(name,h,source)
 ok(order.join(',')==='check,pick,pick')
 order.length=0;choices=['Show command','Yes']
 await launchFile(name,h,source)
 ok(order.join(',')==='check,pick,pick,start')
 order.length=0
 const result=await launchFile(name,{...h,check:async()=>({ok:false,log:'SyntaxError'})},source)
 ok(!result.ok&&order.length===0)
 let stopped=false
 try{await launchFile(name,{...h,pick:async()=>{source='changed';return 'Yes'}},source)}catch{stopped=true}
 ok(stopped&&!order.includes('start'))
 return 'PASS: '+count+' launch checks'
}
console.log(await verify())
