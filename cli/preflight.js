import {spawnSync} from 'node:child_process'
import {Script} from 'node:vm'

// Parse only. Never import the generated module or run project configuration.
function parseJS(source,type){
 if(type==='script'){
  try{new Script(source);return ''}catch(e){return 'SyntaxError: '+e.message.slice(0,140)}
 }
 const result=spawnSync(process.execPath,['--input-type='+type,'--check'],{
  input:source,encoding:'utf8',timeout:4000,windowsHide:true,maxBuffer:256*1024,
  env:{SystemRoot:process.env.SystemRoot||'',PATH:process.env.PATH||''}
 })
 if(result.status===0)return ''
 const reason=result.stderr?.match(/^SyntaxError: .+$/m)?.[0]
 if(!reason)throw Error('JavaScript parser unavailable')
 return 'line '+(result.stderr.match(/\[stdin\]:(\d+)/)?.[1]||'?')+' '+reason.slice(0,140)
}
export function syntaxIssue(name,source){
 const text=source.replace(/^\uFEFF/,'')
 if(/\.json$/i.test(name)){
  try{JSON.parse(text)}catch(e){return 'Invalid JSON '+(e.message.match(/(?:position|line) \d+/)?.[0]||'')}
 }
 if(/\.[cm]?js$/i.test(name)){
  const module=/\.mjs$/i.test(name)||(/\.js$/i.test(name)&&/^\s*(?:import\s|export\b)/m.test(text))
  const first=parseJS(text,module?'module':'commonjs')
  if(first&&/\.js$/i.test(name)&&!parseJS(text,module?'commonjs':'module'))return ''
  return first
 }
 if(/\.html?$/i.test(name))return htmlIssue(text)
 return ''
}

// Scan whole tags so data-src, quoted '>' and comments inside JS retain their meaning.
function htmlIssue(text,visit){
 const tags=/<!--|<([a-z][\w:-]*)(?=[\s/>])/gi
 const modules=[]
 let match,count=0
 while((match=tags.exec(text))){
  if(!match[1]){
   const end=text.indexOf('-->',tags.lastIndex)
   if(end<0)break
   tags.lastIndex=end+3
   continue
  }
  const tag=match[1].toLowerCase()
  const start=tags.lastIndex
  let end=start,quote=''
  for(;end<text.length;end++){
   const c=text[end]
   if(quote){if(c===quote)quote=''}
   else if(c==='"'||c==="'")quote=c
   else if(c==='>')break
  }
  if(end===text.length)return tag==='script'?'Unclosed <script> tag':''
  tags.lastIndex=end+1
  if(!['textarea','title','style','script','xmp','iframe'].includes(tag))continue
  const close=new RegExp('</'+tag+'\\s*>','ig')
  close.lastIndex=end+1
  const stop=close.exec(text)
  if(!stop)return tag==='script'?'Missing </script>':''
  tags.lastIndex=close.lastIndex
  if(tag!=='script')continue
  const attrs=new Map()
  for(const a of text.slice(start,end).matchAll(/([^\s="'<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)){
   const key=a[1].toLowerCase()
   if(!attrs.has(key))attrs.set(key,a[2]??a[3]??a[4]??'')
  }
  const type=(attrs.get('type')||'').split(';')[0].trim().toLowerCase()
  if(type&&!['module','text/javascript','application/javascript','text/ecmascript','application/ecmascript'].includes(type))continue
  if(visit){
   if(attrs.has('src'))visit(attrs.get('src').trim(),type==='module'?'module':'script')
   continue
  }
  if(attrs.has('src'))continue
  count++
  const source=text.slice(end+1,stop.index)
  if(type==='module'){modules.push([count,source]);continue}
  const issue=parseJS(source,'script')
  if(issue)return 'script '+count+' '+issue
 }
 if(modules.length===1){
  const [index,source]=modules[0]
  const issue=parseJS(source,'module')
  return issue?'script '+index+' '+issue:''
 }
 if(modules.length>1){
  // Compile independent modules in one process. Never link or evaluate them.
  const parser=`
   const {SourceTextModule}=require('node:vm')
   if(!SourceTextModule)process.exit(2)
   for(const [index,source] of JSON.parse(require('node:fs').readFileSync(0,'utf8'))){
    try{new SourceTextModule(source)}
    catch(e){
     if(!(e instanceof SyntaxError))throw e
     process.stdout.write('script '+index+' SyntaxError: '+e.message.slice(0,140))
     break
    }
   }`
  const result=spawnSync(process.execPath,['--experimental-vm-modules','--input-type=commonjs','-e',parser],{
   input:JSON.stringify(modules),encoding:'utf8',timeout:4000,windowsHide:true,
   env:{SystemRoot:process.env.SystemRoot||'',PATH:process.env.PATH||''}
  })
  if(result.status!==0)throw Error('JavaScript module parser unavailable')
  return result.stdout
 }
 return ''
}

export function scriptLinks(html,visit){
 htmlIssue(html,visit)
}
export function browserScriptIssue(source,mode){
 return parseJS(source,mode)
}

function inferLanguage(code){
 code=code.replace(/^(?:(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)+/,'')
 if(/^export\s+(?:default\b|\{)|^import\s*['"]/.test(code))return 'js'
 if(/^(?:<!doctype\s+html|<(?:html|script|body|main|div)\b)/i.test(code))return 'html'
 if(/^(?:\{\s*"[^"]+"\s*:|\[\s*\{?\s*")/.test(code))return 'json'
 if(/^(?:(?:export\s+(?:default\s+)?)?(?:const|let|var|(?:async\s+)?function|class)\s+[\w$]|import\s+.*\bfrom\s+['"]|(?:console|document|window|module|exports)\.)/.test(code))return 'js'
 return ''
}

export function answerIssues(text){
 const errors=[]
 let block=null,count=0
 let plain=[]
 function flush(){
  const text=plain.join('\n').trim()
  plain=[]
  if(!text)return
  const whole=inferLanguage(text)
  // Preserve strings and comments containing blank lines or natural language.
  if(whole==='html'){count++;check(whole,text);return}
  if(whole==='js'&&!parseJS(text,'script')){count++;return}
  // An unmarked example may be followed by a paragraph of explanation.
  // Keep code paragraphs together, including blank lines inside a function.
  const lines=text.split('\n')
  let start=-1
  for(let i=0;i<lines.length;i++){
   const line=lines[i].trim()
   if(start<0){
    if(inferLanguage(line)||(!i&&whole))start=i
    continue
   }
   if(!line||inferLanguage(line)||!/^\p{L}+[ \t]+\p{L}+/u.test(line))continue
   if(/^(?:return|throw|new|async|await|import|export|yield|else|case|typeof|void|delete|for|break|continue|static|get|set)\b/.test(line))continue
   const prior=lines[i-1].trim()
   if(!prior||/[;}>\]]$/.test(prior)){
    count++
    check('',lines.slice(start,i).join('\n'))
    start=-1
   }
  }
  if(start>=0){count++;check('',lines.slice(start).join('\n'))}
 }
 function check(lang,body){
  const code=body.trim()
  const ext=lang||inferLanguage(code)
  if(!['js','javascript','mjs','cjs','json','html','htm'].includes(ext))return
  // Most short snippets parse in-process. Fall back to Node for module syntax.
  if((ext==='js'||ext==='javascript')&&!parseJS(code,'script'))return
  const issue=syntaxIssue('block.'+ext.replace('javascript','js'),code)
  if(issue)errors.push('#'+count+' '+issue)
 }
 for(const line of text.split(/\r?\n/)){
  const fence=line.match(/^[ \t]*([\x60]{3,}|~{3,})(.*)$/)
  if(!block){
   if(!fence){plain.push(line);continue}
   flush()
   count++
   block={mark:fence[1],lang:fence[2].trim().split(/\s/)[0].toLowerCase(),lines:[]}
  }else if(fence&&fence[1].startsWith(block.mark)&&!fence[2].trim()){
   check(block.lang,block.lines.join('\n'))
   block=null
  }else block.lines.push(line)
 }
 if(block)errors.push('#'+count+' Unclosed code block')
 flush()
 return errors
}
