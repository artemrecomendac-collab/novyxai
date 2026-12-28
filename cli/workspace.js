import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'
import {allowed} from './agent.js'
import {file,read,commit,clean,providers} from './core.ts'
const home=fs.realpathSync(path.dirname(fileURLToPath(import.meta.url)))
function guarded(n){
 if(!allowed(n))throw Error('Недопустимый путь.')
 const full=file(n)
 if(path.dirname(full).toLowerCase()===home.toLowerCase())throw Error('Запусти Novyx из папки проекта или выбери подпапку, например demo/index.html.')
 return full
}
export function scan(){
 const result=[]
 let left=1500
 function walk(dir,prefix,depth){
  if(depth>6||left<=0||result.length>=150)return
  let files
  try{files=fs.readdirSync(dir,{withFileTypes:true})}catch{return}
  for(const item of files){
   if(--left<0||result.length>=150)break
   const n=prefix+item.name
   if(item.isSymbolicLink()||item.name.startsWith('.'))continue
   if(item.isDirectory()&&allowed(n+'/a.js'))walk(path.join(dir,item.name),n+'/',depth+1)
   if(item.isFile()&&allowed(n)){
    try{if(fs.statSync(guarded(n)).size<=48000)result.push(n)}catch{}
   }
  }
 }
 walk('.','',0)
 return result
}
export const projectIO={
 read:n=>read(guarded(n)),
 write(n,before,after){
  const full=guarded(n)
  if(before===null&&after!==null)fs.mkdirSync(path.dirname(full),{recursive:true})
  commit(n,before,after)
 }
}
export function emptySuite(output){
 const plain=output.replace(/\x1b\[[0-9;]*m/g,'')
 return /^\s*(?:(?:ℹ|#|i)?\s*(?:tests|pass)\s+0|Ran 0 tests? in .+|No tests found(?:,.*)?|Tests:\s+0 total|0 passing(?:\s+\(.+\))?)\s*$/im.test(plain)
}

export async function checkProject(kind,files,yes,log,lang='en'){
 let calls=[]

 if(kind==='npm'&&!fs.statSync('package.json',{throwIfNoEntry:false})?.isFile()){
  const reason=lang==='ru'?'Нет package.json. Тесты npm не запускались.':'Missing package.json. npm tests did not run.'
  log(reason)
  return {ok:false,incomplete:true,log:reason}
 }
 if(kind==='npm')calls=[process.platform==='win32'?[process.env.ComSpec||'cmd.exe','/d','/c','npm.cmd test']:['npm','test']]
 else if(kind==='python')calls=[['python','-m','unittest','discover']]
 else if(kind==='node')calls=[[process.execPath,'--test']]
 else calls=files.filter(n=>/\.[cm]?js$/i.test(n)).map(n=>[process.execPath,'--check',path.resolve(n)])
 if(!calls.length){log('Автопроверка не выбрана. Можно выполнить /run вручную.');return}
 log(calls.map(c=>c.join(' ')).join('\n'))
 if(!await yes('Запустить проверку? Команды могут выполнять код проекта с правами пользователя.'))return
 const env={...process.env}
 for(const [,key] of Object.values(providers))if(key)delete env[key]
 for(const [bin,...args] of calls){
  const result=await new Promise((resolve,reject)=>{
   const child=spawn(bin,args,{env,stdio:['ignore','pipe','pipe'],windowsHide:true,timeout:45000})
   let tail='',first=''
   for(const channel of [child.stdout,child.stderr])channel.on('data',b=>{
    const chunk=b.toString()
    if(first)first=(first+chunk).slice(0,1450)
    else{
     const line=(tail.slice(-160)+chunk).match(/(?:AssertionError|ERR_ASSERTION|SyntaxError|not ok |Traceback \(|FAIL: |✖ )[^]*/i)
     if(line)first=line[0].slice(0,1450)
    }
    tail=(tail+chunk).slice(-2500)
   })
   child.on('error',reject)
   child.once('close',(code,signal)=>resolve({ok:code===0,log:clean(code!==0&&first&&!tail.includes(first)?first+"\n...\n"+tail.slice(-1000):tail).replace(/(bearer\s+|sk-|api[_-]?key\s*[:=]\s*)\S+/ig,'[скрыто]')||'Код выхода '+(code??signal)}))
  })
  if(!result.ok)return result
  log(result.log)
  if(['node','python','npm'].includes(kind)&&emptySuite(result.log)){
   const reason=lang==='ru'?'Нет пройденных тестов. Проверка неполная.':'No passing tests. Verification incomplete.'
   log(reason)
   return {ok:false,incomplete:true,log:reason}
  }
 }
 return {ok:true}
}
