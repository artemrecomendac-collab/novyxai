import assert from 'node:assert/strict'
import {createTeamContext} from './project.js'

const inputs=new Map([
 ['index.html',null],['src/app.js',null],['src/shop/index.ts','export const cart = []'],
 ['styles/main.css','@import "./base.css";'],['styles/base.css',null],
 ['extra.txt','UNRELATED'],['tests/ui.test.js',null]
])
const team=createTeamContext('Implement cart',inputs)
team.record('Designer','index.html','<!-- <a href="extra.txt"> --><link href="/styles/main.css"><script src="src/app.js?v=1"></script><button data-action="buy">Buy</button>')
assert.equal(inputs.get('index.html'),null)
team.record('Designer','styles/main.css','@import url("./base.css"); .buy {color:red}')
const app=team.forFile('Developer','src/app.js')
assert.deepEqual(app.consumers,['index.html'])
assert.deepEqual(app.memory,[])
assert.deepEqual(app.peers.map(p=>p.name),['index.html','styles/main.css'])
assert.match(app.peers[0].excerpt,/data-action/)
assert.doesNotMatch(JSON.stringify(app),/UNRELATED/)
team.record('Developer','src/app.js',`import {cart} from "./shop"
require("https://external")
import("../../extra.txt")
export const buy = ()=>true`)
assert.deepEqual(team.forFile('Developer','src/app.js').dependencies,['src/shop/index.ts'])
assert.equal(team.summary(),'7 files · 4 links')
assert.equal(team.forFile('Developer','src/shop/index.ts').memory[0].name,'src/app.js')
assert.equal(team.forFile('Designer','styles/main.css').memory[0].name,'index.html')
team.record('Developer','src/app.js','x'.repeat(48000))
assert.equal(team.forFile('Developer','src/shop/index.ts').memory[0].excerpt.length,380)
assert.deepEqual(team.forFile('Developer','src/shop/index.ts').consumers,[])
assert.throws(()=>team.record('Tester','../config.js','bad'))
assert.throws(()=>team.forFile('Tester','missing.js'))
const separate=createTeamContext('New task',inputs)
assert.deepEqual(separate.forFile('Developer','src/shop/index.ts').memory,[])
const py=createTeamContext('test',new Map([
 ['api/main.py','from .db import save\nimport api.models'],['api/db.py',null],['api/models.py',null]
]))
assert.deepEqual(py.forFile('Tester','api/main.py').dependencies,['api/db.py','api/models.py'])
console.log('PASS: approved dependency graph, role memory, cross-role contracts and repair updates')
