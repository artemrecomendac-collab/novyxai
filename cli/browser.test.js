import fs from 'node:fs'
import assert from 'node:assert/strict'
import {checkSite} from './browser.js'

const dir=fs.mkdtempSync('novyx-browser-')
const html=dir+'/index.html'
const js=dir+'/app.js'
try{
 fs.writeFileSync(html,'<!doctype html><meta name="viewport" content="width=device-width"><body><script src="app.js"></script>')
 const store='document.body.innerHTML="<button id=add>Add</button><output id=cart>0</output>";'
 const checks=[{name:'Cart',steps:[{action:'click',selector:'#add'},{action:'text',selector:'#cart',value:'1'}]}]
 // A disappearing remove button is not proof of a working cart. Check the
 // computed total after removing the product on both viewport sizes.
 const cartTest=[{name:'Cart',steps:[...checks[0].steps,
  {action:'text',selector:'#total',value:'10'},
  {action:'click',selector:'#remove'},
  {action:'text',selector:'#total',value:'7'}
 ]}]
 fs.writeFileSync(js,store+`
 document.body.insertAdjacentHTML('beforeend','<output id="total">7</output><button id="remove">Remove</button>');
 const total=document.querySelector('#total')
 document.querySelector('#add').addEventListener('click',()=>{
  document.querySelector('#cart').textContent='1'
  total.textContent=String(Number(total.textContent)+3)
 })
 document.querySelector('#remove').addEventListener('click',()=>total.textContent=String(Number(total.textContent)-3))
 `)
 const good=await checkSite(html,AbortSignal.timeout(35000),undefined,cartTest,true)
 assert.ok(good.ok,good.log)
 assert(!good.incomplete)
 assert.deepEqual(good.screenshots.map(s=>s.width),[1280,390])
 assert.ok(good.screenshots.every(s=>s.data.startsWith('/9j/')&&s.data.length<=409600))
 fs.writeFileSync(js,`document.body.innerHTML='<input id="query"><output id="result">2</output>';
 if(innerWidth>600)document.querySelector('#query').oninput=()=>document.querySelector('#result').textContent='1';
 else document.querySelector('#result').textContent='1'`)
 const search=[{name:'Search',steps:[{action:'fill',selector:'#query',value:'book'},{action:'value',selector:'#query',value:'book'},{action:'text',selector:'#result',value:'1'}]}]
 const partial=await checkSite(html,AbortSignal.timeout(35000),undefined,search)
 assert.equal(partial.incomplete,true,partial.log)
 assert.match(partial.log,/390px/)
 assert.doesNotMatch(partial.log,/1280px/)
 fs.writeFileSync(js,`document.body.innerHTML='<button id="add" aria-controls="cart" aria-expanded="false">Add</button><div style="opacity:0;pointer-events:none"><output id="cart">1</output></div>';
 document.querySelector("#add").onclick=e=>e.target.setAttribute("aria-expanded","true")`)
 const invisible=await checkSite(html,AbortSignal.timeout(35000),undefined,checks)
 assert.equal(invisible.ok,false)
 assert.match(invisible.log,/Expanded panel: transparent element or parent/)
 fs.writeFileSync(js,store+`
 document.querySelector('#add').onclick=()=>{
  document.querySelector('#cart').textContent='1'
  document.body.insertAdjacentHTML('beforeend','<button style="width:46px;overflow:hidden;white-space:nowrap">Proceed to checkout</button>')
 }`)
 const clipped=await checkSite(html,AbortSignal.timeout(35000),undefined,checks)
 assert.equal(clipped.ok,false,clipped.log)
 assert.match(clipped.log,/after Cart .*clipped label/)
 fs.writeFileSync(js,store)
 const inert=await checkSite(html,AbortSignal.timeout(35000),undefined,checks)
 assert.equal(inert.ok,false)
 assert.match(inert.log,/Cart step 2/)
 fs.writeFileSync(js,'document.body.innerHTML="<div style=width:650px>Novyx</div>";throw Error("fixture-error")')
 const bad=await checkSite(html,AbortSignal.timeout(35000))
 assert.equal(bad.unavailable,undefined,bad.log)
 assert.equal(bad.ok,false)
 assert.match(bad.log,/390px/)
 assert.match(bad.log,/fixture-error/)
 fs.writeFileSync(js,`document.body.innerHTML='<input id="key"><output id="echo">Ready</output>';
 document.querySelector('#key').onkeydown=e=>document.querySelector('#echo').textContent+=e.key`)
 const sequence=['1','/','0','.','5','+','2','Enter']
 const keyboard=await checkSite(html,AbortSignal.timeout(35000),undefined,[{name:'Keys',steps:[
  ...sequence.map(value=>({action:'press',selector:'#key',value})),
  {action:'text',selector:'#echo',value:'Ready'+sequence.join('')}
 ]}])
 assert.ok(keyboard.ok&&!keyboard.incomplete,keyboard.log)
 console.log('PASS browser: rendering, overflow, script errors, inert cart, mobile search and arithmetic keys')
}finally{
 fs.rmSync(html,{force:true})
 fs.rmSync(js,{force:true})
 fs.rmdirSync(dir)
}
