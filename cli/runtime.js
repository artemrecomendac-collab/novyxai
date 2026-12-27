import {checkSite,startBrowser} from './browser.js'
import {pricing} from './pricing.js'
import {createMcp} from './mcp.js'
export function runtime({limits,lang,yes,info,status,withSignal,driver}){
 const mcp=createMcp({lang,yes,info}),prices=pricing(limits)
 const cfg={repairs:2,review:false,browser:true,visual:false,reviewer:''}
 let reviewerProvider
 let lastSuite
 const msg=(en,ru)=>lang()==='ru'?ru:en
 async function check(name,auto=false,checks=[],confirm=yes,prepare){
  if(auto)lastSuite=checks.length?{name,checks}:undefined
  else if(lastSuite?.name===name)checks=lastSuite.checks
  if(auto&&!cfg.browser)return
  const showSteps=()=>{for(const test of checks)info('Tester · '+test.name+' · '+test.steps.map(s=>s.action+' '+s.selector+(s.value===undefined?'':' '+JSON.stringify(s.value))).join(' → '))}
  if(!prepare)showSteps()
  if(!await confirm(msg('Run local page scripts in an isolated browser for desktop and mobile checks? ','Проверить страницу в изолированном браузере на двух размерах экрана? ')+name))return
  let browser,result
  try{
   if(auto&&prepare){
    // Do not spend a Tester call if scripts were declined or no browser starts.
    status('Tester',name)
    try{browser=await withSignal(signal=>startBrowser(signal,lang(),driver))}
    catch(e){
     if(e.name==='AbortError')throw e
     const log=msg('Browser unavailable. Skipped test generation. ','Браузер недоступен. Генерация тестов пропущена. ')+String(e.message).split('\n')[0].slice(0,280)
     info('Tester · '+log)
     return {ok:false,unavailable:true,log}
    }
    checks=await prepare()
    lastSuite=checks.length?{name,checks}:undefined
    showSteps()
   }
   status('Tester',name)
   result=await withSignal(signal=>checkSite(name,signal,driver,checks,auto&&cfg.visual,lang(),browser))
  }finally{
   if(browser?.isConnected?.())await browser.close().catch(()=>{})
  }
  for(const item of result.visual||[]){
   info('Visual · '+item.width+'px · '+item.inspected+msg(' controls inspected',' элементов проверено'))
   for(const issue of item.notes)info('Visual ? '+issue)
  }
  info('Tester · '+result.log)
  return result
 }
 return {cfg,check,close:mcp.close,
  async before(cmd,arg,p,id,route){
   if(reviewerProvider&&reviewerProvider!==p){
    cfg.reviewer=''
    reviewerProvider=undefined
   }
   if(cmd==='/reviewer'){
    if(arg==='off')cfg.reviewer=''
    else if(arg){
     if(!/^[\w][\w./:+-]{0,159}$/.test(arg))throw Error('/reviewer MODEL_ID | off')
     cfg.reviewer=arg
     reviewerProvider=p
     cfg.review=true
    }
    info('Reviewer · '+p+' / '+(cfg.reviewer||msg('task model','модель задачи'))+' · /review '+(cfg.review?'on':'off'))
    return true
   }
   if(cmd==='/mcp'){await withSignal(signal=>mcp.command(arg,signal));return true}
   if(cmd==='/check'){await check(arg||'index.html');return true}
   if(cmd==='/roles'){
    info('Reviewer · '+(cfg.reviewer||msg('task model','модель задачи'))+' · /visual '+(cfg.visual?'on':'off'))
    info(msg('Architect → Developer / Designer → Reviewer (opt-in) → Tester','Architect → Developer / Designer → Reviewer (по желанию) → Tester'))
    info('/repair '+cfg.repairs+' · /review '+(cfg.review?'on':'off')+' · /browser '+(cfg.browser?'on':'off'))
    return true
   }
   if(cmd==='/review'||cmd==='/browser'||cmd==='/visual'){
    if(arg&&!['on','off'].includes(arg))throw Error(cmd+' on | off')
    if(arg)cfg[cmd.slice(1)]=arg==='on'
    info(cmd+' · '+(cfg[cmd.slice(1)]?'ON':'OFF'));return true
   }
   if(cmd==='/repair'){
    if(arg&&!/^[0-5]$/.test(arg))throw Error('/repair 0–5')
    if(arg)cfg.repairs=Number(arg)
    info('/repair · '+cfg.repairs);return true
   }
   if(cmd==='/rate'&&arg!=='auto'){info(prices.rate(p,id,arg));return true}
   if(cmd==='/rate'){
    if(p!=='openrouter')info(msg('Automatic pricing: OpenRouter only. Use /rate IN OUT.','Автотарифы доступны для OpenRouter. Используй /rate IN OUT.'))
    else for(const line of await prices.refresh(p,[id,route],true))info(line)
    return true
   }
   if(p==='openrouter'&&(!cmd.startsWith('/')||['/agent','/continue','/edit','/ask','/compare','/launch'].includes(cmd))){
    const ids=[id,route,cfg.reviewer,cmd==='/compare'?arg.split('|')[0].trim():'']
    for(const line of await prices.refresh(p,ids))if(!seen.has(line)){info(line);seen.add(line)}
   }
   return false
  }
 }
}
const seen=new Set()
