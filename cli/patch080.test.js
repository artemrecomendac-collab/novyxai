import assert from 'node:assert/strict'
import {applyEdits,draftFile,fileText,patchPrompt} from './response.js'

const edits=(...pairs)=>JSON.stringify({edits:pairs.map(([search,replace])=>({search,replace}))})
const source='\ufeffconst price = 3;\r\n// unchanged\r\nconst qty = 1;\r\n'
const update=edits(['qty = 1','qty = 2'],['price = 3','price = 7'])
const expected='\ufeffconst price = 7;\r\n// unchanged\r\nconst qty = 2;\r\n'
assert.equal(applyEdits(source,update),expected)
assert.equal(applyEdits(source,'\x60\x60\x60json\r\n'+update+'\r\n\x60\x60\x60'),expected)
assert.equal(applyEdits(source,edits(['// unchanged\n',''])),source.replace('// unchanged\r\n',''))
assert.equal(applyEdits(source,edits(['price = 3;','price = 2;\n// line'])),source.replace('3;','2;\r\n// line'))
assert.equal(applyEdits('one two',edits(['one','two'],['two','three'])),'two three')
assert.equal(applyEdits('hello there',edits(['there','$& $$ $1'])),'hello $& $$ $1')
assert.equal(applyEdits('{"x":1}',edits(['"x":1','"y":2'])),'{"y":2}')
assert.equal(applyEdits('hello\n世界',edits(['hello','Привет'])),'Привет\n世界')
assert.equal(applyEdits(source,edits()),source)
assert.equal(applyEdits(source,source),source)
assert.equal(applyEdits('A\r\nB\nC',edits(['B','Δ'])),'A\r\nΔ\nC')

for(const bad of [
 'not a patch','{"edits":[','{"edits":[],"path":"other.js"}','{"edits":[{"search":"qty","replace":42}]}',
 '{"edits":[],"edits":[]}','{"edits":[{"search":"price","search":"qty","replace":"bad"}]}',
 '{"edits":[{"search":"qty","replace":"x","path":"other.js"}]}',edits(['const','only one']),
 edits(['price','changed'],['new target','absent']),edits(['','insertion']),edits(['  ','blank']),
 edits(['price','inserted'],['inserted','cascade']),edits(['price = 3','x'],['price','overlap']),
 edits(['price','\0']),edits(['price','\u202e']),edits(['price','\ud800']),edits(['price','💾'.repeat(12000)]),
 edits([source.slice(1),'']),JSON.stringify({edits:Array(33).fill({search:'price',replace:'x'})})
])assert.throws(()=>applyEdits(source,bad),{cause:'invalidPatch'})
assert.throws(()=>applyEdits('aaa',edits(['aa','x'])),/not unique/)

const h={patch:true,normalize:fileText,bytes:Buffer.byteLength,log:()=>{},yes:async()=>false}
for(const current of [null,'','\n']){
 const result=await draftFile({...h,call:async system=>{
  assert.ok(!system.includes(patchPrompt))
  return 'const price = 7;'
 }},{current,target:'price.js'})
 assert.equal(result.trim(),'const price = 7;')
}
const input={current:source,target:'price.js'}
let attempts=0,asks=0
const result=await draftFile({...h,yes:async()=>{asks++;return true},call:async(system,data)=>{
 assert.ok(system.includes(patchPrompt))
 assert.equal(data.current,source)
 if(!attempts++)return edits(['price','changed'],['unknown','x'])
 assert.match(system,/does not match/)
 return update
}},input)
assert.equal(result,expected)
assert.equal(attempts,2)
assert.equal(asks,1)
let calls=0
await assert.rejects(draftFile({...h,call:async()=>{calls++;return 'partial code'}},input))
assert.equal(calls,1)
await assert.rejects(draftFile({...h,call:async()=>edits(['<p>x</p>','index.html']),strictPage:true},{current:'<p>x</p>',target:'index.html'}))
assert.equal(await draftFile({...h,patch:false,call:async()=> 'const price = 4;'},input),'\ufeffconst price = 4;\r\n')
console.log('PASS: exact edits, untouched content, format preservation, malformed and ambiguous patches, atomic retry, consent and full-file compatibility')
