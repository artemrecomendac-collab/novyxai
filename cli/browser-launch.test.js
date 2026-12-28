import assert from 'node:assert/strict'
import fs from 'node:fs'
import {checkSite,startBrowser} from './browser.js'
import {runtime} from './runtime.js'

const dir=fs.mkdtempSync('novyx-launch-')
const file=dir+'/index.html'
const signal=AbortSignal.timeout(10000)
const crash='browserType.launch: Target page, context or browser has been closed\n[err] crash server failed to launch, self-terminating\nC:\\Users\\Example\\private'
try{
 fs.writeFileSync(file,'<main>test</main>')
 const attempts=[],widths=[]
 let closed=false
 const driver={
  executablePath:()=>process.execPath,
  async launch(options){
   attempts.push(options)
   if(!options.executablePath)throw Error("Executable doesn't exist at /private")
   return {
    async newContext(opts){
     assert.equal(opts.serviceWorkers,'block')
     assert.equal(opts.acceptDownloads,false)
     widths.push(opts.viewport.width)
     return {
      route(){},routeWebSocket(){},close(){},
      newPage(){return {on(){},goto(){},setViewportSize(){},waitForTimeout(){},evaluate(){return {empty:false,overflow:false}}}}
     }
    },
    async close(){closed=true}
   }
  }
 }
 const result=await checkSite(file,signal,driver)
 assert.ok(result.ok,result.log)
 assert.equal(result.incomplete,true)
 assert.deepEqual(widths,[1280,390])
 assert.ok(closed)
 assert.deepEqual(attempts.map(opt=>opt.executablePath),[undefined,process.execPath])
 for(const options of attempts){
  assert.equal(options.chromiumSandbox,true)
  assert.equal(options.headless,true)
  assert.equal(options.args,undefined)
  assert.equal(Object.keys(options.env).some(k=>/token|key|secret|password/i.test(k)),false)
 }
 const broken={launch:async()=>{throw Error(crash)}}
 const events=[]
 function engine(label,works){
  return {browserType:()=>label,close:async()=>events.push(label+' closed'),
   async newContext(opts){
    assert.equal(opts.offline,true)
    assert.equal(opts.serviceWorkers,'block')
    return {async close(){events.push(label+' context closed')},async newPage(){
     return {setContent(html){assert.match(html,/button/)},click(){events.push(label+' click')},textContent(){return works?'42':'test'}}
    }}
   }}
 }
 let first=true
 const fallback=await startBrowser(signal,'en',{
  chromium:{async launch(){if(!first)throw Error(crash);first=false;return engine('chromium',false)}},
  firefox:{executablePath:()=>process.execPath,async launch(opts){
   assert.equal(opts.headless,true)
   assert.equal(opts.chromiumSandbox,undefined)
   return engine('firefox',true)
  }}
 })
 assert.deepEqual(events,['chromium click','chromium context closed','chromium closed','firefox click','firefox context closed'])
 await fallback.close()
 let generated=0
 const host=driver=>runtime({driver,lang:()=> 'en',yes:async()=>false,status:()=>{},info:()=>{},withSignal:fn=>fn(signal)})
 const prepare=async()=>{generated++;return []}
 assert.equal(await host(driver).check(file,true,[],()=>false,prepare),undefined)
 assert.equal((await host(broken).check(file,true,[],()=>true,prepare)).unavailable,true)
 assert.equal(generated,0)
 assert.equal((await host(driver).check(file,true,[],()=>true,prepare)).incomplete,true)
 assert.equal(generated,1)
 let released=false
 const pending=host({launch:async()=>({isConnected:()=>true,close:async()=>{released=true}})})
 await assert.rejects(pending.check(file,true,[],()=>true,async()=>{throw Error('limit')}),/limit/)
 assert.equal(released,true)
 for(const lang of ['en','ru']){
  const failed=await checkSite(file,signal,broken,[],false,lang)
  assert.equal(failed.ok,false)
  assert.equal(failed.unavailable,true)
  assert.match(failed.log,/Crashpad/)
  assert.match(failed.log,lang==='ru'?/Повторите \/check/:/Retry \/check/)
  assert.doesNotMatch(failed.log,/private|Users/)
 }
 let count=0
 const cancel=new AbortController()
 await assert.rejects(checkSite(file,cancel.signal,{...driver,launch:async()=>{
  count++
  cancel.abort()
  throw Error(crash)
 }}),{name:'AbortError'})
 assert.equal(count,1)
 console.log('PASS browser launch mocks: sandboxed fallback, both widths, cancellation, EN/RU diagnostics')
}finally{
 fs.rmSync(file,{force:true})
 fs.rmdirSync(dir)
}
