import fs from 'node:fs'
import {file} from './core.ts'
import {imageType,supportsVision} from './api.js'

// Explicit file only. Do not index images, include them in history, or fetch URLs.
export function reference(arg,provider,lang){
 const ru=lang==='ru'
 const sep=arg.indexOf('|')
 const name=arg.slice(0,sep).trim().replace(/^"([^"]+)"$/,'$1')
 const prompt=arg.slice(sep+1).trim()
 if(sep<1||!prompt||/[\x00-\x1f\x7f]/.test(name))throw Error(ru?'Укажи файл и задачу через |':'Enter a file and a task separated by |')
 if(!supportsVision(provider))throw Error(ru?'Провайдер не поддерживает изображения.':'This provider does not support images.')
 const expected=/\.jpe?g$/i.test(name)?'image/jpeg':/\.png$/i.test(name)?'image/png':/\.webp$/i.test(name)?'image/webp':''
 const message=ru?'Нужна картинка PNG, JPEG или WebP в проекте до 2 МиБ.':'Choose a local project PNG, JPEG or WebP up to 2 MiB.'
 if(!expected)throw Error(message)
 const path=file(name)
 const stat=fs.lstatSync(path,{throwIfNoEntry:false})
 if(!stat?.isFile()||stat.nlink!==1||!stat.size||stat.size>2*1024*1024)throw Error(message)
 const image=fs.readFileSync(path)
 if(image.length!==stat.size||imageType(image)!==expected)throw Error(message)
 return {name,prompt,data:image.toString('base64'),size:Math.ceil(image.length/1024)}
}
