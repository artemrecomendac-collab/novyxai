// Natural-language routing only. No command strings from a model are executed.
export function intent(text){
 const s=text.trim().toLowerCase()
 const noRun=/(?:^|\s)(?:не\s+(?:надо\s+|нужно\s+)?запус|без\s+запуска|do not run|don't run|не запускай|не відкривай|не запускати|не запускайте)/u.test(s)
 const question=/^(?:как |как мне |что |зачем |почему |объясни|покажи пример|можно ли|як |how |why |explain |what )/u.test(s)
 if(question)return {create:false,run:false}
 const create=/(^|[\s,])(создай|сделай|создайте|сделайте|напиши|разработай|створи|зроби|напиши|create|build|make|write)(?=$|[\s,.:!?])/u.test(s)
 const run=!noRun&&/(^|[\s,])(запусти|запустите|запускай|запускайте|запустити|run|launch|start)(?=$|[\s,.:!?])/u.test(s)
 const code=/python|пайтон|питон|tkinter|node\.?js|javascript|программ|приложени|калькулятор|файл|сайт|скрипт|додаток|\.(py|m?js|cjs|html)\b|script|calculator|website|app\b/u.test(s)
 return {create:create&&(run||code),run}
}
const runnable=n=>typeof n==='string'&&/\.(py|js|mjs|cjs)$/i.test(n)
export function entry(files,task){
 const scripts=files.filter(runnable)
 const exact=scripts.filter(n=>task.toLowerCase().includes(n.toLowerCase()))
 if(exact.length===1)return exact[0]
 if(files.some(n=>/\.html?$/i.test(n))&&!scripts.some(n=>/\.py$/i.test(n)))return null
 if(scripts.length===1)return scripts[0]
 const main=scripts.filter(n=>/(^|\/)(main|app|index|server)\.(py|js|mjs|cjs)$/i.test(n))
 return main.length===1?main[0]:null
}
export function commandFor(name){
 if(!runnable(name)||!name.split('/').every(v=>/^[\p{L}\p{N}_-][\p{L}\p{N}_. -]*$/u.test(v)))throw Error('Нужен путь к файлу Python или Node.js внутри проекта.')
 return /\.py$/i.test(name)?{tool:'python',args:['-E','-s','-B','./'+name]}:{tool:'node',args:['./'+name]}
}
export async function confirmCommand(pick,log,cmd,folder){
 const options=['No','Yes','Show command']
 log('Запуск: '+cmd+'\nРазрешить выполнение с правами пользователя? По умолчанию No.')
 while(true){
  const selected=await pick(options,'No')
  if(selected==='Show command'){
   log('Команда: '+cmd+'\nРабочая папка: '+folder+'\nЗапуск без оболочки. Программа получает доступ к файлам и сети с твоими правами. Ключи провайдеров из окружения Novyx исключены. Закрой приложение для возврата в Novyx.')
   continue
  }
  return selected==='Yes'
 }
}
export async function launchFile(name,host,expected){
 const spec=commandFor(name)
 const cmd=[spec.tool,...spec.args.map(a=>a.includes(' ')?'"'+a+'"':a)].join(' ')
 const original=host.read(name)
 if(original==null)throw Error('Файл не найден: '+name)
 if(expected!==undefined&&expected!==original)throw Error('Файл изменился после предпросмотра. Проверь его заново.')
 host.log('Проверка синтаксиса · '+name)
 const check=await host.check(spec,original)
 if(!check.ok)return check
 host.log('Синтаксис проверен.')
 if(!host.auto&&!await confirmCommand(host.pick,host.log,cmd,host.cwd)){
  host.log('Запуск отменён. Файл сохранён.')
  return
 }
 if(host.read(name)!==original)throw Error('После проверки файл изменился. Запуск отменён.')
 host.log('Запуск · '+name)
 return host.start(spec)
}
