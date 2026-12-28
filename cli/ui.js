import {statusLine} from './session.js'
// Display layer. Readline remains responsible for Unicode input, paste and editing.
import {recall} from './experience.js'
import {screen} from './screen.js'
export function createUI(rl, stdin, stdout, enabled,tr=s=>s,lang=()=> 'en'){
 const view=screen(stdout,enabled,lang)
 const write=s=>stdout.write(tr(s))
 const history=recall()
 const color=(n,s)=>enabled?'\x1b[38;5;'+n+'m'+s+'\x1b[0m':s
 const blue=s=>color(79,s), light=s=>color(157,s), violet=s=>color(192,s)
 const width=()=>Math.max(16,Math.min(84,(stdout.columns||80)-2))
 const fit=(s,n)=>s.length<=n?s:s.slice(0,n-3)+'...'
 const modes=['Chat','Plan','Code','Debug','Agent']
 let currentModel='',currentProvider='',currentTokens=0
 let mode=0,typing=false,choose=false,choice=0,options=[],timer=null
 const prompt=()=>light('>>> ')+violet(modes[mode])+light('  > ')
 function drawChoice(){
  const value='  '+(choice+1)+'/'+options.length+'  '+options[choice]
  rl.setPrompt(light(fit(value,width()-3))+' > ')
  rl.prompt(true)
 }
 if(enabled)stdin.on('keypress',(_,key)=>{
  if(!key||key.ctrl||key.meta)return
  if(choose&&['up','down'].includes(key.name)){
   choice=(choice+(key.name==='up'?-1:1)+options.length)%options.length
   drawChoice()
  }else if(typing&&['up','down'].includes(key.name)&&typeof rl.write==='function'){
   const next=history.move(key.name==='up'?-1:1,rl.line||'')
   if(next!==rl.line){
    rl.write(null,{ctrl:true,name:'e'})
    rl.write(null,{ctrl:true,name:'u'})
    if(next)rl.write(next)
   }
  }else if(typing&&key.name==='tab'&&!rl.line?.startsWith('/')){
   mode=(mode+(key.shift?-1:1)+modes.length)%modes.length
   view.update(statusLine(currentProvider,currentModel,currentTokens,width()),modes[mode]);rl.setPrompt(prompt());rl.prompt(true)
  }else if(typing&&_==='/'&&rl.line==='/'){
   write('\r\x1b[2K'+blue(fit('/agent   /access   /undo   /help   · Tab',width()))+'\r\n')
   rl.prompt(true)
  }
 })
 function close(){
  if(timer!==null){clearInterval(timer);timer=null;write('\r\x1b[2K')}
 }
 rl.on('close',()=>{close();view.close()})
 return {
  status:view.status,close(){close();view.close()},
  get mode(){return modes[mode]},
  banner(cwd){
   view.open(cwd)
   if(!enabled){write('Novyx / 0.10.0\n'+cwd+'\n');return}
   const logo=[
    '##  #  ###  #   # #   # #   #',
    '# # # #   # #   #  # #   # # ',
    '# # # #   #  # #    #     #  ',
    '#  ##  ###    #     #    # # '
   ]
   if(width()>38)logo.forEach((line,i)=>write(color([194,157,121,79][i],'  '+line.replace(/#/g,'█'))+'\n'))
   write('\n'+violet('  Novyx  /  0.10.0')+'\n'+blue(fit('  '+cwd,width()))+'\n')
   write(light('  /agent')+' задача   '+light('/checkpoints')+' история правок\n')
   write(light('  /connect')+' подключить API   '+light('/disconnect')+' удалить ключ\n')
   write(light('  Tab')+' режим   '+light('/pick')+' модель   '+light('/help')+' команды\n')
  },
  async input(ask,model,provider,tokens){
   currentProvider=provider;currentModel=model;currentTokens=tokens
   if(!enabled)return ask(model+' > ')
   const w=width()
   // Move down within the viewport without clearing scrollback or moving to row 1.
   view.update(statusLine(provider,model,tokens,width()),modes[mode])
   if(!view.active&&stdout.rows>=8)write('\x1b[999B\r\n')
   const title=fit(statusLine(provider,model,tokens,w),w)
   if(!view.active)write(blue(title)+'\r\n')
   typing=true
   let line
   try{line=await ask(prompt())}finally{typing=false}
   write('\r')
   if(line)history.add(line)
   return line
  },
  async pick(ask,names,current){
   if(!names.length)throw Error('В Ollama нет локальных моделей.')
   options=names;choice=Math.max(0,names.indexOf(current))
   if(names.length>16&&enabled)write(blue('Всего: '+names.length+'. Введи часть названия для поиска.\n'))
   else names.forEach((s,i)=>write((s===current?violet:blue)('  '+(i+1)+'. '+s)+'\n'))
   write((enabled?'Стрелки вверх/вниз и Enter или номер':'Введи номер')+' · 0 для отмены\n')
   choose=enabled
   try{
    const value=await ask(enabled?light(fit('  '+(choice+1)+'/'+names.length+'  '+names[choice],width()-3))+' > ':'> ')
    if(value===null||value==='0')return null
    if(value&&!/^\d+$/.test(value)){
     const found=names.filter(s=>s.toLowerCase().includes(value.toLowerCase()))
     if(!found.length||found.length===names.length&&found.length>1)throw Error('Уточни название модели.')
     if(found.length===1)return found[0]
     return await this.pick(ask,found,current)
    }
    const n=value===''&&enabled?choice:Number(value)-1
    if(!Number.isInteger(n)||!names[n])throw Error('Выбери номер из списка.')
    return names[n]
   }finally{
    choose=false
    if(enabled&&!view.active)write('\r\x1b[0J')
   }
  },
  start(){
   if(!enabled)return
   if(typeof process!=='undefined'&&process.platform==='win32'){
    write(violet('  Генерация...')+'\r\n')
    return
   }
   let i=0
   const frame=()=>write('\r'+violet('  '+['|','/','-','\\'][i++%4])+'  Генерация...')
   frame();timer=setInterval(frame,120)
  },
  stop:close,
  stream(raw){
   let buf='',code=false
   function show(s){
    if(!enabled||raw)return stdout.write(s)
    if(/^\s*\x60{3}/.test(s)){
     code=!code
     write(blue(code?'  +-- '+s.trim().slice(3).trim()+' --':'  +----------')+'\n')
    }else if(code)stdout.write(blue('  | ')+light(s))
    else stdout.write(s.replace(/\*\*([^*\n]+)\*\*/g,(_,b)=>violet(b)).replace(/\x60([^\x60\n]+)\x60/g,(_,b)=>light(b)).replace(/^#{1,4} (.*)/,(_,b)=>violet(b)))
   }
   return {
    push(s){
     close()
     if(!enabled||raw)return stdout.write(s)
     buf+=s
     let i
     while((i=buf.indexOf('\n'))>=0){show(buf.slice(0,i+1));buf=buf.slice(i+1)}
     if(buf.length>100&&!/^\s*\x60{3}/.test(buf)){show(buf);buf=''}
    },
    finish(){close();if(buf)show(buf);buf=''}
   }
  }
 }
}
