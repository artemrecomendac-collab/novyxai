import {checkSite} from './browser.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir=fs.mkdtempSync('ab-')
fs.writeFileSync(dir+'/index.html','<main>Demo</main>')
function driver(){
 return {launch:async()=>({async close(){},async newContext(){
  const values=new Map()
  return {close(){},route(){},routeWebSocket(){},newPage:async()=>({
   on(){},goto(){},setViewportSize(){},waitForTimeout(){},evaluate(){return {empty:false,overflow:false}},
   locator(key){return {waitFor(){},scrollIntoViewIfNeeded(){},evaluate(){return ''},count(){return 1},
    fill(x){values.set(key,x)},click(){},press(){},selectOption(o){values.set(key,o.value)},
    inputValue(){return values.get(key)},innerText(){return '0'},isVisible(){return !key.includes('error')},
    evaluateAll(fn){return fn([])}}}
  })}
 }})}
}
const cases=[
 ['calculator',[['click','#clear'],['text','#display','0']]],
 ['tasks',[['fill','#task','read'],['value','#task','read']]],
 ['shop',[['fill','#query','pen'],['count','.items',0]]],
 ['dashboard',[['select','#month','Jan'],['value','#month','Jan']]],
 ['bugfix',[['click','#open'],['visible','#panel']]],
 ['submit',[['press','#name','Enter'],['hidden','#error']]]
]
try{
 for(const [name,rows] of cases){
  const checks=[{name,steps:rows.map(([action,selector,value])=>({action,selector,value}))}]
  const test=async fn=>fn(dir+'/index.html',AbortSignal.timeout(3000),driver(),checks)
  const next=await test(checkSite)
  assert.equal(next.incomplete,true,name+' '+next.log)
  assert.equal(next.ok,true,name+' '+next.log)
  console.log('PASS unconfirmed effect',name)
 }
}finally{fs.unlinkSync(dir+'/index.html');fs.rmdirSync(dir)}
