import {spawn} from 'node:child_process'
import path from 'node:path'
import {clean} from './core.ts'
const version='2025-06-18'
const help='/mcp start ["absolute executable path","arg"] · /mcp list · /mcp call NAME {"key":"value"} · /mcp stop'
export function createMcp({yes,info,lang}){
 let session
 const msg=(en,ru)=>lang()==='ru'?ru:en
 function close(reason=Error('MCP disconnected')){
  if(!session)return
  const {child,waiting}=session
  session=null
  for(const fn of waiting.values())fn(reason)
  child.stdin.destroy()
  child.kill()
  const timer=setTimeout(()=>{if(child.exitCode===null)child.kill('SIGKILL')},1200)
  timer.unref()
 }
 function start(args){
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(PATH|SYSTEMROOT|TEMP|TMP|TMPDIR|LANG|WINDIR)$/i.test(k)))
  const child=spawn(args[0],args.slice(1),{env,windowsHide:true,shell:false,stdio:['pipe','pipe','ignore']})
  const s=session={child,waiting:new Map(),seq:0,tools:new Set()}
  const fail=e=>{if(session===s)close(e)}
  child.on('error',fail);child.stdin.on('error',fail)
  child.once('exit',()=>fail(Error('MCP exited')))
  let buf=''
  child.stdout.setEncoding('utf8')
  child.stdout.on('data',chunk=>{
   if(session!==s)return
   buf+=chunk
   if(buf.length>1048576)return fail(Error('MCP message too large'))
   let i
   while((i=buf.indexOf('\n'))!==-1){
    const line=buf.slice(0,i).trim()
    buf=buf.slice(i+1)
    if(!line)continue
    try{
     const obj=JSON.parse(line)
     if(obj.jsonrpc!=='2.0')throw Error()
     if(obj.method&&obj.id!=null){
      send({id:obj.id,...(obj.method==='ping'?{result:{}}:{error:{code:-32601,message:'Unsupported method'}})})
     }else if(!obj.method)s.waiting.get(obj.id)?.(obj.error?Error(clean(String(obj.error.message))):null,obj.result)
    }catch{return fail(Error('Invalid MCP response'))}
   }
  })
 }
 function send(obj){session.child.stdin.write(JSON.stringify({jsonrpc:'2.0',...obj})+'\n')}
 function request(method,params,signal){
  signal.throwIfAborted()
  if(!session)throw Error(help)
  const s=session,id=++s.seq
  return new Promise((resolve,reject)=>{
   const abort=()=>close(Error('MCP cancelled'))
   const timeout=setTimeout(()=>close(Error('MCP timeout')),15000)
   signal.addEventListener('abort',abort,{once:true})
   s.waiting.set(id,(err,value)=>{
    clearTimeout(timeout);signal.removeEventListener('abort',abort);s.waiting.delete(id)
    if(err)reject(err);else resolve(value)
   })
   send({id,method,params})
  })
 }
 async function list(signal){
  let cursor
  session.tools.clear()
  for(let page=0;page<10;page++){
   const result=await request('tools/list',{cursor},signal)
   for(const tool of result.tools){
    if(!/^[\w.-]{1,128}$/.test(tool.name))continue
    session.tools.add(tool.name)
    info(clean(tool.name+' · '+JSON.stringify(tool.inputSchema)).slice(0,600))
   }
   cursor=result.nextCursor
   if(!cursor)return
  }
  throw Error('MCP pagination limit')
 }
 async function command(arg,signal){
  if(arg==='stop'){close();info('MCP · OFF');return}
  if(arg.startsWith('start ')){
   const args=JSON.parse(arg.slice(6))
   if(!Array.isArray(args)||!args.length||args.some(x=>typeof x!=='string'||clean(x)!==x||/[\r\n]/.test(x))||!path.isAbsolute(args[0]))throw Error(help)
   if(!await yes(msg('Run local server with your user permissions? ','Запустить сервер с правами пользователя? ')+JSON.stringify(args)))return
   close();start(args)
   try{
    const init=await request('initialize',{protocolVersion:version,capabilities:{},clientInfo:{name:'novyxai',version:'0.10.0'}},signal)
    if(![version,'2025-03-26','2024-11-05'].includes(init.protocolVersion)||!init.capabilities?.tools)throw Error('MCP protocol or tools unsupported')
    send({method:'notifications/initialized'})
    await list(signal)
   }catch(e){close();throw e}
   return
  }
  if(arg==='list')return list(signal)
  const match=arg.match(/^call\s+([\w.-]+)(?:\s+(.+))?$/)
  if(!match){info(help);return}
  const name=match[1],args=JSON.parse(match[2]||'{}')
  if(!session?.tools.has(name)||!args||Array.isArray(args)||typeof args!=='object')throw Error(help)
  if(!await yes(msg('Call MCP tool? ','Вызвать инструмент MCP? ')+name+' '+JSON.stringify(args)))return
  const result=await request('tools/call',{name,arguments:args},signal)
  info((result.isError?'MCP error · ':'MCP · ')+clean(JSON.stringify(result.structuredContent??result.content)).slice(0,6000))
 }
 return {command,close}
}
