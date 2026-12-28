import {createRequire} from 'node:module'
import {visualAudit} from './studio.js'
import fs from 'node:fs'
import path from 'node:path'
import {normalizeScenarios,runScenario} from './scenarios.js'
import {file,clean} from './core.ts'

const types={html:'text/html',htm:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',woff:'font/woff',woff2:'font/woff2',ico:'image/x-icon',json:'application/json'}
const origin='https://novyx.invalid'
export function localAsset(url,base){
 const u=new URL(url)
 if(u.origin!==origin)return null
 const rel=decodeURIComponent(u.pathname.slice(1))
 const ext=path.extname(rel).slice(1).toLowerCase()
 if(rel.split('/').includes('..')||!Object.hasOwn(types,ext)||/\\|node_modules|credential|secret|password|token|config\.json|package.*\.json/i.test(rel))return null
 try{
  const f=file(path.posix.join(base,rel)),s=fs.lstatSync(f)
  if(!s.isFile()||s.nlink!==1||s.size>8e6)return null
  return {body:fs.readFileSync(f),contentType:types[ext],headers:{'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"}}
 }catch{return null}
}
// Prefer the headless shell matching playwright-core. A full Playwright Chromium
// install can exist without that shell. System browsers are independent fallbacks.
function browserCandidates(chromium){
 const candidates=[['Chromium Headless',undefined]]
 const add=(label,p)=>{
  if(p&&path.isAbsolute(p)&&fs.existsSync(p)&&!candidates.some(([id])=>id===label))
   candidates.push([label,p])
 }
 add('Chromium',chromium.executablePath?.())
 if(process.platform==='win32'){
  for(const root of [process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean)){
   add('Edge',path.join(root,'Microsoft/Edge/Application/msedge.exe'))
   add('Chrome',path.join(root,'Google/Chrome/Application/chrome.exe'))
  }
 }else if(process.platform==='darwin'){
  add('Chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
  add('Edge','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge')
 }else{
  add('Chrome','/usr/bin/google-chrome')
  add('System Chromium','/usr/bin/chromium')
  add('System Chromium','/usr/bin/chromium-browser')
 }
 return candidates
}

// Chromium logs can contain profile paths and complete launch arguments.
// Keep only the cause, including useful diagnostics below the first line.
function launchFailure(error,ru){
 const message=String(error?.message||'')
 if(/crash server failed|crashpad.*(?:TransactNamedPipe|registration_protocol_win)/i.test(message))
  return ru?'сбой связи Crashpad':'Crashpad IPC failed'
 if(/Executable doesn't exist|ENOENT|not found at/i.test(message))
  return ru?'не установлен':'not installed'
 if(/EPERM|EACCES|access is denied/i.test(message))return ru?'доступ запрещён':'access denied'
 if(/timeout|timed out/i.test(message))return ru?'тайм-аут':'timeout'
 return ru?'не запустился':'launch failed'
}

async function probe(browser,signal){
 const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:false,offline:true})
 try{
  signal.throwIfAborted()
  const page=await context.newPage()
  await page.setContent('<button onclick="this.textContent=42">test</button>',{timeout:2500})
  await page.click('button',{timeout:2500})
  if(await page.textContent('button',{timeout:1200})!=='42')throw Error('Renderer check failed')
 }finally{await context.close()}
}

async function launchBrowser(chromium,signal,ru,firefox){
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(HOME|PATH|SYSTEMROOT|USERPROFILE|LOCALAPPDATA|APPDATA|TEMP|TMP|TMPDIR|LANG|WINDIR|PROGRAMFILES|PROGRAMFILES\(X86\)|PROGRAMDATA|COMSPEC)$/i.test(k)))
 const failures=[]
 const candidates=browserCandidates(chromium)
 // Only use the matching Playwright Firefox build. Stock Firefox lacks its protocol.
 if(firefox && fs.existsSync(firefox.executablePath()))candidates.push(['Firefox',undefined,firefox])
 for(const [name,executablePath,alternative] of candidates){
  signal.throwIfAborted()
  let browser
  try{
   const common={headless:true,timeout:6500,env}
   browser=alternative?await alternative.launch(common):await chromium.launch({...common,chromiumSandbox:true,executablePath})
   signal.throwIfAborted()
   if(browser.browserType)await probe(browser,signal)
   signal.throwIfAborted()
   return browser
  }catch(error){
   if(browser)await browser.close().catch(()=>{})
   signal.throwIfAborted()
   failures.push(name+' — '+(browser?(ru?'сбой теста кнопки':'button probe failed'):launchFailure(error,ru)))
  }
 }
 const hint=failures.some(x=>x.includes('Crashpad'))
  ?(ru?'Повторите /check в обычном терминале Windows.':'Retry /check from a regular Windows terminal.')
  :(ru?'Проверьте установку Chromium, Edge или Chrome и повторите /check.':'Check your Chromium, Edge or Chrome installation and retry /check.')
 throw Error(failures.join(' · ')+'. '+hint)
}

export async function startBrowser(signal,lang='en',driver){
 const engines=driver?(driver.chromium?driver:{chromium:driver}):createRequire(import.meta.url)('playwright-core')
 return launchBrowser(engines.chromium,signal,lang==='ru',engines.firefox)
}

export async function checkSite(name,outerSignal,driver,scenarios=[],capture=false,lang='en',readyBrowser){
 const signal=AbortSignal.any([outerSignal,AbortSignal.timeout(45000)])
 signal.throwIfAborted()
 try{scenarios=normalizeScenarios(scenarios)}
 catch(e){return {ok:false,incomplete:true,log:e.message}}
 name=name.replaceAll('\\','/')
 if(!/\.html?$/i.test(name)||!fs.statSync(file(name)).isFile())throw Error('Expected a local HTML page')
 let browser
 const stop=()=>browser?.close().catch(()=>{})
 try{
  signal.throwIfAborted()
  browser=readyBrowser||await startBrowser(signal,lang,driver)
  signal.throwIfAborted()
  signal.addEventListener('abort',stop,{once:true})
  const errors=new Set(),unconfirmed=new Set()
  const screenshots=[],visual=[]
  const fail=s=>{if(errors.size<12)errors.add(clean(s).slice(0,260))}
  const url=origin+'/'+encodeURIComponent(path.posix.basename(name))
  const checks=scenarios.length?scenarios:[null]
  for(const width of [1280,390])for(const scenario of checks){
   signal.throwIfAborted()
   const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:false,viewport:{width,height:820}})
   try{
    await context.route('**/*',route=>{
     const req=route.request()
     let resource
     try{if(req.method()==='GET')resource=localAsset(req.url(),path.posix.dirname(name))}catch{}
     if(resource)return route.fulfill(resource)
     if(req.url().startsWith(origin+'/')&&!req.url().endsWith('/favicon.ico'))fail('Missing local asset: '+req.url().split('?')[0].slice(origin.length))
     return route.abort()
    })
    await context.routeWebSocket('**/*',socket=>socket.close())
    const page=await context.newPage()
    page.on('pageerror',e=>fail(e.message))
    page.on('console',m=>{if(m.type()==='error'&&!/content security policy|failed to load resource/i.test(m.text()))fail(m.text())})
    await page.setViewportSize({width,height:820})
    await page.goto(url,{timeout:8000,waitUntil:'load'})
    await page.waitForTimeout(350)
    const layout=async()=>{
     const result=await page.evaluate(()=>{
      const text=document.body?.innerText.trim()
      const excess=document.documentElement.scrollWidth-innerWidth
      // A clipped decorative backdrop does not cause page-level scrolling.
      const rootOverflow=getComputedStyle(document.documentElement).overflowX
      const overflowX=rootOverflow==='visible'&&document.body?getComputedStyle(document.body).overflowX:rootOverflow
      return {
       empty:/^[\w.-]+\.html?$/i.test(text)||!text&&!document.querySelector('canvas,svg,img,video,input,textarea,select'),
       overflow:excess>2&&!['hidden','clip'].includes(overflowX),
       excess
      }
     })
     if(result.empty)fail('Empty page at '+width+'px')
     if(result.overflow)fail('Horizontal overflow at '+width+'px'+(result.excess?' by '+result.excess+'px. Check grid minimum widths and fixed-size content.':''))
    }
    await layout()
    if(scenario===checks[0]){
     const audit=await page.evaluate(visualAudit)
     if(Array.isArray(audit?.errors)){
      for(const issue of audit.errors)fail('Visual · '+width+'px '+issue)
      visual.push({width,...audit})
     }
    }
    // Capture only the initial catalog, before synthetic typing or navigation.
    // A missing image must not prevent functional tests from running.
    if(capture && scenario===checks[0] && page.url().split('#')[0]===url){
     try{
      const jpeg=await page.screenshot({type:'jpeg',quality:65,fullPage:false,timeout:3000})
      if(jpeg.length>0 && jpeg.length<=300*1024)screenshots.push({width,data:jpeg.toString('base64')})
     }catch{signal.throwIfAborted()}
    }
    if(scenario){
     try{
      const evidence=await runScenario(page,scenario,signal)
      if(!evidence.confirmed)unconfirmed.add(width+'px · '+scenario.name)
      await layout()
      const after=await page.evaluate(visualAudit)
      for(const issue of after?.errors||[])fail('Visual · '+width+'px after '+scenario.name+' · '+issue)
     }catch(e){
      signal.throwIfAborted()
      fail(width+'px: '+e.message)
     }
    }
   }finally{await context.close?.()}
  }
  signal.throwIfAborted()
  const images={...(capture?{screenshots}:{}),...(visual.length?{visual}:{})}
  if(errors.size)return {ok:false,log:[...errors].join('\n'),...images}
  if(unconfirmed.size)return {ok:true,incomplete:true,log:(lang==='ru'
   ?'Изменение после последнего действия не подтверждено. Проверьте результат, а не введённое значение. '
   :'No verified change after the last action. Check an outcome beyond input echo. ')+[...unconfirmed].join(', '),...images}
  if(!scenarios.length)return {ok:true,incomplete:true,log:'Desktop + mobile layout OK · interactions not checked',...images}
  return {ok:true,log:'Desktop + mobile · '+scenarios.length+' scenario(s) passed on both widths',...images}
 }catch(e){
  outerSignal.throwIfAborted()
  const reason=signal.aborted?(lang==='ru'?'истекли 45 с':'45 s time limit exceeded'):clean(e.message).split('\n')[0].slice(0,280)
  return {ok:false,unavailable:true,log:(lang==='ru'?'Проверка в браузере недоступна: ':'Browser check unavailable: ')+reason}
 }finally{signal.removeEventListener('abort',stop);await stop()}
}
