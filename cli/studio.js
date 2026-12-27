export function dashboard(status,log,ru=false){
 const events=[]
 function report(){
  return events.map(e=>e.role+' · '+e.detail+' · '+(e.end===undefined?(ru?'работает':'running'):e.state)+' · '+((e.end??Date.now())-e.start)+' ms').join('\n')||(ru?'Нет задач':'No tasks')
 }
 function update(e){
  const active=events.filter(x=>x.end===undefined)
  status(active.length?active.map(x=>x.role).join(' + '):e.role,active.length?active.map(x=>x.detail).join(' | '):e.state+' '+e.detail)
  log('['+e.role+'] '+e.detail+' · '+(e.state||(ru?'работает':'running'))+(e.end===undefined?'':' · '+(e.end-e.start)+' ms'))
 }
 async function track(role,detail,fn){
  const e={role,detail:detail||role,start:Date.now()}
  events.push(e);update(e)
  try{
   const result=await fn()
   e.state=result?.incomplete||result?.unavailable?(ru?'неполно':'partial'):result?.ok===false?(ru?'ошибка':'failed'):(ru?'готово':'done')
   return result
  }catch(error){e.state=(ru?'ошибка':'failed')+(['limit','empty','unfinished','interrupted'].includes(error.cause)?' ('+error.cause+')':'');throw error}
  finally{e.end=Date.now();update(e)}
 }
 return {track,report}
}

// Runs in the isolated page, without sending DOM text or screenshots anywhere.
export function visualAudit(){
 const errors=[],tips=new Map()
 const tip=(kind,text)=>{if(!tips.has(kind))tips.set(kind,text)}
 const visible=(el,r)=>{
  if(r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth||r.width<2||r.height<2||
    el.closest('[inert],[aria-hidden=true]'))return false
  if(el.checkVisibility)return el.checkVisibility({opacityProperty:true,visibilityProperty:true})
  const style=getComputedStyle(el)
  return style.visibility==='visible'&&Number(style.opacity)!==0
 }
 const label=(el,r)=>el.localName+'@'+Math.round(r.left)+','+Math.round(r.top)
 const inStrip=el=>{
  if(el.closest('[aria-roledescription="carousel"],[data-carousel],.carousel,.swiper'))return true
  for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){
   if(p.scrollWidth>p.clientWidth+2&&['auto','scroll','hidden','clip'].includes(getComputedStyle(p).overflowX))return true
  }
  return false
 }
 let images=0,grids=0
 for(const img of Array.from(document.querySelectorAll('img')).slice(0,100)){
  if(img.localName!=='img')continue
  const r=img.getBoundingClientRect()
  if(!visible(img,r))continue
  images++
  const src=img.currentSrc||img.getAttribute('src')
  if(!src||!img.complete)continue
  // Remote resources are intentionally blocked. Do not misreport them as
  // deleted files or include paths, alt text or data URIs in the report.
  let url
  try{url=new URL(src,document.baseURI)}catch{continue}
  if(url.origin!==new URL(document.baseURI).origin&&!/^data:image\//i.test(src))continue
  const where=label(img,r)
  if(!img.naturalWidth||!img.naturalHeight){
   errors.push(where+' broken local image. Check the relative src and whether the image decodes.')
   continue
  }
  const style=getComputedStyle(img)
  if(style.objectFit!=='fill'||/\.svg$/i.test(url.pathname)||/^data:image\/svg/i.test(src))continue
  const px=v=>parseFloat(v)||0
  const w=img.clientWidth-px(style.paddingLeft)-px(style.paddingRight)
  const h=img.clientHeight-px(style.paddingTop)-px(style.paddingBottom)
  if(Math.min(w,h,img.naturalWidth,img.naturalHeight)<64)continue
  const ratio=(w/h)/(img.naturalWidth/img.naturalHeight)
  if(ratio>1.9||ratio<1/1.9)
   tip('stretch',where+' stretched image '+img.naturalWidth+'×'+img.naturalHeight+' → '+Math.round(w)+'×'+Math.round(h)+'. Preserve its ratio with height:auto or object-fit:cover.')
 }
 // Restrict card heuristics to product grids. A gallery, carousel, list or
 // single featured product can deliberately use a very different layout.
 const catalogs='.products,.product-grid,.products-grid,.catalog-grid,#products,[data-product-grid],.grid'
 for(const grid of Array.from(document.querySelectorAll(catalogs)).slice(0,16)){
  if(!grid.children||grid.children.length<3||getComputedStyle(grid).display!=='grid')continue
  const r=grid.getBoundingClientRect()
  if(!visible(grid,r)||inStrip(grid))continue
  const cards=Array.from(grid.children).slice(0,10)
   .filter(c=>c.matches('.product,.product-card,[data-product],[data-product-id]')||
    (c.querySelector('.price,[data-price]')||/[$€£₴₹¥]\s*\d|\d\s*(?:[$€£₴₽]|грн)/.test(c.textContent.slice(0,500)))&&
    c.querySelector('button,[role=button]'))
   .map(c=>c.getBoundingClientRect()).filter(b=>b.width>0&&b.height>0)
  if(cards.length<3)continue
  grids++
  const where=label(grid,r)
  if(innerWidth>=1000&&r.width>=900&&cards.every(b=>b.width>.85*r.width&&b.height>360))
   tip('grid',where+' oversized product cards in one column. Try repeat(auto-fit,minmax(240px,1fr)) on desktop.')
  if(innerWidth<500&&cards.filter(b=>Math.abs(cards[0].top-b.top)<3&&b.width<110).length>=3)
   tip('grid',where+' product cards narrower than 110px. Use fewer columns on mobile.')
 }
 const nodes=document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button]')
 let inspected=0
 for(const el of Array.from(nodes).slice(0,160)){
  const r=el.getBoundingClientRect(),style=getComputedStyle(el)
  if(!visible(el,r))continue
  inspected++
  const id=label(el,r)
  if(el.matches('button,[role=button]')&&el.textContent.trim()&&
    ((el.scrollWidth>el.clientWidth+3&&['hidden','clip'].includes(style.overflowX)&&style.textOverflow!=='ellipsis')||
     (el.scrollHeight>el.clientHeight+3&&['hidden','clip'].includes(style.overflowY)&&!parseInt(style.webkitLineClamp))))errors.push(id+' clipped label. Allow wrapping or increase the available space.')
  if(el.matches(':disabled,[aria-disabled=true]'))continue
  if(innerWidth<500&&Math.min(r.height,r.width)<24&&!el.matches('a,input'))
   tip('target',id+' small touch target. Increase padding to reach 24×24px.')
  if((r.left< -4||r.right>innerWidth+4)&&!inStrip(el)&&style.transform==='none')
   tip('overflow',id+' control extends beyond the viewport. Allow the toolbar to wrap and set min-width:0 on flexible items.')
  if(style.pointerEvents!=='none'&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth){
   const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
   if(hit&&!el.contains(hit)&&!hit.contains(el))tip('covered',id+' center covered by '+hit.localName+'. Check stacking and hit targets.')
  }
 }
 return {inspected,images,grids,errors:errors.slice(0,5),notes:[...tips.values()].slice(0,5)}
}

export function diagnosis(log){
 const rules=[
  [/broken local image/i,'Check image file paths, filename case, format and decoding. Keep the intended image visible.'],
  [/clipped label|overflow|covered by|Visual ·/i,'Check sizing, stacking, clipping and responsive CSS at the reported width.'],
  [/selector|timeout|click|step \d|missing.*id/i,'Trace the selector, event registration and resulting state through HTML and JS.'],
  [/module|import|missing local asset/i,'Check relative paths, case and exports.'],
  [/syntax|unexpected|indentation/i,'Check the first parser error and adjacent delimiters.']
 ]
 return (rules.find(([re])=>re.test(log))?.[1]||'Trace the first failing assertion to the implementation.')+' Preserve test expectations. Do not disable, skip or rewrite tests.'
}
export function fingerprint(log){
 return String(log).replace(/\b\d+(\.\d+)?\s*ms\b/g,'<time>').replace(/\s+/g,' ').trim()
}
