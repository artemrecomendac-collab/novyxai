import {startBrowser} from '../browser.js'
import {tasks} from './tasks.js'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

async function inspect(p,id){
 const el=s=>p.locator(s)
 const text=s=>el(s).evaluate(e=>(e.value??e.innerText).trim())
 const amount=async()=>Number((await text('#total')).match(/[\d.]+/)?.[0]??NaN)
 const press=async s=>{for(const k of s.split(' '))await p.keyboard.press(k)}
 if(id==='calc'){
  await press('0 . 1 + 0 . 2 Enter')
  assert.equal(await text('#display'),'0.3','decimal sum')
  await press('Escape 1 / 0 Enter')
  assert.match(await text('#display'),/error/i,'division by zero')
  await press('Escape')
  assert.equal(await text('#display'),'0','clear')
  await press('2 + 3 Enter')
  assert.equal(await text('#display'),'5','recovery')
  await press('Escape 1 / 0 . 5 Enter')
  assert.equal(await text('#display'),'2','extra: decimal divisor')
 }else if(id==='todo'){
  for(const t of ['Read','Write']){
   await el('#task').fill(t);await el('#task').press('Enter')
  }
  const read=el('li').filter({hasText:'Read'})
  await read.locator('input[type=checkbox]').check()
  await p.reload()
  assert.equal(await el('li').count(),2,'persistence')
  assert(await read.locator('input[type=checkbox]').isChecked(),'completed state')
  await el('#active').click()
  assert.equal(await el('li:visible').count(),1,'filter')
  await el('li').filter({hasText:'Write'}).locator('.delete').click()
  assert.equal(await el('li:visible').count(),0,'delete')
 }else if(id==='shop'){
  const pen=el('.product').filter({hasText:/pen/i})
  for(let i=0;i<2;i++)await pen.locator('.add').click()
  assert.equal(await amount(),6,'quantity')
  await el('#query').fill('Book')
  await p.waitForTimeout(350)
  assert.equal(await el('.product:visible').count(),1,'filter')
  assert.match(await el('.product:visible').innerText(),/book/i)
  assert.equal(await amount(),6,'cart after search')
  await el('.remove').click()
  assert.equal(await amount(),0,'remove')
  assert.equal(await el('.remove:visible').count(),0,'empty cart')
 }else if(id==='sales'){
  for(const [month,n,sum] of [['Jan',2,20],['Feb',1,35],['Mar',0,0]]){
   assert.equal(await el('#month').count(),1,'missing #month')
   await el('#month').selectOption(month)
   assert.equal(await el('tbody tr:visible').count(),n,month+' rows')
   assert.equal(await amount(),sum,month+' sum')
  }
 }else if(id==='dialog'){
  await el('#open').click()
  assert(await el('#box:modal').isVisible(),'open modal')
  await press('Escape')
  await el('#box').waitFor({state:'hidden'})
  await el('#open:focus').waitFor({state:'visible'})
  assert.equal(await text('#keep'),'Original','unchanged')
 }
}
const root=path.resolve(process.argv[2]||'.')
const browser=await startBrowser(AbortSignal.timeout(35000))
const rows=[]
try{
 for(const [id] of tasks.slice(0,5))for(const tool of (process.argv.includes('--novyx')?['novyx']:['novyx','oc'])){
  const name=tool+'-'+id
  const f=path.join(root,name+'.json')
  if(!fs.existsSync(f)){console.log(name,'missing');continue}
  const html=JSON.parse(fs.readFileSync(f,'utf8')).answer.trim().replace(/^```html\s*|\s*```$/gi,'')
  for(const width of [390,1280]){
   const c=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:false})
   const errors=[]
   let status='PASS'
   try{
    const url='https://example.invalid/'
    await c.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'"},body:html}):r.abort())
    await c.routeWebSocket('**/*',ws=>ws.close())
    const p=await c.newPage()
    p.setDefaultTimeout(2200)
    p.on('pageerror',e=>errors.push(e.name))
    await p.goto(url)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow')
    await inspect(p,id)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow after interaction')
    assert.equal(errors.length,0,'script error')
   }catch(e){status='FAIL '+e.message.split('\n')[0].replace(/[^ -~]/g,'').slice(0,100)}
   finally{await c.close()}
   rows.push({name,width,status});console.log(name,width,status)
  }
 }
 fs.writeFileSync(path.join(root,'browser-results.json'),JSON.stringify(rows,null,2))
}finally{await browser.close()}
