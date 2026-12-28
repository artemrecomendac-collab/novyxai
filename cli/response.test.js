import {arithmeticGuidance,streamLines,fileText,providerFailure,verifyReply,draftFile} from './response.js'
async function checkDraft(){
 if(arithmeticGuidance('Style a menu')||!arithmeticGuidance('Calculator')||!arithmeticGuidance('Калькулятор'))throw Error('arithmetic guidance')
 const check=v=>{if(!v)throw Error('draft check failed')}
 for(const [args,why] of [[['partial',true,false,'length'],'limit'],[['',true,false,'stop'],'empty'],[['partial',false,false,''],'interrupted'],[['partial',true,true,''],'limit']]){
  let reason
  try{verifyReply(...args)}catch(e){reason=e.cause}
  check(reason===why)
 }
 verifyReply('ok',false,false,'stop')
 verifyReply('ok',true,false,'')
 let calls=0
 const h={call:async(s,data,draft)=>{check(draft&&data.target==='index.html');if(++calls===1)verifyReply('x',true,true,'length');return 'ok'},log:()=>{},yes:async()=>true,normalize:s=>s,bytes:s=>s.length}
 check(await draftFile(h,{target:'index.html'})==='ok'&&calls===2)
 calls=0;h.yes=async()=>false
 let refused=false
 try{await draftFile(h,{target:'index.html'})}catch{refused=true}
 check(refused&&calls===1)
 return 'PASS: completion, truncation, empty, partial, retry and cancellation'
}
console.log(await checkDraft())
async function verify(){
 let count=0
 const same=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Failed case '+(count+1));count++}
 const fail=fn=>{let threw=false;try{fn()}catch{threw=true}same(threw,true)}
 const get=async chunks=>{const result=[];for await(const line of streamLines(chunks))result.push(line);return result}
 same(await get(['data: {"x":1}\r','\n\r\nda','ta: [DONE]']),['data: {"x":1}','','data: [DONE]'])
 same(await get(['{"done":','true}']),['{"done":true}'])
 same(await get(['ok\n']),['ok'])
 same(await get([]),[])
 same(fileText('if x:\n\tprint(x)','if x:\r\n\tpass\r\n'),'if x:\r\n\tprint(x)\r\n')
 same(fileText('```python\r\nprint(42)\r\n```',null),'print(42)')
 same(fileText('abc','\ufeffold\n'),'\ufeffabc\n')
 same(fileText('a\tb\n',null),'a\tb\n')
 fail(()=>fileText('\u001b[31mtext',null))
 fail(()=>fileText('\t\n',null))
 fail(()=>fileText('```js\npartial',null))
 fail(()=>fileText('invalid\rhidden',null))
 fail(()=>providerFailure({error:{code:429}}))
 fail(()=>providerFailure({choices:[{finish_reason:'error'}]}))
 fail(()=>providerFailure({choices:[{finish_reason:'content_filter'}]}))
 same(providerFailure({choices:[{finish_reason:'stop'}]}),undefined)
 return 'PASS: '+count+' response checks'
}
console.log(await verify())
import {unwrapDraft} from './response.js'
import {strict as verifyWrapper} from 'node:assert'
{
 const files={'add.mjs':'export function add(a, b) { return a + b; }\n','square.mjs':'export function square(x) { return x * x; }\n'}
 const list=Object.entries(files).map(([path,content])=>({path,content}))
 verifyWrapper.equal(unwrapDraft('add.mjs',JSON.stringify({files:list})),files['add.mjs'])
 verifyWrapper.equal(unwrapDraft('square.mjs',JSON.stringify(files)),files['square.mjs'])
 verifyWrapper.throws(()=>unwrapDraft('wrong.mjs',JSON.stringify(files)))
 verifyWrapper.throws(()=>unwrapDraft('add.mjs',JSON.stringify({files:[...list,list[0]]})))
 verifyWrapper.equal(unwrapDraft('data.json',JSON.stringify(files)),JSON.stringify(files))
}
