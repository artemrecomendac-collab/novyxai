import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {clean,providers} from './core.ts'
import {launchFile} from './launch.js'

export function interpreter(tool){
 if(tool==='node')return process.execPath
 const root=fs.realpathSync('.').toLowerCase()
 for(const part of (process.env.PATH||'').split(path.delimiter)){
  const dir=part.replace(/^"|"$/g,'')
  if(!path.isAbsolute(dir))continue
  for(const filename of process.platform==='win32'?['python.exe']:['python3','python']){
   const f=path.join(dir,filename)
   try{
    if(fs.statSync(f).isFile()&&fs.realpathSync(dir).toLowerCase()!==root)return f
   }catch{}
  }
 }
 throw Error('Python не найден в PATH. Проверь python --version.')
}
function execute(bin,args,source){
 const checking=source!==undefined
 const env={...process.env}
 for(const [,key] of Object.values(providers))if(key)delete env[key]
 for(const key of ['NODE_OPTIONS','NODE_PATH','PYTHONPATH','PYTHONHOME'])delete env[key]
 return new Promise((resolve,reject)=>{
  const child=spawn(bin,args,{env,shell:false,windowsHide:true,
   stdio:checking?['pipe','ignore','pipe']:['inherit','inherit','pipe'],
   timeout:checking?15000:0})
  let tail=''
  if(checking){
   child.stdin.on('error',()=>{})
   child.stdin.end(source,'utf8')
  }
  child.stderr.setEncoding('utf8')
  child.stderr.on('data',s=>{
   tail=(tail+s).slice(-3000)
   if(!checking)process.stderr.write(clean(s))
  })
  child.once('error',reject)
  child.once('close',(code,signal)=>{
   const log=clean(tail).replace(/(bearer\s+|sk-|api[_-]?key\s*[:=]\s*)\S+/ig,'[скрыто]')
   if(signal==='SIGINT'||code===3221225786||code===-1073741510)return resolve(null)
   resolve({ok:code===0,log:log||'Код выхода '+(code??signal)})
  })
 })
}
export async function launchInteractive(name,expected,read,rl,ui,ask,log,auto=false){
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Для запуска программы открой интерактивный терминал.')
 let bin
 return launchFile(name,{
  read,log,auto,cwd:process.cwd(),
  pick:(options,current)=>ui.pick(ask,options,current),
  check:async(spec,source)=>{
   bin=interpreter(spec.tool)
   const args=spec.tool==='python'?['-I','-S','-B','-c','import sys; compile(sys.stdin.buffer.read(), sys.argv[1], "exec")',name]:
    ['--check',...(/\.mjs$/i.test(name)?['--input-type=module']:[])]
   return (await execute(bin,args,source))||{ok:false,log:'Проверка прервана.'}
  },
  start:async spec=>{
   const input=process.stdin,raw=input.isRaw
   rl.pause()
   try{
    if(raw)input.setRawMode(false)
    return await execute(bin,spec.args)
   }finally{
    if(raw)input.setRawMode(true)
    rl.resume()
    process.stdout.write('\r\n')
   }
  }
 },expected)
}
