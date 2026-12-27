// Permissions last for this process only. Never infer approval from prompt text.
export function accessControl({ask,yes,info,language,interactive}){
 let mode='ask'
 const msg=(en,ru)=>language()==='ru'?ru:en
 function describe(){
  info('/access '+mode+' · '+process.cwd())
  info(msg('ask — confirm each step\nproject — automatic web edits, syntax and isolated browser checks\nfull — project edits, local tests, program launches and /run with your OS rights',
   'ask — подтверждать каждый шаг\nproject — автозапись веб-файлов, проверка синтаксиса и изолированный браузер\nfull — правки проекта, тесты, запуск программ и /run с правами пользователя'))
 }
 async function select(value){
  if(!value){describe();return}
  if(!['ask','project','full'].includes(value))throw Error('/access ask | project | full')
  if(value==='ask'||value===mode||mode==='full'&&value==='project'){mode=value;describe();return}
  if(!interactive)throw Error(msg('Use an interactive terminal to grant access.','Для выдачи доступа нужен интерактивный терминал.'))
  const warning=value==='full'
   ?msg('FULL: generated programs, project tests and your /run commands may change files anywhere on the PC and use the network without another prompt. Only trust known projects.',
   'FULL: программы ИИ, тесты и ваши команды /run смогут менять файлы на ПК и обращаться к сети без новых вопросов. Только для доверенных проектов.')
   :msg('PROJECT: allow overwriting HTML, CSS and JS in this folder, syntax and isolated browser checks.','PROJECT: разрешить перезапись HTML, CSS и JS в этой папке, проверку синтаксиса и изолированный браузер.')
  info(warning+'\n'+process.cwd())
  const token=value.toUpperCase()
  if(await ask(msg('Session only. Type ','До выхода. Введите ')+token+': ')===token)mode=value
  describe()
 }
 const autoWrite=paths=>mode==='full'||mode==='project'&&paths.length>0&&paths.every(n=>/\.(html?|css|[cm]?js)$/i.test(n))
 function task(){
  let approved,shots
  async function permit(kind,text,paths=[]){
   if(mode==='ask')return yes(text)
   if(kind==='cloud'){
    if(approved===undefined)approved=await yes(text)
    return approved
   }
   if(kind==='shots'){
    if(shots===undefined)shots=await yes(text+msg(' Includes rechecks for this task.',' Включая повторные проверки этой задачи.'))
    return shots
   }
   if(['browser','syntax','localPrepare'].includes(kind))return true
   if(['retry','repair'].includes(kind)&&approved)return true
   if(kind==='write'&&autoWrite(paths))return true
   if(mode==='full'&&['write','run','launch','preview','nativeTest'].includes(kind))return true
   return yes(text)
  }
  return {permit}
 }
 return {get mode(){return mode},select,task,autoWrite}
}
