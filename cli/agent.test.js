import {historyStore,runAgent,allowed,diff,selectModel,projectNote} from './agent.js'
async function test(){
 let count=0
 function ok(x){if(!x)throw Error('Check '+(count+1));count++}
 const db=new Map([['a.js','initial']])
 const io={read:n=>db.get(n)??null,write:(n,b,a)=>{if(a===null)db.delete(n);else db.set(n,a)}}
 const history=historyStore(io)
 const plan=JSON.stringify({plan:'test',read:['a.js'],write:['a.js','b.js'],test:'syntax'})
 const answers=[plan,'one','two','fixed','two']
 let i=0
 const h={history,io,scan:()=>['a.js','.env'],log:()=>{},yes:async()=>true,cloud:'mock',bytes:s=>s.length,normalize:s=>s,note:'',check:async()=>({ok:!!i++,log:'bad'}),call:async()=>answers.shift()}
 await runAgent('create',h)
 ok(db.get('a.js')==='fixed'&&db.get('b.js')==='two')
 ok(i===2)
 history.undo();ok(db.get('a.js')==='one')
 db.set('b.js','manual')
 try{history.undo()}catch{}
 ok(db.get('a.js')==='one'&&db.get('b.js')==='manual')
 db.set('b.js','two');history.undo()
 ok(db.get('a.js')==='initial'&&!db.has('b.js'))
 const broken={...io,write(n,b,a){if(n==='b.js')throw Error('disk');io.write(n,b,a)}}
 try{history.apply([{name:'a.js',before:'initial',after:'three'},{name:'b.js',before:null,after:'x'}],broken)}catch{}
 ok(!history.latest&&db.get('a.js')==='initial')
 await runAgent('create',{...h,yes:async()=>false,call:async()=>{throw Error('unexpected call')}})
 ok(db.size===1)
 answers.push(plan,'p','q')
 let prompt=0
 await runAgent('create',{...h,yes:async()=>++prompt<3})
 ok(db.get('a.js')==='initial'&&!db.has('b.js')&&prompt===3)
 for(const name of ['../a.js','X:/f.js','bad.cmd','.env','lib/.git/a.js','node_modules/a.js','credentials.json','test\\a.js'])ok(!allowed(name))
 ok(allowed('demo/index.html'))
 ok(diff('one\ntwo','one\nthree').includes('- two')&&diff('one\ntwo','one\nthree').includes('+ three'))
 ok(selectModel('button','large','small')==='small')
 ok(selectModel('проект','large','small')==='large')
 ok(projectNote('TypeScript')==='TypeScript')
 return 'PASS: '+count+' agent checks'
}
console.log(await test())
