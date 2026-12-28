export const commands=['/image','/design','/access','/live','/dashboard','/debug','/visual','/reviewer','/browser','/check','/mcp','/repair','/review','/roles','/agent','/ask','/budget','/checkpoints','/compare','/connect','/continue','/cost','/disconnect','/edit','/exit','/help','/history','/install','/lang','/launch','/memory','/model','/models','/new','/parallel','/pick','/rate','/preview','/read','/resume','/route','/run','/save','/saver','/setup','/stop','/undo']
export function validateDraft(resume,writes,originals){
 if(!resume)return []
 if(!Array.isArray(resume.drafts)||resume.drafts.length>writes.length||JSON.stringify([...originals])!==JSON.stringify(resume.originals))
  throw Error('Файлы проекта изменились. Создай новый план.')
 for(const [i,pair] of resume.drafts.entries()){
  if(!Array.isArray(pair)||pair[0]!==writes[i]||typeof pair[1]!=='string'||pair[1].length>48000)
   throw Error('Повреждён черновик. Создай новый план.')
 }
 return resume.drafts
}
export const complete=line=>[line.startsWith('/')?commands.filter(c=>c.startsWith(line)):[],line]
export function recall(){
 const list=[]
 let pos=0,draft=''
 return {
  add(line){
   if(line&&line.length<4000&&!/^(?:\/(?:connect|disconnect|run|memory|mcp)\b)|(?:sk-|AIza|gsk_|api[_ -]?key|password|secret|bearer\s)/i.test(line)&&list.at(-1)!==line)list.push(line)
   if(list.length>60)list.shift()
   pos=list.length
  },
  move(step,current){
   if(pos===list.length)draft=current
   pos=Math.max(0,Math.min(list.length,pos+step))
   return list[pos]??draft
  }
 }
}
export const EnglishHelp=`Novyx 0.10.0 · novyxai
Install · npm install -g novyxai
Run · novyxai or npx novyxai
Plain text · novyxai --plain
novyxai --check-browser   test browser locally without API calls
Tab — Chat / Plan / Code / Debug / Agent
Chat answers questions. Plan outlines steps. Code shows examples. Debug explains errors.
Agent edits up to 20 files per task and asks before writing.
/roles                      show team and repair settings
/review on | off            ask Reviewer for an extra review before writing
/reviewer MODEL_ID | off    choose a reviewer on this provider or reset to task model
/access ask | project | full   session permissions (default ask)
/dashboard                  show the latest agent timeline
/live on | off              preview draft HTML and CSS without scripts
/debug on | off             add Tester diagnosis and recheck within /repair
/memory map | prefer TEXT   show file links or save a project preference
/visual on | off            offer screenshot review for Agent sites (default off)
/repair 0–5                 maximum repair rounds (default 2)
/browser on | off           offer automatic site checks
/check index.html           rerun the last matching scenarios or check layout only
/mcp                        local tool server commands
/rate auto                  refresh OpenRouter prices and clear manual override
/image file.png | question   ask about an image without editing files
/design file.png | task      give Agent a visual reference
/agent task                 plan edits and run checks
/setup                      open the start menu
/lang en | ru               select English or Russian
/continue                   resume an unfinished Agent task
/preview index.html         preview a static site in the browser
/stop                       stop the preview server
/install                    review a dependency installation
/saver on | off             control context saving and view stats
Use ↑ ↓ for history. Type / and press Tab to complete a command.
/launch calculator.py       check and run a Python or Node.js file
Try “Create and run a Python calculator” in Chat.
/budget N [USD]             request cap per task and optional estimated USD cap (off resets)
/rate IN OUT                current model USD per million input/output tokens
/compare ID | question      two independent replies, same provider, no file changes
/parallel 1-4               Agent workers (default 1)
/checkpoints [on|off]       list edits or toggle local snapshot storage
/memory [add] text          replace or append project notes (clear removes all)
/route ID                   alternate model by complexity and rates (off resets)
/connect                    connect a cloud provider and select a model
/disconnect                 remove a saved API key
/pick                       choose a local model
/models                     list local models and providers
/model ollama qwen3.5:4b    switch provider and model and clear chat
/read file                  read a local file
/ask file | question        send file contents and a question to the model
/edit file | task           preview changes before saving
/undo                       undo the latest available batch
/run command                run a command after approval
/cost                       show session token usage
/history                    show the conversation
/new                        clear the conversation
/save                       save the conversation locally
/resume                     open a saved conversation
/help                       show this command list
/exit                       quit Novyx`
export function diffLines(before,after){
 const a=before===null?[]:before.split('\n'),b=after.split('\n')
 const rows=[]
 function emit(op,i,j,text){rows.push({op,i,j,text})}
 let i=0,j=0
 while(i<a.length||j<b.length){
  if(i<a.length&&j<b.length&&a[i]===b[j]){emit(' ',i+1,j+1,a[i]);i++;j++;continue}
  let x=0,y=0,found=false
  if(i<a.length&&j<b.length){
   outer:for(let d=1;d<=32;d++)for(let l=0;l<=d;l++){
    if(i+l<a.length&&j+d-l<b.length&&a[i+l]===b[j+d-l]){x=l;y=d-l;found=true;break outer}
   }
  }
  if(!found){x=Number(i<a.length);y=Number(j<b.length)}
  while(x--){emit('-',i+1,'',a[i]);i++}
  while(y--){emit('+','',j+1,b[j]);j++}
 }
 const out=[]
 let skip=false
 for(let n=0;n<rows.length;n++){
  const r=rows[n]
  if(r.op===' '&&!rows.slice(Math.max(0,n-2),n+3).some(x=>x.op!==' ')){
   if(!skip)out.push('      ...')
   skip=true;continue
  }
  skip=false
  out.push(String(r.i).padStart(4)+' '+String(r.j).padStart(4)+' '+r.op+' '+r.text.replace(/\r$/,'').replaceAll('\t','    '))
 }
 return ['+'+rows.filter(r=>r.op==='+').length+'  −'+rows.filter(r=>r.op==='-').length,...out].join('\n')
}
const terms=s=>new Set(s.toLowerCase().split(/[^\p{L}\p{N}_]+/u).filter(v=>v.length>=3))
export function focus(s,query,limit){
 if(s.length<=limit)return s
 const words=terms(query)
 const parts=s.match(/.{1,240}\n?|\n/g)||[]
 const ranked=parts.map((v,i)=>({i,v,score:[...terms(v)].filter(x=>words.has(x)).length*10+(/^\s*(?:import |export |class |def |function |from )/.test(v)?3:0)+(i<2?2:0)})).sort((a,b)=>b.score-a.score)
 const keep=new Set()
 let size=0
 for(const {i} of ranked){
  for(const k of [i,i+1,i-1])if(parts[k]&&!keep.has(k)&&size+parts[k].length+6<=limit){keep.add(k);size+=parts[k].length+6}
  if(size>=limit-10)break
 }
 return parts.map((v,i)=>keep.has(i)?v:keep.has(i-1)||i===0?'\n...\n':'').join('').slice(0,limit)
}
export function contextSaver(initial=true){
 let enabled=initial,removed=0
 function account(a,b){removed+=Math.max(0,JSON.stringify(a).length-JSON.stringify(b).length);return b}
 return {
  get enabled(){return enabled},
  set enabled(v){enabled=!!v},
  get removed(){return removed},
  chat(chat,question){
   const all=chat.slice(-8)
   if(!enabled)return all
   const result=[]
   let left=5500
   for(let i=all.length-2;i>=0&&left>=500;i-=2){
    const pair=all.slice(i,i+2).map(m=>({...m,content:focus(m.content,question,Math.min(i===all.length-2?2200:800,Math.floor(left/2)))}))
    left-=pair.reduce((s,m)=>s+m.content.length,0)
    result.unshift(...pair)
   }
   return account(all,result)
  },
  team(context,related){
   if(!enabled)return context
   const shown=new Map(related)
   const compact=items=>items.map(item=>{
    if(!item.excerpt||!shown.get(item.name)?.includes(item.excerpt))return item
    const {excerpt,...reference}=item
    return reference
   })
   return account(context,{...context,peers:compact(context.peers),memory:compact(context.memory)})
  },
  related(pairs,query){
   const unique=new Map(pairs)
   const base=pairs.map(([n,s])=>[n,s.slice(0,1400)])
   if(!enabled)return base
   const list=[...unique]
   const cap=Math.min(1100,Math.floor(3600/Math.max(1,list.length)))
   return account(base,list.map(([n,s])=>[n,focus(s,query,cap)]))
  },
  logs(log){
   if(!enabled)return log
   return account(log,[...new Set(log.split('\n'))].join('\n').slice(-1500))
  }
 }
}
