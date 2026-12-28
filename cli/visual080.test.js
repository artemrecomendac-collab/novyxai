import assert from 'node:assert/strict'
import fs from 'node:fs'
import {visualAudit,diagnosis} from './studio.js'
import {checkSite,localAsset} from './browser.js'

// Serialize the same functions sent to Playwright. No browser or network needed.
const rect=(w,h,left=0,top=0)=>({width:w,height:h,left,top,x:left,y:top,right:left+w,bottom:top+h})
function node(localName,box,style={}){
 return {
  localName,textContent:'',clientWidth:box.width,clientHeight:box.height,scrollWidth:box.width,scrollHeight:box.height,
  style:{visibility:'visible',opacity:'1',transform:'none',overflowX:'visible',objectFit:'fill',...style},
  getBoundingClientRect:()=>box,closest:()=>null,contains:()=>false,
  matches:s=>localName==='button'&&s.startsWith('button')
 }
}
const img=(src,extra={})=>({
 ...node('img',rect(240,180)),currentSrc:src,complete:true,naturalWidth:320,naturalHeight:240,...extra
})
function fixture({images=[],grids=[],controls=[],width=390,scrollWidth=width,overflowX='visible'}={}){
 const document={
  baseURI:'https://novyx.invalid/index.html',
  querySelectorAll:s=>s==='img'?images:s.startsWith('.products')?grids:controls,
  elementFromPoint:()=>null,
  documentElement:{scrollWidth,style:{overflowX}},
  body:{innerText:'Store',style:{overflowX:'visible'}}
 }
 return fn=>Function('document','getComputedStyle','innerWidth','innerHeight','return ('+fn+')()')(document,n=>n.style,width,820)
}
const audit=opts=>fixture(opts)(visualAudit)
const broken=img('photo.avif?private=1',{naturalWidth:0,naturalHeight:0})
const missing=audit({images:[broken]})
assert.match(missing.errors[0],/broken local image/)
assert.doesNotMatch(JSON.stringify(missing),/photo|private/)
assert.match(diagnosis(missing.errors[0]),/decoding/)
assert.deepEqual(audit({images:[
 {...broken,complete:false},{...broken,checkVisibility:()=>false},
 {...broken,currentSrc:'https://blocked.invalid/pic.jpg'}
]}).errors,[])
const stretched=img('banner.jpg',{naturalWidth:1200,naturalHeight:240})
assert.match(audit({images:[stretched]}).notes[0],/1200×240.*240×180.*object-fit/)
for(const objectFit of ['cover','contain','none','scale-down'])
 assert.deepEqual(audit({images:[{...stretched,style:{...stretched.style,objectFit}}]}).notes,[])
assert.deepEqual(audit({images:[img('ok.jpg'),{...stretched,currentSrc:'icon.svg'}]}).notes,[])

function grid(width,w,h,stacked){
 const g=node('div',rect(width,h),{display:'grid'})
 g.children=Array.from({length:3},(_,i)=>({
  ...node('article',rect(w,h,stacked?0:i*w,stacked?i*h:0)),matches:()=>true
 }))
 return g
}
const desktop=grid(1100,1100,400,true),mobile=grid(350,98,120,false)
assert.match(audit({grids:[desktop],width:1280}).notes[0],/oversized product/)
assert.match(audit({grids:[mobile]}).notes[0],/narrower/)
const generic=grid(350,98,120,false)
for(const c of generic.children)Object.assign(c,{matches:()=>false,querySelector:s=>s.startsWith('button'),textContent:'Pen $3 Add'})
assert.match(audit({grids:[generic]}).notes[0],/narrower/)
for(const c of generic.children)c.textContent='Gallery'
assert.deepEqual(audit({grids:[generic]}).notes,[])
assert.deepEqual(audit({grids:[grid(1100,350,430,false)],width:1280}).notes,[])
assert.deepEqual(audit({grids:[{...mobile,closest:()=>true}]}).notes,[])
const mini=node('button',rect(20,20))
const wide=node('button',rect(160,40,310))
const controls=audit({controls:[mini,mini,wide]})
assert.equal(controls.notes.length,2)
assert.match(controls.notes.join(' '),/small touch target.*toolbar/)
const strip=node('div',rect(200,60),{overflowX:'auto'})
strip.scrollWidth=500
assert.deepEqual(audit({controls:[{...wide,parentElement:strip}]}).notes,[])
const clipped={...mini,textContent:'Buy',scrollWidth:80,style:{...mini.style,overflowX:'hidden',textOverflow:'ellipsis'}}
assert.deepEqual(audit({controls:[clipped]}).errors,[])

const dir=fs.mkdtempSync('visual-080-'),html=dir+'/index.html'
try{
 fs.writeFileSync(html,'<main>Store</main>')
 fs.writeFileSync(dir+'/example.avif','fixture')
 assert.equal(localAsset('https://novyx.invalid/example.avif',dir).contentType,'image/avif')
 assert.equal(localAsset('https://external.invalid/example.avif',dir),null)
 const verify=options=>checkSite(html,AbortSignal.timeout(5000),{launch:async()=>({
  close:async()=>{},newContext:async({viewport:{width}})=>({
   route(){},routeWebSocket(){},close(){},
   newPage:async()=>({on(){},setViewportSize(){},goto(){},waitForTimeout(){},evaluate:fixture({...options,width})})
  })
 })})
 const opened=await checkSite(html,AbortSignal.timeout(5000),{launch:async()=>({
  async close(){},newContext:async({viewport:{width}})=>{
   let clicked=false
   const button={...clipped,style:{...clipped.style,textOverflow:'clip'}}
   return {route(){},routeWebSocket(){},close(){},newPage:async()=>({
    on(){},setViewportSize(){},goto(){},waitForTimeout(){},
    locator:()=>({waitFor(){},scrollIntoViewIfNeeded(){},evaluate(){return null},count(){return 1},
     click(){clicked=true},isVisible(){return clicked},innerText(){return '1'}}),
    evaluate:fn=>fixture({width,controls:clicked&&width===390?[button]:[]})(fn)
   })}
  }
 })},[{name:'Cart',steps:[{action:'click',selector:'#add'},{action:'text',selector:'#cart',value:'1'}]}])
 assert.equal(opened.ok,false)
 assert.match(opened.log,/390px after Cart .*clipped label/)
 assert.doesNotMatch(opened.log,/1280px/)
 const failed=await verify({images:[broken],scrollWidth:510})
 assert.equal(failed.ok,false)
 assert.match(failed.log,/Horizontal overflow at 390px by 120px/)
 assert.match(failed.log,/1280px.*broken local image/)
 assert.match(failed.log,/390px.*broken local image/)
 const advisory=await verify({images:[stretched],scrollWidth:510,overflowX:'clip'})
 assert.ok(advisory.ok&&advisory.incomplete)
 assert.equal(advisory.visual.length,2)
 assert.match(advisory.visual[0].notes[0],/stretched image/)
}finally{
 fs.rmSync(html,{force:true})
 fs.rmSync(dir+'/example.avif',{force:true})
 fs.rmdirSync(dir)
}
console.log('PASS 0.8 visual mocks: broken and distorted images, responsive catalogs, controls and overflow')
