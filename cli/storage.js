import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {allowed,historyStore,projectNote} from './agent.js'

const limit=10
const hash=value=>createHash('sha256').update(value).digest('hex')

function readPrivate(file,maxBytes){
 const stat=fs.lstatSync(file,{throwIfNoEntry:false})
 if(!stat)return null
 if(!stat.isFile()||stat.nlink!==1||stat.size>maxBytes)throw Error('Invalid Novyx storage file.')
 return new TextDecoder('utf8',{fatal:true}).decode(fs.readFileSync(file))
}

function replace(file,text){
 const tmp=path.join(path.dirname(file),randomUUID()+'.tmp')
 const fd=fs.openSync(tmp,'wx',0o600)
 try{
  try{fs.writeFileSync(fd,text);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  fs.renameSync(tmp,file)
 }finally{fs.rmSync(tmp,{force:true})}
}

function batch(rows){
 const names=new Set()
 const valid=s=>s===null||typeof s==='string'&&Buffer.byteLength(s)<=48000&&!s.includes('\0')&&s.isWellFormed()
 if(!Array.isArray(rows)||!rows.length||rows.length>20)throw Error('Invalid Novyx checkpoint size.')
 return rows.map(({name,before,after})=>{
  if(!allowed(name)||names.has(name.toLowerCase())||!valid(before)||!valid(after)||before===after)
   throw Error('Invalid Novyx checkpoint data.')
  names.add(name.toLowerCase())
  return {name,before,after}
 })
}

export function projectStorage(dir,cwd=process.cwd()){
 const key=hash(cwd)
 const mapFile=path.join(dir,key+'.map.json')
 function architecture(){
  const raw=readPrivate(mapFile,24000)
  if(!raw)return {}
  const obj=JSON.parse(raw)
  if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).length>40||
    Object.entries(obj).some(([name,refs])=>!allowed(name)||!Array.isArray(refs)||!refs.every(allowed)))throw Error('Invalid project map')
  return obj
 }
 const note=path.join(dir,key+'.note')
 const file=path.join(dir,key+'.checkpoints.json')
 const lock=file+'.lock'
 const noteText=s=>{
  if(typeof s!=='string'||!s.trim()||/[\x7f-\x9f\u2028-\u202e\u2066-\u2069]/.test(s))throw Error('Invalid project note.')
  return projectNote(s).trim()
 }
 const notes=()=>{
  const value=readPrivate(note,24000)
  if(!value)return []
  const lines=value.split(/\r?\n/)
  if(lines.length>limit)throw Error('Too many project notes.')
  return lines.map(noteText)
 }
 // Serialize updates across CLI sessions. Never overwrite a newer snapshot.
 function locked(fn){
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  let fd
  try{fd=fs.openSync(lock,'wx',0o600)}
  catch(e){
   if(e.code!=='EEXIST')throw e
   throw Error('Project storage locked. Close other Novyx sessions and check '+lock)
  }
  try{return fn()}finally{fs.closeSync(fd);fs.unlinkSync(lock)}
 }
 function history(io){
  let stack=[],revision=null,broken=false
  const load=()=>readPrivate(file,32*1024*1024)
  try{
   const raw=load()
   if(raw!==null){
    const data=JSON.parse(raw)
    if(data.version!==1||data.project!==key||!Array.isArray(data.batches)||data.batches.length>limit)throw Error()
    stack=data.batches.map(rows=>({rows:batch(rows),target:io,saved:true}))
    revision=hash(raw)
   }
  }catch{broken=true}
  function save(next){
   const batches=next.filter(g=>g.saved).map(g=>batch(g.rows))
   const raw=JSON.stringify({version:1,project:key,batches})
   if(Buffer.byteLength(raw)>32*1024*1024)throw Error('Novyx checkpoint storage limit reached.')
   replace(file,raw)
   revision=hash(raw)
  }
  function update(fn){
   if(broken)throw Error('Invalid checkpoint file. Inspect '+file+' before restarting Novyx.')
   locked(()=>{
    const raw=load()
    if((raw===null?null:hash(raw))!==revision)throw Error('Checkpoints changed in another session. Restart Novyx.')
    fn()
   })
  }
  function change(rows,target,next){
   const tx=historyStore(target)
   if(!revision)tx.apply(rows)
   else update(()=>{
    tx.apply(rows)
    try{save(next)}catch(e){tx.undo();throw e}
   })
   stack=next
  }
  return {
   get enabled(){return revision!==null},
   enable(){if(!revision)update(()=>save(stack))},
   disable(){
    if(revision)update(()=>{
     fs.unlinkSync(file)
     revision=null
     for(const group of stack)group.saved=false
    })
   },
   get latest(){return stack.at(-1)?.rows},
   apply(rows,target=io){
    const group={rows:revision?batch(rows):rows,target,saved:!!revision}
    change(group.rows,target,[...stack,group].slice(-limit))
   },
   undo(){
    const group=stack.at(-1)
    if(group)change(group.rows.map(({name,before,after})=>({name,before:after,after:before})),group.target,stack.slice(0,-1))
   },
   list(){
    const warning=broken?'Invalid checkpoint file. Disk history unavailable.\n':''
    return warning+(stack.map(({rows,saved},i)=>(i+1)+'. '+(saved?'[disk] ':'')+rows.map(r=>r.name).join(', ')).join('\n')||'Нет точек восстановления.')
   }
  }
 }
 return {
  architecture,
  rememberMap:entries=>locked(()=>{
   const graph=new Map(Object.entries(architecture()))
   for(const [name,refs] of entries){
    if(!allowed(name)||!refs.every(allowed))throw Error('Invalid project map')
    graph.delete(name);graph.set(name,refs.slice(0,10))
   }
   while(graph.size>40||Buffer.byteLength(JSON.stringify(Object.fromEntries(graph)))>22000)graph.delete(graph.keys().next().value)
   replace(mapFile,JSON.stringify(Object.fromEntries(graph)))
  }),
  clearMap:()=>locked(()=>fs.rmSync(mapFile,{force:true})),
  getNote:()=>notes().join('\n'),
  setNote:text=>locked(()=>replace(note,noteText(text))),
  addNote:text=>locked(()=>{
   const lines=notes()
   if(lines.length>=limit)throw Error('Maximum 10 notes. Replace or clear notes first.')
   replace(note,[...lines,noteText(text)].join('\n'))
  }),
  clearNotes:()=>locked(()=>fs.rmSync(note,{force:true})),
  history
 }
}
