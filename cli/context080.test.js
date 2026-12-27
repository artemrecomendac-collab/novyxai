import assert from 'node:assert/strict'
import {contextEligible,createTeamContext} from './project.js'
import {review,roles} from './team.js'

const files=new Map([
 ['src/cart.ts','// import "./demo.js"\nimport {sum} from "./calc.js"; import "./private.js"; fetch("/items.json"); new URL("./icon.svg",import.meta.url)'],
 ['src/calc.ts','export function sum(items){return 0}'],
 ['src/icon.svg','<svg/>'],['items.json','[]'],['src/demo.js','IRRELEVANT'],
 ['src/private.js','PRIVATE'],['secrets.json','PRIVATE'],['.env','PRIVATE'],
 ['styles/base.scss','@use "theme"; @forward "utils"'],
 ['styles/_theme.scss','body{}'],['styles/utils/_index.scss','html{}'],
 ['api/routes.py','from . import db, models as m'],['api/db.py','def write(): pass'],['api/models.py',null],
 ['tests/cart.test.ts',null]
])
const team=createTeamContext('Test cart',files)
const graph=new Map(team.architecture())
assert.deepEqual(graph.get('src/cart.ts'),['src/calc.ts','src/icon.svg','items.json'])
assert.deepEqual(graph.get('styles/base.scss'),['styles/_theme.scss','styles/utils/_index.scss'])
assert.deepEqual(graph.get('api/routes.py'),['api/db.py','api/models.py'])
assert.deepEqual(team.forFile('Tester','tests/cart.test.ts').peers.map(f=>f.name),['src/cart.ts'])
assert.doesNotMatch(JSON.stringify(team.architecture()),/private|secret|\.env/i)
for(const path of ['../db.py','C:\\secrets.json','keys/id_rsa','conf/api-key.txt','auth.pem','private/config.ts'])
 assert.equal(contextEligible(path,''),false)
const secret='const apiKey = "sensitive-example"'
team.record('Developer','src/calc.ts',secret)
assert.equal(contextEligible('src/calc.ts',secret),false)
assert.doesNotMatch(JSON.stringify(team.forFile('Developer','src/cart.ts')),/calc|sensitive/)
team.record('Developer','src/calc.ts','export const sum=()=>0')
team.record('Developer','src/demo.js','IRRELEVANT')
assert.deepEqual(team.forFile('Developer','src/cart.ts').memory.map(f=>f.name),['src/calc.ts'])

const source=[
 ...Array.from({length:32},(_,i)=>'export function calculate'+i+'(){}'),
 'panel.classList.toggle("expanded")',
 'submit.addEventListener("click", handleOrder)'
].join('\n')
const app=createTeamContext('Review',new Map([
 ['page.html','<script src="ui.js"></script>'],['ui.js',source],
 ['unrelated.txt','IRRELEVANT']
]))
for(const [role,keyword] of [['Developer','calculate'],['Designer','classList'],['Tester','addEventListener']]){
 const peers=app.forFile(role,'page.html').peers
 assert.equal(peers.length,1)
 assert.ok(peers[0].excerpt.includes(keyword))
 assert.ok(peers[0].excerpt.length<=380)
}
assert.match(roles.Designer,/object-fit/)
assert.match(roles.Designer,/typography/)

const seen=[]
const host={review:true,log:()=>{},call:async(_,data)=>{seen.push(data.files);return 'OK'}}
assert.deepEqual(await review(host,'Review',[['app.js','draw()'],['other.js',secret]]),{incomplete:true})
assert.deepEqual(seen,[[['app.js','draw()']]])
assert.deepEqual(await review(host,'Review',[['private/config.js','PRIVATE']]),{incomplete:true})
assert.equal(seen.length,1)
console.log('PASS: project links, private context exclusions, role-specific excerpts, reviewer coverage')
