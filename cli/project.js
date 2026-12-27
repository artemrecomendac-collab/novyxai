import {posix as path} from 'node:path'

// Static hints only. Never resolve imports through the filesystem, a package
// loader or a network request. Only names approved for this run are eligible.
const jsExt=['.js','.ts','.jsx','.tsx','.mjs','.cjs','.json','.vue','.svelte']
const cssExt=['.css','.scss']
const privatePath=/(?:^|[\/_.-])(?:env|private|credentials?|secrets?|passwords?|tokens?|api[_-]?keys?|service[_-]?account|id_rsa|id_ed25519|keystore|auth[_-]?keys?|node_modules|vendor|dist|build)(?:[\/_.-]|$)|\.(?:pem|key|p12|pfx)$/i
const secretText=/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-|github_pat_|gh[pousr]_|AIza|npm_)[\w-]{16,}|\bbearer\s+[\w.-]{12,}|(?:password|api[_-]?key|auth[_-]?token|access[_-]?token|secret)["']?\s*[:=]\s*["'][^'"\r\n]{4,}["']|https?:\/\/[^/\s:@]+:[^/\s@]+@/i
// Extra filtering for cross-role context, not permission to open a file.
export function contextEligible(name,text){
 return typeof name==='string'&&name.length<=180&&!name.includes('\\')&&
  name.split('/').every(part=>part&&!part.startsWith('.'))&&!privatePath.test(name)&&
  (text===null||typeof text==='string'&&!secretText.test(text))
}
function links(name,text,files){
 const found=new Set()
 const dir=path.dirname(name)
 function add(spec,extensions=[],base=dir){
  if(!spec||/^(?:[a-z]+:|\/\/|#|\?)|\\/i.test(spec))return
  const target=spec.split(/[?#]/,1)[0]
  const key=path.normalize(target.startsWith('/')?target.slice(1):path.join(base,target))
  if(key==='..'||key.startsWith('../'))return
  const options=[key,...extensions.map(ext=>key+ext)]
  if(extensions===jsExt){
   // TypeScript projects often import a .ts source using the emitted .js path.
   if(key.endsWith('.js'))options.push(key.slice(0,-3)+'.ts',key.slice(0,-3)+'.tsx')
   options.push(...extensions.map(ext=>path.join(key,'index'+ext)))
  }
  if(extensions===cssExt&&name.endsWith('.scss')){
   const partial=path.join(path.dirname(key),'_'+path.basename(key))
   options.push(partial.endsWith('.scss')?partial:partial+'.scss',path.join(key,'_index.scss'))
  }
  const hit=options.find(k=>files.has(k))
  if(hit&&hit!==name)found.add(hit)
 }
 if(/\.(html?|vue|svelte|jsx|tsx)$/i.test(name)){
  text=text.replace(/<!--[\s\S]*?-->/g,'')
  for(const m of text.matchAll(/\s(?:src|href|poster)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi))add(m[1]||m[2]||m[3])
  for(const m of text.matchAll(/\ssrcset\s*=\s*["']([^"']+)["']/gi)){
   if(!/data:/i.test(m[1]))for(const item of m[1].split(','))add(item.trim().split(/\s+/)[0])
  }
 }
 text=text.replace(/\/\*[\s\S]*?\*\//g,'').replace(/^[ \t]*\/\/.*$/gm,'')
 if(/\.(css|scss|html?|vue|svelte)$/i.test(name)){
  for(const m of text.matchAll(/(?:@(?:import|use|forward)\s+["']|url\(\s*["']?)([^\s"');]+)/gi))add(m[1],cssExt)
 }
 if(/\.(?:[cm]?js|jsx|tsx?|vue|svelte|html?)$/i.test(name)){
  for(const m of text.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)["']((?:\.{1,2}\/|\/)[^"'\r\n]+)["']/g))add(m[1],jsExt)
  for(const m of text.matchAll(/\bnew\s+URL\(\s*["']([^"'\r\n]+)["']\s*,\s*import\.meta\.url\s*\)/g))add(m[1])
  for(const m of text.matchAll(/\bfetch\(\s*["'](\/[^"'\r\n]+)["']/g))add(m[1])
 }
 if(/\.py$/i.test(name)){
  for(const m of text.matchAll(/^[ \t]*from\s+(\.+)\s+import\s+([^\n#]+)/gm))
   for(const part of m[2].split(','))add(part.trim().split(/\s+/)[0],['.py','/__init__.py'],path.join(dir,'../'.repeat(m[1].length-1)))
  for(const m of text.matchAll(/^\s*(?:from|import)\s+(\.*)([\w.]+)/gm)){
   const module=m[2].replaceAll('.','/')
   const base=m[1]?path.join(dir,'../'.repeat(m[1].length-1)):'.'
   add(module,['.py','/__init__.py'],base)
  }
 }
 if(/\.(c|cpp|h)$/i.test(name)){
  for(const m of text.matchAll(/^\s*#\s*include\s*"([^"]+)"/gm))add(m[1])
 }
 return found
}

const focus={
 Designer:/\b(?:class(?:Name)?|data-[\w-]+|aria-[\w-]+)=|classList\.|--[\w-]+:|@media|[.#][\w-]+\s*\{/,
 Developer:/\b(?:id|data-[\w-]+|name)=|^(?:export|class|def|function|interface|async function)\b|dataset\./,
 Tester:/<(?:button|input|form|select|output|dialog)\b|data-testid=|aria-(?:label|controls)=|addEventListener/,
 Reviewer:/\b(?:import|require|export|querySelector|getElementById|classList)\b|(?:src|href)=/
}
function excerpt(text,role){
 const source=text.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ')
 const selected=new Set(),other=new Set()
 const priority=focus[role]??focus.Developer
 for(const line of source.split(/\n|(?<=>)(?=<)/)){
  const s=line.trim().slice(0,160)
  if(priority.test(s))selected.add(s)
  else if(/^(?:export|class|def|function|interface|async function)\b|data-[\w-]+=|id=|querySelector|addEventListener|dataset\.|classList\.|[.#][\w-]+\s*\{/.test(s))other.add(s)
 }
 return (selected.size||other.size?[...selected,...other].join('\n'):source.trim()).slice(0,380)
}
function stem(name){
 return path.parse(name).name.toLowerCase().replace(/^test_/,'').replace(/[._-](?:test|spec)$/,'')
}

export function createTeamContext(task,originals){
 const files=new Map(originals)
 const graph=new Map(),eligible=new Set()
 const owners=new Map(),memories=new Map()
 const objective=task.toLowerCase()
 for(const [name,text] of files)if(contextEligible(name,text))eligible.add(name)
 function rebuild(){
  graph.clear()
  for(const [name,text] of files)if(eligible.has(name))graph.set(name,links(name,text??'',eligible))
 }
 rebuild()

 function record(role,name,content){
  if(!files.has(name)||typeof content!=='string')throw Error('Unexpected team output')
  const previous=graph.get(name)
  files.set(name,content)
  owners.set(name,role)
  const memory=memories.get(role)??new Map()
  memory.delete(name)
  if(!contextEligible(name,content)){
   if(eligible.delete(name))rebuild()
   return
  }
  if(eligible.has(name))graph.set(name,links(name,content,eligible))
  else{eligible.add(name);rebuild()}
  memory.set(name,{excerpt:excerpt(content,role),previous})
  if(memory.size>5)memory.delete(memory.keys().next().value)
  memories.set(role,memory)
 }
 function forFile(role,name){
  if(!files.has(name))throw Error('Unknown project file')
  if(!eligible.has(name))return {dependencies:[],consumers:[],memory:[],peers:[]}
  const dependencies=[...graph.get(name)]
  const consumers=[...graph.keys()].filter(n=>graph.get(n).has(name))
  const siblings=new Set(consumers.flatMap(n=>[...graph.get(n)]))
  const rank=n=>{
   if(dependencies.includes(n))return 5
   if(consumers.includes(n))return 4
   if(siblings.has(n))return 3
   if(objective.includes(n.toLowerCase()))return 2
   if(role==='Tester'&&stem(n)===stem(name))return 1
   return 0
  }
  const peers=[...eligible].filter(n=>n!==name&&files.get(n)&&owners.get(n)!==role&&rank(n))
   .sort((a,b)=>rank(b)-rank(a)||(a<b?-1:a>b?1:0)).slice(0,3)
   .map(n=>({name:n,role:owners.get(n)??'Project',excerpt:excerpt(files.get(n),role)}))
  const memory=[...(memories.get(role)??[])].reverse()
   .filter(([n,item])=>n!==name&&eligible.has(n)&&owners.get(n)===role&&(rank(n)||item.previous?.has(name))).slice(0,2)
   .map(([name,item])=>({name,excerpt:item.excerpt}))
  return {dependencies,consumers,memory,peers}
 }
 function summary(){
  const total=[...graph.values()].reduce((count,refs)=>count+refs.size,0)
  return eligible.size+' files · '+total+' links'
 }
 return {record,forFile,summary,architecture:()=>[...graph].map(([name,refs])=>[name,[...refs]])}
}
