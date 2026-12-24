import fs from 'node:fs'
import path from 'node:path'
import {dataDir} from './config.js'
import {spawnSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {cloud,requireProvider} from './api.js'

const folder=path.join(dataDir,'keys')
const session=new Map()
const target=p=>{requireProvider(p);return path.join(folder,p+'.dpapi')}
export const stored=p=>fs.existsSync(target(p))
export const available=p=>session.has(p)||!!process.env[requireProvider(p)[1]]||stored(p)
function protect(s,decode){
 if(process.platform!=='win32')throw Error('Хранилище доступно только в Windows.')
 const root=process.env.SystemRoot
 const exe=path.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe')
 const cmd="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $v=[Console]::In.ReadToEnd(); $scope=[System.Security.Cryptography.DataProtectionScope]::CurrentUser; "+
 (decode?'[Console]::Write([Text.Encoding]::UTF8.GetString([System.Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($v),$null,$scope)))':'[Console]::Write([Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($v),$null,$scope)))')
 const env={...process.env}
 for(const [,name] of Object.values(cloud))delete env[name]
 const r=spawnSync(exe,['-NoProfile','-NoLogo','-NonInteractive','-Command',cmd],{input:s,encoding:'utf8',timeout:12000,windowsHide:true,cwd:root,env})
 if(r.error||r.status!==0||!r.stdout||(!decode&&(!/^[A-Za-z0-9+/]+=*$/.test(r.stdout)||r.stdout===s)))throw Error('Windows DPAPI недоступна. Открытый ключ на диск не записан.')
 return r.stdout
}
export function loadKey(p){
 const [,name]=requireProvider(p)
 if(session.has(p))return session.get(p)
 if(stored(p))return protect(fs.readFileSync(target(p),'utf8'),true)
 return process.env[name]
}
export function remember(p,key,save){
 const file=target(p)
 if(save){
  const encrypted=protect(key,false)
  if(protect(encrypted,true)!==key)throw Error('Проверка шифрования не прошла.')
  fs.mkdirSync(folder,{recursive:true,mode:0o700})
  const tmp=file+'.'+randomUUID()
  try{
   fs.writeFileSync(tmp,encrypted,{flag:'wx',mode:0o600})
   fs.renameSync(tmp,file)
  }finally{fs.rmSync(tmp,{force:true})}
 }
 session.set(p,key)
}
export function disconnect(p){
 fs.rmSync(target(p),{force:true})
 session.delete(p)
 delete process.env[cloud[p][1]]
}
