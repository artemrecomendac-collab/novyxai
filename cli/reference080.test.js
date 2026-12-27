import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {payload} from './api.js'
import {reference} from './reference.js'
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a04kAAAAASUVORK5CYII='
const webp='UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
for(const [data,type] of [[png,'image/png'],[webp,'image/webp']]){
 const messages=[{role:'user',content:'Test',images:[data]}]
 assert.equal(payload('gemini','x',messages).contents[0].parts[1].inlineData.mimeType,type)
 assert.equal(payload('anthropic','x',messages).messages[0].content[0].source.media_type,type)
 for(const p of ['openrouter','openai'])assert.equal(payload(p,'x',messages).messages[0].content[1].image_url.url,'data:'+type+';base64,'+data)
 assert.equal(payload('ollama','x',messages).messages[0].images[0],data)
}
const dir=fs.mkdtempSync('novyx-image-')
const root=path.resolve(dir)
const cli=fileURLToPath(new URL('./dist/novyxai.js',import.meta.url))
function stub(){
 let n=0
 globalThis.fetch=async(url,options)=>{
  const {contents,systemInstruction}=JSON.parse(options.body)
  const parts=contents[0].parts
  const img=parts[1]?.inlineData
  const kind=systemInstruction.parts[0].text
  const plan=kind.includes('Novyx Architect')
  console.log('TestCall',++n,img?.mimeType||'text',plan?'plan':'other')
  const text=plan?JSON.stringify({plan:'Make the heading navy.',read:[],write:['index.html'],test:'none'}):
    img?'description':JSON.parse(parts[0].text).target?'<main>Hi</main>':JSON.stringify({edits:[{search:'Hi',replace:'Hello'}]})
  return new Response('data: '+JSON.stringify({candidates:[{content:{parts:[{text}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:5,candidatesTokenCount:2}})+'\n\n')
 }
}
try{
 fs.writeFileSync(dir+'/sample one.png',Buffer.from(png,'base64'))
 assert.equal(reference(dir+'/sample one.png | Inspect','gemini','en').data,png)
 fs.writeFileSync(dir+'/wrong.jpg',Buffer.from(png,'base64'))
 fs.writeFileSync(dir+'/large.png',Buffer.alloc(2097153))
 for(const p of ['../other.png','https://example.invalid/one.png','bad.txt',dir+'/wrong.jpg',dir+'/large.png'])
  assert.throws(()=>reference(p+' | question','gemini','en'))
 assert.throws(()=>reference(dir+'/sample one.png | x','groq','en'))
 fs.mkdirSync(dir+'/.novyxai')
 fs.writeFileSync(dir+'/.novyxai/preferences.json',JSON.stringify({model:'test',provider:'gemini',lang:'en'}))
 const input=['/browser off','/image sample one.png | refuse','no','/design sample one.png | refuse','no','/image sample one.png | describe','yes','/history','/design sample one.png | make a website','yes','yes','yes','yes','no','/edit index.html | change wording','yes','yes','/exit',''].join('\n')
 const preload='data:text/javascript;base64,'+Buffer.from('('+stub.toString()+')()').toString('base64')
 const r=spawnSync(process.execPath,['--import',preload,cli,'--plain'],{cwd:root,env:{GEMINI_API_KEY:'test-only',HOME:root,USERPROFILE:root,PATH:process.env.PATH,SystemRoot:process.env.SystemRoot},windowsHide:true,input,encoding:'utf8',timeout:15000})
 assert.equal(r.status,0,r.stderr)
 assert.deepEqual(r.stdout.match(/TestCall \d+ \S+ \w+/g),['TestCall 1 image/png other','TestCall 2 image/png plan','TestCall 3 text other','TestCall 4 text other'],r.stdout)
 assert.match(r.stdout,/No messages yet/)
 assert.ok(!r.stdout.includes(png))
 assert.equal(fs.readFileSync(dir+'/index.html','utf8').trim(),'<main>Hello</main>')
 console.log('PASS: local image constraints, five providers, refusal, no chat retention, Architect only, patch via CLI')
}finally{fs.rmSync(root,{recursive:true,force:true})}
