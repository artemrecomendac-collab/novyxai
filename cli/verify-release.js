import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('.',import.meta.url))
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8').replace(/^\uFEFF/,''))
assert.equal(pkg.name,'novyxai')
assert.equal(pkg.version,'0.10.0')
assert.equal(pkg.bin.novyxai,'dist/novyxai.js')
const npm=process.env.npm_execpath
assert(npm&&path.isAbsolute(npm),'Run npm.cmd run verify')
const sandbox=fs.mkdtempSync(path.join(os.tmpdir(),'novyxai-verify-'))
const home=path.join(sandbox,'home')
fs.mkdirSync(home)
const env={...process.env,USERPROFILE:home,HOME:home,NO_COLOR:'1',npm_config_audit:'false',npm_config_fund:'false',npm_config_update_notifier:'false'}
for(const name of Object.keys(env))if(/API_KEY|TOKEN|PASSWORD|^NODE_OPTIONS$/i.test(name))delete env[name]
function run(bin,args,cwd=root,input=''){
 const r=spawnSync(bin,args,{encoding:'utf8',env,cwd,input,timeout:120000,windowsHide:true})
 if(r.error)throw r.error
 if(r.status!==0)throw Error([r.stdout,r.stderr,'Exit '+r.status].join('\n'))
 return r.stdout
}
try{
 console.log('1/4  Tests and build')
 console.log(run(process.execPath,[npm,'test']))
 console.log('2/4  Pack and inspect')
 const [pack]=JSON.parse(run(process.execPath,[npm,'pack','--ignore-scripts','--json','--pack-destination',sandbox]))
 assert.equal(pack.filename,'novyxai-0.10.0.tgz')
 assert.deepEqual(pack.files.map(f=>f.path).sort(),[...pkg.files,'package.json'].sort(),'Unexpected or missing package files')
 console.log('3/4  Offline install into temporary folder')
 const target=path.join(sandbox,'test')
 fs.mkdirSync(target)
 fs.writeFileSync(path.join(target,'package.json'),'{"name":"novyx-test","private":true}')
 run(process.execPath,[npm,'install','--offline','--ignore-scripts','--no-audit','--no-fund','--no-save',path.join(sandbox,pack.filename)],target)
 console.log('4/4  Check installed command')
 const args=process.platform==='win32'?['/d','/c','node_modules\\.bin\\novyxai.cmd']:[]
 const exec=process.platform==='win32'?path.join(process.env.SystemRoot,'System32','cmd.exe'):path.join(target,'node_modules','.bin','novyxai')
 assert.match(run(exec,[...args,'--help'],target),/npm install -g novyxai/)
 assert.match(run(exec,[...args,'--plain'],target,'/checkpoints\n/exit\n'),/Нет точек восстановления|No checkpoints/)
 console.log('PASS novyxai@0.10.0 · archive, install, help, startup. Nothing published.')
}finally{
 if(path.dirname(sandbox)===os.tmpdir()&&path.basename(sandbox).startsWith('novyxai-verify-'))fs.rmSync(sandbox,{recursive:true,force:true})
}
