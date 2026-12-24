import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commands, EnglishHelp } from './experience.js'

for (const command of commands) assert.ok(EnglishHelp.split('\n').some(line=>line.split(' ')[0]===command), command)
const home=mkdtempSync(join(tmpdir(),'novyx-locale-'))
try {
 const run=(arg,input='')=>{
  const result=spawnSync(process.execPath,['dist/novyxai.js',arg],{
   cwd: new URL('.',import.meta.url), encoding:'utf8', input, timeout:15000,
   env:{HOME:home,USERPROFILE:home,APPDATA:home,LOCALAPPDATA:home,XDG_CONFIG_HOME:home,PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,LANG:'ru_RU.UTF-8'}
  })
  assert.equal(result.status,0,result.stderr || String(result.error))
  return result.stdout
 }
 assert.equal(run('--help').trim(),EnglishHelp.trim())
 assert.ok(run('--plain','/help\n/exit\n').includes(EnglishHelp))
 run('--plain','/lang ru\n/exit\n')
 assert.match(run('--help'),/Установка/)
 run('--plain','/lang en\n/exit\n')
 assert.equal(run('--help').trim(),EnglishHelp.trim())
 console.log('PASS English default and saved RU / EN')
} finally { rmSync(home,{recursive:true,force:true}) }
