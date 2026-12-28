import {stripVTControlCharacters} from 'node:util'
export function screen(out,enabled,language){
 let active=false,closed=false,model='',role='',detail='',cwd='',cols=0,rows=0
 function clip(value,max){
  const s=stripVTControlCharacters(value).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e]/g,' ')
  let result='',used=0
  for(const c of s){
   used+=c.codePointAt(0)>=0x1100?2:1
   if(used>max-1)return result+'…'
   result+=c
  }
  return result
 }
 function bar(row,bg,fg,value){
  return '\x1b['+row+';1H\x1b[48;5;'+bg+';38;5;'+fg+'m\x1b[2K  '+clip(value,cols-4)+'\x1b[0m'
 }
 function draw(){
  if(!active)return
  const ru=language()==='ru'
  out.write('\x1b7'+bar(1,22,194,'◆ NOVYX   0.10.0    /    '+(model||cwd))+
   bar(2,235,121,(role||'Novyx')+'    '+(detail||cwd))+
   bar(rows,235,157,ru?'Tab  режим    /help  команды    Ctrl+C  стоп    /exit':'Tab  mode    /help  commands    Ctrl+C  cancel    /exit')+'\x1b8')
 }
 function restore(){
  if(active)out.write('\x1b[0m\x1b[r\x1b[?25h\x1b[?1049l')
  active=false
 }
 function layout(){
  if(!enabled||closed)return
  cols=out.columns;rows=out.rows
  if(!(cols>=64&&rows>=14)){restore();return}
  if(!active)out.write('\x1b[?1049h\x1b[2J')
  active=true
  out.write('\x1b[3;'+(rows-1)+'r\x1b['+(rows-1)+';1H')
  draw()
 }
 function close(){
  if(closed)return
  closed=true
  out.off?.('resize',layout)
  process.off('exit',restore)
  restore()
 }
 return {
  get active(){return active},
  open(dir){cwd=dir;if(enabled){out.on?.('resize',layout);process.once('exit',restore);layout()}},
  update(value,mode){model=value;role=mode;detail='';draw()},
  status(name,label=''){role=name;detail=label;draw()},
  close
 }
}
