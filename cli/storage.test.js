import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {projectStorage} from './storage.js'

// Exercise atomic renames on the workspace volume, including Windows sandboxes.
const dir=fs.mkdtempSync(path.join(process.cwd(),'.novyx-storage-test-'))
try{
 const project='my-project'
 const key=createHash('sha256').update(project).digest('hex')
 const note=path.join(dir,key+'.note')
 const file=path.join(dir,key+'.checkpoints.json')
 const store=projectStorage(dir,project)
 const other=projectStorage(dir,'other')
 fs.writeFileSync(note,'Old note')
 store.addNote('Keep tests')
 assert.equal(store.getNote(),'Old note\nKeep tests')
 assert.equal(other.getNote(),'')
 assert.throws(()=>store.addNote('api_key=example'))
 assert.throws(()=>store.setNote('line\nbreak'))
 assert.throws(()=>store.setNote('x'.repeat(501)))
 store.setNote('One')
 for(let i=1;i<10;i++)store.addNote(String(i))
 assert.throws(()=>store.addNote('eleven'))
 assert.equal(store.getNote().split('\n').length,10)
 store.clearNotes()
 assert.equal(store.getNote(),'')
 const files=new Map()
 const io={
  read:name=>files.get(name)??null,
  write(name,before,after){
   assert.equal(this.read(name),before)
   if(name==='fail.js')throw Error('write failed')
   if(after===null)files.delete(name)
   else files.set(name,after)
  }
 }
 const row=(name,before=null,after='value')=>({name,before,after})
 const history=store.history(io)
 assert.equal(history.enabled,false)
 history.apply([row('old.js')])
 assert.equal(fs.existsSync(file),false)
 history.enable()
 history.apply([row('new.js'),row('sub/test.js')])
 assert(!fs.readFileSync(file,'utf8').includes('old.js'))
 assert.equal(other.history(io).latest,undefined)
 if(process.platform!=='win32')assert.equal(fs.statSync(file).mode&0o077,0)
 const restored=store.history(io)
 assert(restored.enabled)
 assert.equal(restored.latest.length,2)
 files.set('sub/test.js','manual edit')
 assert.throws(()=>restored.undo())
 assert.equal(files.get('new.js'),'value')
 files.set('sub/test.js','value')
 restored.undo()
 assert(!files.has('new.js')&&!files.has('sub/test.js'))
 assert.equal(store.history(io).latest,undefined)
 assert.throws(()=>history.apply([row('stale.js')]),/another session/)
 assert(!files.has('stale.js'))
 assert.throws(()=>restored.apply([row('a.js'),row('fail.js')]),/write failed/)
 assert(!files.has('a.js'))
 assert.throws(()=>restored.apply([row('../bad.js')]))
 assert.throws(()=>restored.apply([row('a.js'),row('A.js')]))
 assert.throws(()=>restored.apply([row('huge.js',null,'a'.repeat(48001))]))
 const rename=fs.renameSync
 try{
  fs.renameSync=()=>{throw Error('snapshot failed')}
  assert.throws(()=>restored.apply([row('disk.js')]),/snapshot failed/)
  assert(!files.has('disk.js'))
  assert.equal(store.history(io).latest,undefined)
 }finally{fs.renameSync=rename}
 for(let i=0;i<11;i++)restored.apply([row('v'+i+'.js')])
 const latest=store.history(io)
 assert.equal(latest.list().split('\n').length,10)
 assert(!latest.list().includes('v0.js'))
 latest.disable()
 assert(!latest.enabled&&!fs.existsSync(file))
 latest.undo()
 assert(!files.has('v10.js'))
 latest.enable()
 assert.equal(store.history(io).latest,undefined)
 const bad=JSON.stringify({version:1,project:key,batches:[[row('../bad.js')]]})
 fs.writeFileSync(file,bad)
 const corrupt=store.history(io)
 assert(!corrupt.enabled&&!corrupt.latest)
 assert.match(corrupt.list(),/Invalid checkpoint/)
 assert.throws(()=>corrupt.enable())
 assert.equal(fs.readFileSync(file,'utf8'),bad)
 console.log('PASS: project notes, persistent undo, conflicts, invalid snapshots, rollback and retention')
}finally{fs.rmSync(dir,{force:true,recursive:true})}
