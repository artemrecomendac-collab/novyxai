import {complete,recall,diffLines,contextSaver,validateDraft} from './experience.js'
import {translator} from './language.js'
function testInterface(){
 let count=0
 const ok=x=>{if(!x)throw Error('Failed interface check '+(count+1));count++}
 ok(complete('/cont')[0][0]==='/continue')
 ok(!complete('hello')[0].length)
 const h=recall()
 h.add('hello');h.add('hello');h.add('sk-private');h.add('привет')
 ok(h.move(-1,'draft')==='привет')
 ok(h.move(-1,'')==='hello')
 ok(h.move(1,'')==='привет')
 ok(h.move(1,'')==='draft')
 const d=diffLines('a\nb\nc','a\nchanged\nc')
 ok(d.includes('- b')&&d.includes('+ changed')&&d.includes('+1  −1'))
 ok(diffLines(null,'x\ny').includes('+2  −0'))
 ok(diffLines('x\nx','x').includes('−1'))
 const s=contextSaver()
 const team={dependencies:['a'],peers:[{name:'a',role:'Developer',excerpt:'export const x=1'}],memory:[{name:'b',excerpt:'unique'}]}
 const reduced=s.team(team,[['a','export const x=1'],['b','other']])
 ok(reduced.peers[0].role==='Developer'&&!('excerpt' in reduced.peers[0]))
 ok(reduced.memory[0].excerpt==='unique'&&team.peers[0].excerpt==='export const x=1')
 ok(contextSaver(false).team(team,[])===team)
 ok(s.team(team,[['b','export const x=1']]).peers[0].excerpt==='export const x=1')
 const long='irrelevant line\n'.repeat(200)+'function checkout() { return 2 }\n'
 const hints=s.related([['f',long],['f',long]],'checkout')
 ok(hints.length===1&&hints[0][1].includes('checkout'))
 ok(s.removed>0)
 ok(s.logs('aa\naa\nbb')==='aa\nbb')
 const messages=[{role:'user',content:long},{role:'assistant',content:long}]
 ok(s.chat(messages,'checkout')[0].content.includes('checkout'))
 s.enabled=false
 ok(s.chat(messages,'hello')[0].content===long)
 const t=translator(()=>'en')
 ok(t('Подготовить правки?')==='Prepare edits?')
 ok(translator(()=>'ru')('Привет')==='Привет')
 return count+' interface and context checks passed'
}
function checkResume(){
 const names=Array.from({length:20},(_,i)=>'src/f'+i+'.js')
 const originals=new Map(names.map(n=>[n,null]))
 const resume={drafts:names.slice(0,17).map(n=>[n,'ready']),originals:[...originals]}
 if(validateDraft(resume,names,originals).length!==17)throw Error('lost progress')
 function reject(fn){let failed=false;try{fn()}catch{failed=true}if(!failed)throw Error('invalid draft accepted')}
 reject(()=>validateDraft({...resume,drafts:[['unrelated.js','oops']]},names,originals))
 originals.set(names[3],'manual')
 reject(()=>validateDraft(resume,names,originals))
 return '3 draft checks passed'
}
console.log(testInterface(),checkResume())
