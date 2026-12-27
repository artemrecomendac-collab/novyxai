import http from 'node:http'
import {randomBytes} from 'node:crypto'

// Parse in an inert template and rebuild a presentation-only tree. Draft
// scripts, links, embedded pages, forms and external resources stay disabled.
export function paint(frame,state){
 const doc=frame.contentDocument
 const input=document.createElement('template')
 input.innerHTML=state.html
 const safe=new Set('div section header main nav footer aside article h1 h2 h3 h4 h5 h6 p span small strong b i em code pre ul ol li button input label select option textarea a br hr table tbody thead tr td th form figure figcaption img details summary blockquote'.split(' '))
 const fragment=doc.createDocumentFragment()
 let css=''
 function walk(root,parent,level){
  if(level>60)return
  for(const node of root.childNodes){
   if(node.nodeType===3){parent.append(doc.createTextNode(node.data));continue}
   if(node.nodeType!==1)continue
   const tag=node.localName
   if(tag==='style'){css+=node.textContent+'\n';continue}
   if(!safe.has(tag))continue
   const el=doc.createElement(tag==='form'?'div':tag)
   for(const key of ['id','class','style','placeholder','alt','hidden','open','disabled','checked']){
    if(node.hasAttribute(key))el.setAttribute(key,node.getAttribute(key))
   }
   if(tag==='input'&&['checkbox','radio','range','search'].includes(node.type))el.type=node.type
   walk(node,el,level+1);parent.append(el)
  }
 }
 walk(input.content,fragment,0)
 const style=doc.createElement('style')
 style.textContent=css+state.css
 doc.head.replaceChildren(style)
 doc.body.replaceChildren(fragment)
}
function viewer(){
 let version=-1
 const label=document.getElementById('label'),frame=document.getElementById('page')
 async function tick(){
  try{
   const res=await fetch('state?v='+version,{cache:'no-store'})
   if(res.status===204)return
   if(!res.ok)throw Error()
   const s=await res.json()
   paint(frame,s)
   label.textContent=s.label
   version=s.version
  }catch{label.textContent='Offline';return}
  finally{if(label.textContent!=='Offline')setTimeout(tick,450)}
 }
 tick()
}
export async function liveDraft(ru=false){
 const key=randomBytes(24).toString('hex'),base='/'+key+'/'
 let state={html:'',css:'',version:0,label:ru?'Ожидание HTML':'Waiting for HTML'}
 const html='<!doctype html><meta charset="utf-8"><title>Novyx · Live</title><style>body{margin:0;background:#072d24;color:#baff91;font:14px monospace}header{padding:14px}iframe{border:0;width:100%;height:calc(100vh - 50px);background:white;display:block}</style><header>Novyx · '+(ru?'Черновик · без скриптов · /preview index.html':'Draft · scripts off · /preview index.html')+' / <span id="label"></span></header><iframe sandbox="allow-same-origin" id="page"></iframe><script nonce="'+key+'">'+paint.toString()+'\n('+viewer.toString()+')()</script>'
 const server=http.createServer((req,res)=>{
  const host='127.0.0.1:'+server.address().port
  const deny=()=>{res.writeHead(404);res.end()}
  if(req.headers.host!==host||req.method!=='GET'||!req.url.startsWith(base))return deny()
  const route=req.url.slice(base.length)
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'nonce-"+key+"'; style-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  if(route===''){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html)}
  if(!/^state\?v=-?\d+$/.test(route)||req.headers['sec-fetch-site']==='cross-site')return deny()
  if(route==='state?v='+state.version){res.writeHead(204);return res.end()}
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify(state))
 })
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
 server.unref()
 return {
  url:'http://127.0.0.1:'+server.address().port+base,
  update(page,files,label){
   state={version:state.version+1,label,html:files.get(page)||'',css:[...files].filter(([n,s])=>s&&/\.css$/i.test(n)).map(([,s])=>s).join('\n')}
  },
  close(){server.close();server.closeAllConnections()}
 }
}
