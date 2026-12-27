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
