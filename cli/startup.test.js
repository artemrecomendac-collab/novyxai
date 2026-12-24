import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

// --help exits before the project and history paths are initialized.
const cli=fileURLToPath(new URL('./cli.ts',import.meta.url))
const result=spawnSync(process.execPath,[cli,'--plain'],{
 input:'/checkpoints\n/exit\n',
 encoding:'utf8',timeout:15000,windowsHide:true
})
if(result.error)throw result.error
assert.equal(result.status,0,result.stderr)
assert.match(result.stdout,/Нет точек восстановления|No checkpoints/)
console.log('PASS: CLI startup, checkpoints and exit')
