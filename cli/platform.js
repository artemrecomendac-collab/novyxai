import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {dataDir} from './config.js'
import {interpreter} from './launch-runtime.js'
import {file,read,providers} from './core.ts'
import {createHash} from 'node:crypto'
const settings=path.join(dataDir,'preferences.json')
const draft=path.join(dataDir,createHash('sha256').update(process.cwd()).digest('hex')+'.task')
function load(f){
 try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return null}
}
function save(f,data){
 fs.mkdirSync(dataDir,{recursive:true,mode:0o700})
 const tmp=f+'.'+randomUUID()
 try{
  fs.writeFileSync(tmp,JSON.stringify(data),{mode:0o600,flag:'wx'})
  fs.renameSync(tmp,f)
 }finally{fs.rmSync(tmp,{force:true})}
}
export const preferences=()=>load(settings)||{}
export const persist=p=>save(settings,p)
export const readDraft=()=>load(draft)
export const saveDraft=d=>d?save(draft,d):fs.rmSync(draft,{force:true})
const mime={html:'text/html',htm:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',ico:'image/x-icon',woff2:'font/woff2'}
let server
export function stopServer(){
 if(server){server.close();server.closeAllConnections();server=null}
}
export async function preview(name,yes,log){
 if(!/\.html?$/i.test(name)||!fs.statSync(file(name)).isFile())throw Error('Нужен HTML: /preview index.html')
 if(!await yes('Открыть '+name+' в браузере? Локальные скрипты страницы будут выполняться.'))return
 stopServer()
 const prefix=path.posix.dirname(name)
 const base=prefix==='.'?'':prefix+'/'
 const page=path.posix.basename(name)
 const srv=http.createServer((req,res)=>{
  const deny=()=>{res.writeHead(404);res.end()}
  try{
   if(req.headers.host!=='127.0.0.1:'+srv.address().port||!['GET','HEAD'].includes(req.method))return deny()
   const rel=decodeURIComponent(req.url.split('?')[0].slice(1))||page
   if(!rel||rel.includes('\\')||rel.split('/').some(s=>!s||s.startsWith('.')||/^(node_modules|venv|__pycache__)$/i.test(s))||/package(-lock)?\.json|credentials|secret|token|password|config\.json/i.test(rel))return deny()
   const ext=rel.split('.').pop().toLowerCase()
   if(!Object.hasOwn(mime,ext))return deny()
   const f=file(base+rel),s=fs.lstatSync(f)
   if(!s.isFile()||s.nlink!==1||s.size>8e6)return deny()
   res.writeHead(200,{'Content-Type':mime[ext]+(ext==='html'?'; charset=utf-8':''),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"})
   if(req.method==='HEAD')return res.end()
   fs.createReadStream(f).on('error',()=>res.destroy()).pipe(res)
  }catch{deny()}
 })
 await new Promise((resolve,reject)=>{srv.once('error',reject);srv.listen(0,'127.0.0.1',resolve)})
 server=srv
 const url='http://127.0.0.1:'+srv.address().port+'/'+encodeURIComponent(page)
 openUrl(url,log)
}
export function openUrl(url,log){
 log(url+'  ·  /stop')
 const win=process.platform==='win32'
 const exe=win?path.join(process.env.SystemRoot,'System32','rundll32.exe'):process.platform==='darwin'?'open':'xdg-open'
 const child=spawn(exe,win?['url.dll,FileProtocolHandler',url]:[url],{stdio:'ignore',shell:false,windowsHide:true,env:safeEnv()})
 child.once('error',()=>log('URL: '+url));child.unref()
}
function safeEnv(){
 const env={...process.env}
 for(const [,key] of Object.values(providers))if(key)delete env[key]
 for(const k of ['NODE_OPTIONS','PYTHONPATH','PYTHONHOME','NODE_PATH','NPM_TOKEN','NODE_AUTH_TOKEN'])delete env[k]
 return env
}
function run(bin,args,cwd,rl){
 return new Promise((resolve,reject)=>{
  const child=spawn(bin,args,{cwd,env:safeEnv(),stdio:['ignore','inherit','inherit'],shell:false,windowsHide:true})
  child.once('error',reject)
  child.once('close',code=>code===0?resolve():reject(Error('Exit '+code)))
 })
}
export async function install(paths,yes,log,rl){
 for(const n of paths){
  if(!/(^|\/)(package\.json|requirements\.txt)$/i.test(n))continue
  const raw=read(file(n));if(!raw)continue
  const cwd=path.dirname(file(n))
  if(fs.existsSync(path.join(cwd,'node_modules'))&&fs.lstatSync(path.join(cwd,'node_modules')).isSymbolicLink())throw Error('node_modules: link')
  if(n.endsWith('.json')){
   const pkg=JSON.parse(raw)
   const deps={...pkg.dependencies,...pkg.devDependencies,...pkg.optionalDependencies}
   if(!Object.keys(deps).length)continue
   if(pkg.workspaces||Object.entries(deps).some(([k,v])=>!/^(@[\w.-]+\/)?[\w.-]+$/.test(k)||typeof v!=='string'||!/^([~^]?\d[\w.*-]*|latest)$/.test(v)))throw Error('Проверь зависимости вручную: '+n)
   log(n+'\n'+Object.entries(deps).map(([k,v])=>k+'@'+v).join(', '))
   if(!await yes('npm install --ignore-scripts --no-audit --no-fund · '+cwd+'?'))continue
   if(read(file(n))!==raw)throw Error('Файл изменился.')
   const flags=['install','--ignore-scripts','--no-audit','--no-fund']
   if(process.platform==='win32'){
    const npm=path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js')
    if(!fs.existsSync(npm))throw Error('npm-cli.js not found · npm install --ignore-scripts')
    await run(process.execPath,[npm,...flags],cwd,rl)
   }else await run('npm',flags,cwd,rl)
  }else{
   const deps=raw.split(/\r?\n/).map(v=>v.trim()).filter(v=>v&&!v.startsWith('#'))
   if(!deps.length)continue
   if(deps.some(v=>!/^[\w][\w.-]*(?:[=<>~!]{1,2}[\w.]+)?$/.test(v)))throw Error('Проверь зависимости вручную: '+n)
   log(n+'\n'+deps.join(', '))
   if(!await yes('python -m pip install --only-binary=:all: --no-input '+deps.join(' ')+' · текущий Python?'))continue
   await run(interpreter('python'),['-I','-m','pip','install','--only-binary=:all:','--no-input',...deps],cwd,rl)
  }
 }
}
