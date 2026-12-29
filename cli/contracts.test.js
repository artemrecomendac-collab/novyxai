import assert from 'node:assert/strict'
import {validateContracts} from './contracts.js'

const check=files=>validateContracts(new Map(Object.entries(files)))
assert.deepEqual(check({'index.html':'<img src="data:image/svg+xml;utf8,<svg width=\'96\'><rect/></svg>" alt="Pen"><img src="missing.png">','missing.png':null}),
 {errors:['index.html: Missing approved asset: missing.png'],warnings:[]})
const clash='<button onclick="remove(0)">X</button><script>function remove(i){cart.splice(i,1)}</script>'
assert.match(check({'index.html':clash}).errors.join(' '),/removeItem/)
assert.deepEqual(check({'index.html':clash.replaceAll('remove(', 'removeItem(')}).errors,[])
assert.deepEqual(check({'index.html':'<button onclick="this.remove()">X</button>'}).errors,[])
assert.match(check({'index.html':'<main></main>','app.js':'function remove(i){}; const row='+"'"+'<button onclick="remove(0)">X</button>'+"'"}).errors.join(' '),/removeItem/)
const html='<link rel="stylesheet" href="./main.css?v=2"><dialog id="cart" class="modal"></dialog><button data-action="add"></button><button data-action="remove"></button><script src="app.js"></script>'
const js="const el=document.getElementById('cart'); el.classList.toggle('open'); if(b.dataset.action==='add'||b.dataset.action==='remove')go()"
const files={'ui/index.html':html,'ui/main.css':'.modal{opacity:0}.modal.open{opacity:1;background:url(../tile.png)}','tile.png':'ok','ui/app.js':js}
assert.deepEqual(check(files),{errors:[],warnings:[]})
const broken=check({...files,'ui/main.css':'.panel.active{opacity:1}','ui/app.js':js.split('||')[0]})
for(const term of ['.panel','.open','remove'])assert(broken.warnings.some(s=>s.includes(term)))
assert.equal(check({'index.html':'<p id="a"></p><p id="a"></p>'}).errors.length,1)
assert.equal(check({...files,'ui/app.js':null}).errors.length,1)
assert.equal(check({...files,'ui/index.html':html.replace('app.js','main.css')}).errors.length,1)
assert.equal(check({...files,'ui/app.js':"document.querySelector('#bad').textContent=2"}).errors.length,1)
assert.equal(check({...files,'ui/app.js':"document.querySelector('#bad')?.focus()"}).errors.length,0)
assert.equal(check({...files,'ui/app.js':"root.innerHTML='<span id=\"new\"></span>';\ndocument.getElementById('new').textContent=1"}).errors.length,0)
assert.equal(check({'index.html':'<img src="other.png"><img src="https://example.org/test.png"><!-- <img src="ignore.jpg"> -->'}).warnings.length,1)
assert.equal(check({'a.html':'<div id="x">','b.html':'<div id="x">'}).errors.length,0)
assert.equal(check({'a.html':'<div>','a.css':Array.from({length:50},(_,i)=>'.missing'+i+'{}').join('')}).warnings.length,16)
console.log('PASS cross-file validation: assets, CSS state, DOM selectors, data actions, dynamic content and bounds')

const salesTask='Sales dashboard. #month select values Jan and Feb.'
function controls(html,task=salesTask){
 return validateContracts(new Map([['index.html',html]]),[],task)
}
assert.match(controls('<select id="monthSelect"></select>').errors.join(' '),/Requested control #month /)
assert.deepEqual(controls('<select id="month"></select>'),{errors:[],warnings:[]})
assert.deepEqual(controls('<button id="new"></button>','Rename button #old to #new.'),{errors:[],warnings:[]})
assert.deepEqual(controls('<div></div>','Color #abc and issue #10.'),{errors:[],warnings:[]})
assert.equal(controls('<div></div>','Input #task').warnings.length,1)
assert.equal(controls('<div></div>','Кнопка #save').warnings.length,1)
assert.equal(controls('<select id="monthSelect"></select><script>node.id="month"</script>').errors.length,0)

import {pageFindings} from './contracts.js'
assert.match(pageFindings('<html><select id="monthSelect"></select></html>',salesTask).join(' '),/Requested control #month/)
assert.deepEqual(pageFindings('plain text',salesTask),[])
assert.deepEqual(pageFindings('<html><script src="app.js"></script></html>',''),[])
const dead='<html><button data-action="add">Add</button><button data-action="sign">Sign</button><script>if(el.dataset.action==="add")add()</script></html>'
assert.match(pageFindings('```html\n'+dead+'\n```','').join(' '),/handler found for sign/)
for(const task of ['Set input #fff background','Set background #abcd button','Фон кнопка #ffeedd','Color #EEFFAA88 input'])
 assert.deepEqual(controls('<input>',task),{errors:[],warnings:[]})
assert.equal(controls('<input>','Use input #add').warnings.length,1)
