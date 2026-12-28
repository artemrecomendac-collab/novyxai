import {stripTypeScriptTypes} from 'node:module'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
mkdirSync('dist',{recursive:true})
// Only ship the known runtime modules. Never copy the playground or local settings.
for(const name of ["preflight.js","reference.js","access.js","studio.js","live.js","contracts.js","quality.js","scenarios.js","project.js","browser.js","mcp.js","pricing.js","runtime.js","screen.js","team.js",'limits.js','storage.js','api.js','agent.js','response.js','workspace.js','ui.js','vault.js','session.js','config.js','launch.js','launch-runtime.js','experience.js','language.js','platform.js','core.ts','cli.ts']){
 let source=readFileSync(name,'utf8').replace(/^\uFEFF/,'')
 if(name.endsWith('.ts'))source=stripTypeScriptTypes(source)
 source=source.replaceAll('./core.ts','./core.js')
 const out=name==='cli.ts'?'novyxai.js':name.replace(/\.ts$/,'.js')
 if(name==='cli.ts')source='#!/usr/bin/env node\n'+source
 writeFileSync('dist/'+out,source,{mode:0o755})
}
