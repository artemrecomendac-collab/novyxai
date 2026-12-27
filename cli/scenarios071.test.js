import assert from 'node:assert/strict'
import {generatedScenarios,normalizeScenarios} from './scenarios.js'
import {uncovered} from './quality.js'

const click={action:'click',selector:'#add'}
const check={action:'text',selector:'#total',value:'7'}
const valid={name:'[2] Total',steps:[click,check]}
const sample={name:'Total',criterionIndex:2,steps:[
 {type:'CLICK',selector:'#add',value:null},
 {type:'assertText',selector:'#total',expected:7}
]}
const parse=raw=>generatedScenarios(raw,()=>assert.fail('Unexpected rejection'))
for(const raw of [sample,[sample],{scenarios:[sample]},{tests:[sample]}]){
 assert.deepEqual(parse(raw),[valid])
 assert.throws(()=>normalizeScenarios(raw))
}
for(const name of ['[2] Total','[2]Total','[ 2 ] Total','Criterion 2: Total']){
 assert.deepEqual(parse([{name,steps:valid.steps}]),[valid])
}
const count={name:'Results',criterion:'1',steps:[
 {action:'fill',selector:'#q',value:''},
 {action:'assert_visible',selector:'#results',value:''},
 {action:'assert-count',selector:'.product',expected:'0'}
]}
const results=parse([count])
assert.deepEqual(results[0].steps,[
 {action:'fill',selector:'#q',value:''},
 {action:'visible',selector:'#results'},
 {action:'count',selector:'.product',value:0}
])
assert.deepEqual(normalizeScenarios(results),results)
for(const invalid of [
 {...sample,criterion:2},{...sample,name:'[1] Total'},{...sample,name:'  '},
 {...sample,name:'[2,1] Total'},{...sample,name:'Criterion 0: Total'},
 {...sample,criterionIndex:0},{...sample,criterionIndex:[2]},
 {...sample,extra:'ignore'},{...sample,steps:[click,click]},
 {name:'X',steps:[{...click,action:'eval'},check]},
 {name:'X',steps:[{...click,selector:'button >> nth=1'},check]},
 {name:'X',steps:[{...click,action:'assertClick'},check]},
 {name:'X',steps:[{...click,expected:1},check]},
 ...[
  {type:'click'},{expected:'8'},{code:'throw 1'},{selector:'a:has-text("X")'},
  {action:'visible',value:false},{action:'count',value:'1.5'},{action:'count',value:'10001'},
  {action:'assert_count',value:-1},{action:'text',value:''}
 ].map(change=>({name:'X',steps:[click,{...check,...change}]}))
]){
 const invalidIds=[]
 const tests=generatedScenarios([invalid,sample],i=>invalidIds.push(i))
 assert.deepEqual(invalidIds,[1])
 assert.deepEqual(tests,[valid])
 assert.deepEqual(uncovered(['Search','Total'],tests),['Search'])
}
assert.deepEqual(uncovered(['Search'],parse([{name:'Search',steps:valid.steps}])),['Search'])
assert.throws(()=>parse({tests:[sample],scenarios:[sample]}))
assert.throws(()=>parse({tests:[sample],script:'anything'}))
assert.throws(()=>parse(Array(5).fill(sample)))
console.log('PASS: generated test JSON variants, explicit labels, isolated invalid tests and strict browser inputs')
