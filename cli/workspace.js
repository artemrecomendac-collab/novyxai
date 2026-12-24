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
export async function checkProject(kind,files,yes,log){
 let calls=[]
 if(kind==='npm'&&fs.existsSync('package.json'))calls=[process.platform==='win32'?[process.env.ComSpec||'cmd.exe','/d','/c','npm.cmd test']:['npm','test']]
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
   let tail=''
   for(const channel of [child.stdout,child.stderr])channel.on('data',b=>{tail=(tail+b.toString()).slice(-2500)})
   child.on('error',reject)
   child.once('close',(code,signal)=>resolve({ok:code===0,log:clean(tail).replace(/(bearer\s+|sk-|api[_-]?key\s*[:=]\s*)\S+/ig,'[скрыто]')||'Код выхода '+(code??signal)}))
  })
  if(!result.ok)return result
  log(result.log)
 }
 return {ok:true}
}
