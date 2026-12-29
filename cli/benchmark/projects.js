import {startBrowser} from '../browser.js'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

const root=path.resolve(process.argv[2])
const mime={'index.html':'text/html','style.css':'text/css','data.js':'application/javascript','app.js':'application/javascript'}
const fixtures=['ash','pine','oak','elm'].map(id=>{
 const {files}=JSON.parse(fs.readFileSync(path.join(root,id,'out.json'),'utf8'))
 assert.deepEqual(Object.keys(files).sort(),Object.keys(mime).sort(),id+' file list')
 return {id,files,shop:id==='ash'||id==='pine'}
})
const browser=await startBrowser(AbortSignal.timeout(35000))
const results=[]
try{
 for(const {id,files,shop} of fixtures)for(const width of [390,1280]){
  const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:false})
  const row={id,width,passed:[],errors:[]}
  results.push(row)
  try{
   const url='https://bench.invalid/'
   const seen=new Set()
   await ctx.route('**/*',route=>{
    const u=new URL(route.request().url())
    const name=u.pathname.slice(1)||'index.html'
    if(u.origin+'/'!==url||!Object.hasOwn(mime,name))return route.abort()
    seen.add(name)
    return route.fulfill({contentType:mime[name]+'; charset=utf-8',body:files[name],headers:{'Content-Security-Policy':"default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src data:; form-action 'none'; base-uri 'none'"}})
   })
   await ctx.routeWebSocket('**/*',ws=>ws.close())
   const p=await ctx.newPage()
   p.setDefaultTimeout(2500)
   p.on('pageerror',e=>row.errors.push(e.name))
   await p.goto(url)
   const el=s=>p.locator(s)
   const count=async(s,n)=>assert.equal(await el(s+':visible').count(),n,s+' count')
   const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow')
   const total=async n=>{
    await el('#total').waitFor({state:'visible'})
    const text=await el('#total').innerText()
    assert.equal(Number(text.match(/-?\d+(?:\.\d+)?/)?.[0]??NaN),n,'total '+n)
    await fits()
   }
   const click=s=>el(s).click()
   assert.equal(seen.size,4,'all assets loaded')
   await fits()
   row.passed.push('assets+layout')
   if(shop){
    const add=title=>el('.product').filter({hasText:title}).locator('.add').click()
    await count('.product',3)
    await add('Pen');await add('Pen');await count('.line',1);await total(6)
    row.passed.push('group')
    await el('#query').fill('Book')
    await p.waitForTimeout(300)
    await count('.product',1);await total(6)
    await click('.plus');await total(9);await click('.minus');await total(6)
    row.passed.push('search+quantity')
    await add('Book');await total(13);await count('.line',2)
    await p.reload();await total(13);await count('.line',2)
    row.passed.push('persistence')
    await el('.line').filter({hasText:'Book'}).locator('.remove').click()
    await total(6);await click('.minus');await click('.minus');await total(0);await count('.line',0)
    row.passed.push('remove+zero')
    await el('#query').fill('');await add('Bag');await total(20)
    await click('#clear');await p.reload();await total(0);await count('.line',0)
    row.passed.push('clear')
   }else{
    const month=async(m,n,sum)=>{
     await el('#month').selectOption(m);await count('tbody tr',n);await total(sum)
    }
    await month('Jan',2,20);await month('Feb',1,35);await month('Mar',0,0)
    row.passed.push('months')
    const save=async v=>{await el('#amount').fill(v);await click('#save')}
    for(const v of ['','0','-7']){
     await save(v);await el('#error').waitFor({state:'visible'})
     assert((await el('#error').innerText()).trim(),'error text')
     await count('tbody tr',0);await total(0)
    }
    row.passed.push('validation')
    await save('2.75');await total(2.75);await count('tbody tr',1)
    row.passed.push('decimal')
    await p.reload();await month('Jan',2,20);await month('Mar',1,2.75)
    row.passed.push('persistence')
    await click('.delete');await p.reload();await month('Mar',0,0);await month('Feb',1,35)
    row.passed.push('delete+isolation')
   }
  }catch(e){row.errors.push(e.message.split('\n')[0].replace(/[^ -~]/g,'').slice(0,120))}
  finally{await ctx.close()}
  console.log(id,width,row.errors.length?'FAIL '+row.errors.join(', '):'PASS',row.passed.length)
 }
 fs.writeFileSync(path.join(root,'results.json'),JSON.stringify(results,null,2))
 if(results.some(row=>row.errors.length))process.exitCode=1
}finally{await browser.close()}
