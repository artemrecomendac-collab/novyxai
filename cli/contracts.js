import {posix as path} from 'node:path'
import {scriptLinks,browserScriptIssue} from './preflight.js'

// Check each approved local file in the context the browser will use.
// Never resolve a reference by reading a new file from disk.
export function scriptConflicts(files){
 const cache=new Map(),issues=[]
 for(const [page,html] of files){
  if(!html||!/\.html?$/i.test(page)||/<base\s[^>]*href\s*=/i.test(html))continue
  scriptLinks(html,(src,mode)=>{
   if(!src||/^(?:[\w+.-]+:|\/\/|[?#])/.test(src))return
   const raw=src.split(/[?#]/,1)[0]
   const file=path.normalize(raw.startsWith('/')?raw.slice(1):path.join(path.dirname(page),raw))
   const code=files.get(file)
   if(!code||!/\.[cm]?js$/i.test(file))return
   const key=mode+' '+file
   if(!cache.has(key))cache.set(key,browserScriptIssue(code,mode))
   const reason=cache.get(key)
   if(reason)issues.push({page,file,detail:page+' loads '+file+' as '+mode+'. '+reason+
    (mode==='script'?' Use type="module" for ES modules or provide classic JavaScript.':' Use valid module syntax.')})
  })
 }
 return issues
}

// A static check of approved files. Never load a dependency or run a draft.
const state=/^\.(?:is-|has-)?(?:visible|active|open|opened|show|shown|expanded|hidden|closed)$/i
function attrs(tag){
 const a=Object.create(null)
 for(const m of tag.matchAll(/\s+([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))
  a[m[1].toLowerCase()]=m[2]??m[3]??m[4]
 return a
}
// Only infer explicit control IDs. A fragment, issue number or color alone is not a requirement.
export function requestedIds(task=''){
 const ids=new Set()
 for(const clause of task.split(/[.!?;\n]+/)){
  if(/\b(?:remove|replace|rename|delete|without|instead|avoid|from|not)\b|удал|замен|переимен|вместо|без\s/iu.test(clause))continue
  for(const m of clause.matchAll(/(?:^|\s)(?:(?:input|button|select|output|form|dialog|поле|кнопка|список)\s+#([a-z_][\w-]*)|#([a-z_][\w-]*)\s+(?:input|button|select|output|form|dialog)(?![\w-]))/giu)){
   const id=m[1]||m[2]
   if(/^(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(id)){
    const nearby=clause.slice(Math.max(0,m.index-32),m.index+m[0].length+32)
    if(/\b(?:background|color|colour|border|fill|stroke|text-color)\b|цвет|фон|заливк|границ/iu.test(nearby))continue
   }
   ids.add('#'+id)
   if(ids.size===12)return [...ids]
  }
 }
 return [...ids]
}
export function selectorGuidance(task){
 const ids=requestedIds(task)
 return ids.length?' Preserve these requested HTML IDs exactly, including case, in markup and event bindings: '+ids.join(', ')+'.':''
}
export function validateContracts(files,conflicts=scriptConflicts(files),task=''){
 const errors=new Set(),warnings=new Set()
 function note(group,name,text){
  if(group.size<16)group.add((name+': '+text).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,220))
 }
 for(const issue of conflicts)note(errors,issue.page,issue.detail)
 function resource(name,spec,type){
  if(!spec||/^(?:[\w+.-]+:|\/\/|[?#])|[{}$%\\&]/.test(spec))return
  const raw=spec.split(/[?#]/,1)[0]
  const key=path.normalize(raw.startsWith('/')?raw.slice(1):path.join(path.dirname(name),raw))
  if(!files.has(key))note(warnings,name,'Local asset outside checked files: '+key)
  else if(files.get(key)===null)note(errors,name,'Missing approved asset: '+key)
  else if(type==='script'&&/\.(?:css|html?)$/i.test(key)||type==='style'&&/\.(?:[cm]?js|html?)$/i.test(key))
   note(errors,name,'Expected '+type+' asset, found '+key)
  return key
 }
 const pages=[],scripts=[],styles=[],dom=new Set(),actions=new Set(),toggled=new Set(),css=new Map()
 let external=false
 for(const [name,body] of files){
  if(!body)continue
  if(/\.[cm]?js$/i.test(name))scripts.push([name,body])
  if(/\.css$/i.test(name))styles.push([name,body])
  if(!/\.html?$/i.test(name))continue
  const ids=new Set(),linked=new Set()
  const html=body.replace(/<!--[\s\S]*?-->/g,'')
   .replace(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi,(_,tag,a,text)=>{
    if(text.trim()&&!/application\/(?:ld\+)?json/i.test(a))
     (tag.toLowerCase()==='script'?scripts:styles).push([name,text])
    return '<'+tag+a+'>'
   })
  pages.push({name,linked})
  const base=/<base\b/i.test(html),template=/<template\b/i.test(html)
  // A quoted SVG data URI may contain literal '>' and its own attributes.
  for(const m of html.matchAll(/<([a-z][\w:-]*)\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi)){
   const tag=m[1].toLowerCase(),a=attrs(m[0])
   if(a.id){
    if(ids.has(a.id))note(template?warnings:errors,name,'Duplicate id #'+a.id)
    ids.add(a.id)
    dom.add('#'+a.id)
   }
   for(const c of a.class?.split(/\s+/)||[])dom.add('.'+c)
   if(a['data-action'])actions.add(a['data-action'])
   if(base)continue
   if(tag==='script'&&a.src){
    const target=resource(name,a.src,'script')
    if(target&&files.get(target))linked.add(target)
    else external=true
   }else if(tag==='link'&&/\bstylesheet\b/i.test(a.rel))resource(name,a.href,'style')
   else if(['img','audio','source','video'].includes(tag))resource(name,a.src)
  }
 }
 for(const [name,body] of styles){
  const style=body.replace(/\/\*[\s\S]*?\*\//g,'')
  for(const m of style.matchAll(/(?:url\(\s*["']?|@import\s+["'])([^'"\s)]+)/gi))resource(name,m[1])
  for(const m of style.matchAll(/(?:^|[{};])([^{};]+)(?=\{)/g)){
   if(m[1].trim().startsWith('@'))continue
   for(const token of m[1].match(/[.#][a-zA-Z_][\w-]*/g)||[])css.set(token,name)
  }
 }
 if(pages.length){
  const js=scripts.map(([,s])=>s).join('\n')
  // An inline handler looks up element methods before global functions.
  // Also inspect buttons created by JS template literals.
  if(/\bfunction\s+remove\s*\(|\b(?:const|let|var)\s+remove\s*=/.test(js)){
   for(const [name,source] of [...files].filter(([n,s])=>s&&/\.(?:html?|[cm]?js)$/i.test(n))){
    const markup=source.replace(/<!--[\s\S]*?-->/g,'')
    if(/<button\b[^>]*\sonclick\s*=\s*["']\s*(?:return\s+)?remove\s*\(/i.test(markup))
     note(errors,name,'onclick calls the button’s own remove() instead of the application function. Rename the handler to removeItem and use addEventListener.')
   }
  }
  // Setting display alone cannot reveal a panel hidden by opacity or pointer-events.
  const rules=styles.flatMap(([name,s])=>Array.from(s.matchAll(/([.#][\w-]+)(\.[\w-]+)?\s*\{([^{}]+)\}/g),m=>({name,base:m[1],modifier:m[2],body:m[3]})))
  const hidden=new Set(rules.filter(r=>!r.modifier&&/(?:opacity\s*:\s*0(?:\.0+)?\s*(?:;|$)|pointer-events\s*:\s*none)/i.test(r.body)).map(r=>r.base))
  if(/\.style\.display\s*=\s*['"](?:flex|block|grid|inline-flex)['"]/.test(js)){
   for(const r of rules){
    if(!hidden.has(r.base)||!dom.has(r.base)||!r.modifier||!state.test(r.modifier)||!/(opacity\s*:\s*1|pointer-events\s*:\s*auto)/i.test(r.body))continue
    const flag=r.modifier.slice(1)
    if(!dom.has(r.modifier)&&!js.includes("'"+flag+"'")&&!js.includes('"'+flag+'"')&&!/\.style\.(opacity|pointerEvents)\s*=/.test(js))
     note(warnings,r.name,r.base+' requires '+r.modifier+' to be interactive. JS sets display but does not appear to apply this state.')
   }
  }
  for(const [name,body] of scripts){
   for(const m of body.matchAll(/\bquerySelector(?:All)?\(\s*['"]\[data-action=['"]([\w-]+)['"]\]['"]\s*\)/g)){
    if(!actions.has(m[1])&&!js.includes(' data-action="'+m[1]+'"')&&!js.includes(" data-action='"+m[1]+"'"))
     note(warnings,name,'No markup found for data-action='+m[1])
   }
  }
  if(pages.length===1)for(const id of requestedIds(task)){
   if(dom.has(id))continue
   // A runtime-created control may be valid. Require verification instead of rewriting it.
   const similar=[...dom].find(d=>d.startsWith(id)&&/^(?:select|input|button|field|form|dialog|output)$/i.test(d.slice(id.length)))
   const definite=similar&&!js.includes(id.slice(1)+'"')&&!js.includes(id.slice(1)+"'")
   note(definite?errors:warnings,pages[0].name,'Requested control '+id+' missing from static HTML'+(similar?' (found '+similar+')':''))
  }
  const fixed=pages.length===1&&!external&&!/\b(?:createElement|innerHTML|outerHTML|insertAdjacentHTML|setAttribute|className|customElements|document\.write|import|hydrateRoot|createRoot)\b|\$\{/.test(js)
  const branches=new Set()
  for(const [name,body] of scripts){
   for(const m of body.matchAll(/\bclassList\.(?:toggle|add|remove|replace)\(\s*["']([\w-]+)["']/g)){
    const token='.'+m[1]
    toggled.add(token)
    if(state.test(token)&&!css.has(token)&&styles.length)
     note(warnings,name,'State '+token+' has no matching rule in checked CSS. Check dialog visibility and pointer events.')
   }
   for(const m of body.matchAll(/\b(?:case\s+|(?:dataset\.)?action\s*===?\s*)['"]([\w-]+)['"]/g))branches.add(m[1])
  }
  if(/\bdataset\.action\b/.test(js)&&[...actions].some(x=>branches.has(x)))
   for(const action of actions)if(!branches.has(action)&&!js.includes("'"+action+"'")&&!js.includes('"'+action+'"'))
    note(warnings,'data-action','No explicit handler found for '+action)
  for(const [name,body] of scripts){
   const attached=pages[0].linked.has(name)||pages[0].name===name
   const straight=attached&&fixed&&!/\/\*|\x60|\b(?:if|try|function)\b|=>/.test(body)
   for(const m of body.matchAll(/\bdocument\.(getElementById|querySelector(?:All)?)\(\s*(['"])([^'"\r\n]+)\2\s*\)/g)){
    const selector=m[1]==='getElementById'?'#'+m[3]:m[3]
    if(!/^[.#][a-zA-Z_][\w-]*$/.test(selector)||dom.has(selector)||toggled.has(selector))continue
    if(!fixed&&js.includes('="'+selector.slice(1)+'"'))continue
    const direct=/^\s*\.\s*(?:addEventListener|classList|textContent|value|style|innerHTML)\b/.test(body.slice(m.index+m[0].length))
    const line=body.slice(body.lastIndexOf('\n',m.index)+1,m.index)
    const blocked=straight&&direct&&m[1]!=='querySelectorAll'&&!line.trim()
    note(blocked?errors:warnings,name,'Unmatched DOM selector '+selector)
   }
  }
  if(fixed)for(const [t,name] of css)if(!dom.has(t)&&!toggled.has(t)&&!state.test(t))
   note(warnings,name,'Unmatched CSS selector '+t)
 }
 return {errors:[...errors],warnings:[...warnings]}
}

// Check standalone answers without following links or executing scripts.
export function pageFindings(answer,task){
 if(answer.length>100000)return []
 const page=answer.trim().replace(/^\x60{3}html\s*|\s*\x60{3}$/gi,'')
 if(!/^(?:<!doctype\s+html\b|<html\b)/i.test(page)||!/<\/html>\s*$/i.test(page))return []
 const files=new Map([['index.html',page]])
 const {errors,warnings}=validateContracts(files,[],task)
 return [...errors,...warnings.filter(w=>w.startsWith('data-action:')||w.includes('Requested control #'))].slice(0,5)
}
