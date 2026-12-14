/* Markdown speech preparation and bounded chunk scheduling.
 * Dependency-free, no HTML rendering or network calls. English verbalizations.
 * Shared by browser UI and Node regression tests.
 */
(function(root){
'use strict';
const defaults={code:'announce',links:'label',math:'speak',images:'alt',strikes:'skip',technical:true};
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',mdash:'—',ndash:'–',hellip:'…',times:'×',divide:'÷',plusmn:'±',copy:'©',reg:'®',le:'≤',ge:'≥',ne:'≠'};
function decode(s){return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(all,k)=>{
 if(k[0]!=='#')return entities[k]??all;
 const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));
 return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):all;
})}
function sentence(s){s=s.trim();return s&&!/[.!?…:;]$/.test(s)?s+'.':s}
function host(s){try{return new URL(s.startsWith('www.')?'https://'+s:s).hostname}catch{return ''}}
function urlSpeech(s,mode){if(mode==='full')return s.replace(/^https?:\/\//i,'').replace(/([./?&=#_%:@+-])/g,(_,v)=>' '+({'.':'dot','/':'slash','?':'question mark','&':'and','=':'equals','#':'hash','_':'underscore','%':'percent',':':'colon','@':'at','+':'plus','-':'dash'}[v])+' ');
 if(mode==='host')return host(s).replace(/\./g,' dot ')||'link';return 'link'}
function technical(s){
 return s.replace(/\b(?:JSONL|JSON|HTTP|HTTPS|HTML|CSS|URL|URLs|API|APIs|CPU|GPU|RAM|VRAM|SSD|USB|CLI|SSH|SQL|TTS|AI|ML|LLM|LLMs|WASM|ONNX|UTF|PDF|CSV|FPS|RTF|UUID|DNS|IP|TCP|UDP|IDE|PR|EOF|CI|CD)\b/g,x=>({JSON:'J son',JSONL:'J son L',WASM:'wasm',ONNX:'Onyx',RAM:'ram',URLs:'U R Ls',APIs:'A P Is',LLMs:'L L Ms'}[x]||x.split('').join(' ')))
 .replace(/\b(\d+(?:\.\d+)?)\s*(GB|MB|KB|TB|GHz|MHz|kHz|Hz|ms|µs|ns)\b/g,(_,n,u)=>n+' '+({GB:'gigabytes',MB:'megabytes',KB:'kilobytes',TB:'terabytes',GHz:'gigahertz',MHz:'megahertz',kHz:'kilohertz',Hz:'hertz',ms:'milliseconds','µs':'microseconds',ns:'nanoseconds'}[u]))
 .replace(/(\d)\s*%/g,'$1 percent')
 .replace(/(^|[\s(])\$(\d[\d,]*(?:\.\d+)?)/g,(_,p,n)=>p+n+' dollars')
 .replace(/\b(\d+(?:\.\d+)?)\s*[eE]([+-]?\d+)\b/g,(_,a,b)=>a+' times ten to the power of '+(b.startsWith('-')?'minus '+b.slice(1):b.replace(/^\+/,'')))
 .replace(/(\d)\s*\+\s*(?=\d)/g,'$1 plus ')
 .replace(/\s&\s/g,' and ')
 .replace(/(\d)\s*×\s*(?=\d)/g,'$1 times ').replace(/(\d)×/g,'$1 times')
 .replace(/(<=|>=|!=|==|≤|≥|≠|±|≈|→|←|⇒|÷|×)/g,x=>' '+({'<=':'less than or equal to','>=':'greater than or equal to','!=':'not equal to','==':'equals','≤':'less than or equal to','≥':'greater than or equal to','≠':'not equal to','±':'plus or minus','≈':'approximately','→':'to','←':'from','⇒':'implies','÷':'divided by','×':'times'}[x])+' ')
 .replace(/(\d)\s*([<>])\s*(?=\d)/g,(_,n,op)=>n+(op==='<'?' less than ':' greater than '))
 .replace(/([A-Za-z0-9])\s+([<>])\s+(?=[A-Za-z0-9])/g,(_,n,op)=>n+(op==='<'?' less than ':' greater than '))
 .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,(_,y,m,d)=>{const month=['January','February','March','April','May','June','July','August','September','October','November','December'][Number(m)-1];return month&&Number(d)>=1&&Number(d)<=31?month+' '+Number(d)+', '+y:y+' dash '+m+' dash '+d})
 .replace(/\b(\d+)(?:\s+[-–]\s+|–)(?=\d+\b)/g,'$1 to ')
 .replace(/\be\.g\./gi,'for example').replace(/\bi\.e\./gi,'that is').replace(/\bvs\./gi,'versus')
 .replace(/\b(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s*°\s*([CF])\b/g,(_,n,u)=>n+' degrees '+(u==='C'?'Celsius':'Fahrenheit'))
 .replace(/\b(\d+(?:\.\d+)?)°/g,'$1 degrees')
 .replace(/\b([\d.]+)\s*(km\/h|m\/s)\b/g,(_,n,u)=>n+' '+(u==='km/h'?'kilometers per hour':'meters per second'));
}
function codeSpeech(s){
 return s.replace(/([a-z0-9])([A-Z])/g,'$1 $2')
 .replace(/(^|\s)--(?=[a-z])/gi,'$1 double dash ').replace(/(^|\s)-(?=[a-z])/gi,'$1 dash ')
 .replace(/(===|!==|==|!=|<=|>=|=>|&&|\|\||[\\/_.=<>+*#@$%|~^:;{}[\]()])/g,x=>' '+({'===':'strictly equals','!==':'strictly not equal','==':'equals','!=':'not equal','<=':'less than or equal to','>=':'greater than or equal to','=>':'arrow','&&':'and','||':'or','\\':'backslash','/':'slash','_':'underscore','.':'dot','=':'equals','<':'less than','>':'greater than','+':'plus','*':'star','#':'hash','@':'at','$':'dollar','%':'percent','|':'pipe','~':'tilde','^':'caret',':':'colon',';':'semicolon','{':'open brace','}':'close brace','[':'open bracket',']':'close bracket','(':'open parenthesis',')':'close parenthesis'}[x]||x)+' ')
 .replace(/(?<=\w)-(?=\w)/g,' dash ');
}
function mathSpeech(s){
 return s.replace(/\\(?:left|right|displaystyle|textstyle)\b/g,'')
 .replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g,'$1')
 .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g,'($1) divided by ($2)')
 .replace(/\\sqrt\{([^{}]+)\}/g,'square root of $1')
 .replace(/\\(?:sum|int)_\{([^{}]+)\}\^\{([^{}]+)\}/g,(x,a,b)=>(x.startsWith('\\sum')?'sum':'integral')+' from '+a+' to '+b)
 .replace(/\^(?:\{2\}|2(?!\d))/g,' squared ').replace(/\^(?:\{3\}|3(?!\d))/g,' cubed ')
 .replace(/\^\{([^{}]+)\}|\^(\d+|[A-Za-z])/g,(_,a,b)=>' to the power of '+(a||b)+' ')
 .replace(/_\{([^{}]+)\}|_([A-Za-z0-9])/g,(_,a,b)=>' sub '+(a||b)+' ')
 .replace(/\\([A-Za-z]+)/g,(_,x)=>' '+({cdot:'times',times:'times',div:'divided by',leq:'less than or equal to',geq:'greater than or equal to',neq:'not equal to',approx:'approximately',pm:'plus or minus',infty:'infinity',sum:'sum',int:'integral',to:'to',alpha:'alpha',beta:'beta',gamma:'gamma',theta:'theta',pi:'pi',mu:'mu',sigma:'sigma',Delta:'delta',log:'log',ln:'natural log'}[x]||x)+' ')
 .replace(/[{}]/g,' ').replace(/[=+*/<>%-]/g,x=>' '+({'=':'equals','+':'plus','*':'times','/':'divided by','<':'less than','>':'greater than','-':'minus','%':'percent'}[x])+' ');
}
function prepare(input,options={}){
 const o={...defaults,...options}, counts={}, blocks=[], refs=new Map(), footnotes=new Map(), usedNotes=new Set();
 const count=k=>counts[k]=(counts[k]||0)+1;
 let source=String(input??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 // Remove non-spoken HTML/comments only outside code fences. Fenced code
 // can itself contain HTML examples and must remain intact in Read-code mode.
 const sections=source.split('\n');let inFence=null,hidden=null;
 for(let i=0;i<sections.length;i++){
  let line=sections[i];const f=line.match(/^\s{0,3}(\x60{3,}|~{3,})/);
  if(!hidden&&f){if(!inFence)inFence=f[1];else if(f[1][0]===inFence[0]&&f[1].length>=inFence.length)inFence=null;continue}
  if(inFence||/^(?: {4}|\t)\S/.test(line))continue;
  let out='',rest=line;
  while(rest){
   if(hidden){const end=hidden==='comment'?rest.indexOf('-->'):rest.search(new RegExp('</'+hidden+'\\s*>','i'));
    if(end<0){rest='';break}const close=hidden==='comment'?3:rest.slice(end).indexOf('>')+1;rest=rest.slice(end+close);hidden=null;continue}
   const tag=rest.match(/(?<!\\)(\x60+)[^\n]*?\1(?!\x60)|<!--|<(script|style|template)\b[^>]*>/i);if(!tag){out+=rest;break}
   // Inline code is literal; HTML examples inside it are not hidden tags.
   if(tag[1]){out+=rest.slice(0,tag.index+tag[0].length);rest=rest.slice(tag.index+tag[0].length);continue}
   out+=rest.slice(0,tag.index);hidden=tag[0]==='<!--'?'comment':tag[2].toLowerCase();count(hidden==='comment'?'comments':'hidden HTML');rest=rest.slice(tag.index+tag[0].length);
  }
  sections[i]=out;
 }
 source=sections.join('\n');
 const lines=source.split('\n');let start=0;
 if(lines[0]==='---'){const end=lines.findIndex((s,i)=>i>0&&/^(---|\.\.\.)\s*$/.test(s));if(end>0&&lines.slice(1,end).some(s=>/^[\w-]+\s*:/.test(s))){start=end+1;count('front matter')}}
 // Index reference definitions outside fenced blocks, including footnotes.
 let fence=null;
 for(let i=start;i<lines.length;i++){
  const l=lines[i];const f=l.match(/^\s{0,3}(\x60{3,}|~{3,})/);
  if(f){if(!fence)fence=f[1];else if(f[1][0]===fence[0]&&f[1].length>=fence.length)fence=null;continue}
  if(fence)continue;
  const m=l.match(/^\s{0,3}\[([^\]]+)\]:\s*(.*)$/);if(!m)continue;
  if(m[1][0]==='^'){let body=m[2];while(i+1<lines.length&&/^(?: {4}|\t)\S/.test(lines[i+1])){lines[i]='';body+=' '+lines[++i].trim()}footnotes.set(m[1].slice(1),body);lines[i]=''}
  else{refs.set(m[1].toLowerCase(),m[2].match(/^<?([^>\s]+)>?/)?.[1]||'');lines[i]=''}
  count('definitions');
 }
 function inline(raw,depth=0){
  if(depth>8)return raw;const slots=[];const hold=x=>'\uE000'+(slots.push(x)-1)+'\uE001';
  let s=raw;
  // Shield code before interpreting formulas or formatting.
  s=s.replace(/(?<!\\)(\x60+)([\s\S]*?)\1(?!\x60)/g,(_,ticks,x)=>{count('inline code');return hold(codeSpeech(x.trim()))});
  // Math delimiters must be recognized before escaping literal punctuation.
  s=s.replace(/\\\((.*?)\\\)/g,(_,x)=>{count('math');return hold(o.math==='skip'?' equation omitted ':mathSpeech(x))});
  s=s.replace(/\\([\\\x60*{}\[\]()#+.!_~|<>$-])/g,(_,x)=>hold(x));
  s=s.replace(/(?<!\$)\$(?!\$|\s)([^$\n]+?)(?<!\s)\$(?![\d$])/g,(_,x)=>{count('math');return hold(o.math==='skip'?' equation omitted ':mathSpeech(x))});
  const link=(label,dest,image)=>{count(image?'images':'links');const spoken=inline(label,depth+1).trim();
   if(image)return o.images==='skip'?'':(spoken?'Image: '+spoken+'.':'Image.');
   const u=o.links==='label'?'':urlSpeech(dest,o.links);
   return spoken?(spoken+(u?', '+u:'')):urlSpeech(dest,o.links==='label'?'host':o.links)};
  s=s.replace(/(!?)\[([^\]\n]*)\]\(\s*(<[^>\n]+>|(?:[^()\s]|\([^()\n]*\))*)(?:\s+["'][^"'\n]*["'])?\s*\)/g,(_,im,label,dest)=>hold(link(label,dest.replace(/^<|>$/g,''),!!im)));
  s=s.replace(/(!?)\[([^\]\n]+)\](?:\[([^\]\n]*)\])?/g,(all,im,label,id)=>{
   if(label.startsWith('^')&&!im&&id===undefined){const key=label.slice(1);if(footnotes.has(key)){usedNotes.add(key);count('footnotes');return ''}return all}
   const dest=refs.get((id||label).toLowerCase());return dest!==undefined?hold(link(label,dest,!!im)):all});
  s=s.replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/gi,(_,u)=>{count('links');return hold(u.startsWith('mailto:')?u.slice(7).replace('@',' at '):urlSpeech(u,o.links==='label'?'host':o.links))});
  s=s.replace(/(?:https?:\/\/|www\.)[^\s<>\uE000\uE001]+/gi,u=>{count('links');const trail=u.match(/[.,!?;:)]+$/)?.[0]||'';return hold(urlSpeech(u.slice(0,u.length-trail.length),o.links==='label'?'host':o.links))+trail});
  s=s.replace(/<img\b[^>]*>/gi,tag=>{count('images');const alt=tag.match(/\balt\s*=\s*["']([^"']*)["']/i)?.[1];return hold(o.images==='skip'?'':alt?'Image: '+decode(alt)+'.':'Image.')});
  s=s.replace(/<\/?(?:br|p|div|li|h[1-6]|tr|blockquote)\b[^>]*>/gi,' ').replace(/<\/?[A-Za-z][\w:-]*(?:\s[^<>]*)?\s*\/?>/g,'');
  s=s.replace(/~~(?=\S)(.+?\S|\S)~~/g,(_,x)=>{count('strikethrough');return o.strikes==='read'?x:''});
  for(const re of [/\*\*\*(?=\S)(.+?\S|\S)\*\*\*/g,/___(?=\S)(.+?\S|\S)___/g,/\*\*(?=\S)(.+?\S|\S)\*\*/g,/(?<!\w)__(?=\S)(.+?\S|\S)__(?!\w)/g,/\*(?=\S)([^*\n]*?\S|\S)\*/g,/(?<!\w)_(?=\S)([^_\n]*?\S|\S)_(?!\w)/g]){
   s=s.replace(re,(_,x)=>{count('emphasis');return x});
  }
  s=s.replace(/:([a-z][a-z0-9_+-]+):/gi,(all,x)=>{const known={warning:'Warning',white_check_mark:'Check',x:'Cross',rocket:'Rocket',bulb:'Idea',fire:'Fire',tada:'Celebration',smile:'Smile',heart:'Heart'};return known[x]||all});
  s=s.replace(/[\u{1F300}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\uFE0F\u200D]/gu,'').replace(/✅/g,'Completed. ').replace(/❌/g,'Failed. ').replace(/⚠/g,'Warning. ');
  s=decode(s);
  if(o.technical)s=technical(s);
  // Restore protected literal fragments after Markdown syntax is removed.
  for(let i=0;i<3;i++)s=s.replace(/\uE000(\d+)\uE001/g,(_,n)=>slots[Number(n)]??'');
  return s.replace(/[ \t]+/g,' ').trim();
 }
 const add=(s,kind='paragraph')=>{const v=s.trim();if(v)blocks.push({kind,text:sentence(v)})};
 let paragraph=[];
 const flush=()=>{if(paragraph.length){add(inline(paragraph.join(' ')));paragraph=[]}};
 const splitCells=l=>{
  const body=l.trim().replace(/^\||(?<!\\)\|$/g,'');let cells=[],cell='',ticks=0;
  for(let i=0;i<body.length;i++){const c=body[i];if(c==='\\'&&i+1<body.length){cell+=c+body[++i];continue}
   if(c==='\x60'){let n=1;while(body[i+n]==='\x60')n++;if(!ticks)ticks=n;else if(ticks===n)ticks=0;cell+=c.repeat(n);i+=n-1;continue}
   if(c==='|'&&!ticks){cells.push(cell);cell=''}else cell+=c}
  cells.push(cell);return cells.map(x=>inline(x.trim()));
 };
 const tableRule=l=>/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(l||'');
 function blockCode(body,lang){count('code blocks');if(o.code==='skip')return;
  const label=(lang||'').replace(/[^a-z0-9+#.-]/gi,'').slice(0,32);
  add('Code block'+(label?', '+label:'')+'. '+(o.code==='read'?'':'Omitted, '+body.length+(body.length===1?' line.':' lines.')),'code');
  if(o.code==='read')for(const l of body)if(l.trim())add(codeSpeech(l),'code');
 }
 for(let i=start;i<lines.length;i++){
  let l=lines[i];if(!l.trim()){flush();continue}
  const f=l.match(/^\s{0,3}(\x60{3,}|~{3,})\s*([\w+#.-]*)/);
  if(f){flush();const body=[];const marker=f[1];while(++i<lines.length){const end=lines[i].match(/^\s{0,3}(\x60{3,}|~{3,})\s*$/);if(end&&end[1][0]===marker[0]&&end[1].length>=marker.length)break;body.push(lines[i])}blockCode(body,f[2]);continue}
  if(/^\s*(?:\$\$|\\\[)/.test(l)){flush();const isDollar=l.trim().startsWith('$$'),end=isDollar?'$$':'\\]';let body=l.trim().slice(2),at=body.indexOf(end);if(at>=0)body=body.slice(0,at);else while(++i<lines.length){at=lines[i].indexOf(end);if(at>=0){body+=' '+lines[i].slice(0,at);break}body+=' '+lines[i]}count('math');add(o.math==='skip'?'Equation omitted.':'Equation: '+mathSpeech(body),'math');continue}
  if(l.includes('|')&&tableRule(lines[i+1])){flush();const heads=splitCells(l);count('tables');add('Table. Columns: '+heads.join(', '),'table');i++;
   while(i+1<lines.length&&lines[i+1].includes('|')&&lines[i+1].trim()){const cells=splitCells(lines[++i]);add(cells.map((c,j)=>(heads[j]?heads[j]+': ':'')+(c||'empty')).join('; '),'table')}continue}
  const h=l.match(/^\s{0,3}#{1,6}(?:\s+|$)(.*?)(?:\s+#+\s*)?$/);if(h){flush();count('headings');add(inline(h[1]),'heading');continue}
  if(i+1<lines.length&&/^\s{0,3}(?:=+|-+)\s*$/.test(lines[i+1])&&!/^\s*[-*_]{3,}\s*$/.test(l)){flush();count('headings');add(inline(l),'heading');i++;continue}
  if(/^\s{0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(l)){flush();count('rules');continue}
  const q=l.match(/^\s{0,3}(?:>\s*)+(.*)$/);if(q){flush();count('quotes');let body=q[1];const alert=body.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);if(alert)body=alert[1][0]+alert[1].slice(1).toLowerCase()+'. '+alert[2];add(inline(body),'quote');continue}
  const item=l.match(/^\s*(?:([-+*])|(\d{1,9})[.)])\s+(.*)$/);
  if(item){flush();count('list items');let body=item[3],prefix=item[2]?item[2]+'. ':'';const task=body.match(/^\[([ xX])\]\s*(.*)$/);if(task){count('tasks');prefix+=task[1]===' '?'To do: ':'Completed: ';body=task[2]}add(prefix+inline(body),'list');continue}
  if(/^(?: {4}|\t)\S/.test(l)&&!paragraph.length){const body=[l.trimStart()];while(i+1<lines.length&&/^(?: {4}|\t)\S/.test(lines[i+1]))body.push(lines[++i].trimStart());blockCode(body,'');continue}
  paragraph.push(l.trim());
 }
 flush();
 if(usedNotes.size){for(const k of usedNotes)add('Footnote: '+inline(footnotes.get(k)),'footnote')}
 return {blocks,text:blocks.map(x=>x.text).join('\n\n'),counts};
}
// Keep words intact where possible; preserve paragraph/sentence boundaries and
// limit every chunk, including unusually long URLs or unbroken Unicode text.
function chunks(text,{first=120,target=240,max=320}={}){
 max=Math.max(32,Math.floor(max));first=Math.min(max,Math.max(24,first));target=Math.min(max,Math.max(32,target));
 const out=[],source=String(text).trim();let pos=0;
 // Scan with a cursor instead of repeatedly slicing the entire remainder.
 while(pos<source.length){
  const aim=out.length?target:first,remaining=source.length-pos;
  if(remaining<=aim){out.push(source.slice(pos));break}
  const cap=Math.min(max,aim),sample=source.slice(pos,pos+cap+1);let cut=0;
  for(const m of sample.matchAll(/(?:[.!?…](?:["'”’)]*)\s+|\n{2,})/g)){
   if(m.index>aim*.38&&m.index+m[0].length<=cap)cut=m.index+m[0].length;
  }
  if(!cut)for(const m of sample.matchAll(/[,;:]\s+/g)){if(m.index>aim*.55&&m.index+m[0].length<=cap)cut=m.index+m[0].length}
  if(!cut){const m=sample.match(/\s+\S*$/);cut=m&&m.index>0?m.index:cap}
  if(cut>0&&/[\uD800-\uDBFF]/.test(source[pos+cut-1])&&/[\uDC00-\uDFFF]/.test(source[pos+cut]))cut--;
  if(!cut)cut=cap;
  const part=source.slice(pos,pos+cut).trim();if(part)out.push(part);pos+=cut;
  while(pos<source.length&&/\s/.test(source[pos]))pos++;
 }
 return out;
}
// The policy tracks measured synthesis cost in playback seconds (including
// decoding). Use hysteresis, not a hard 20-second stop/start loop.
function bufferPolicy(mode='balanced'){
 const floor=mode==='fast'?0:mode==='smooth'?25:12;
 const cap=mode==='fast'?45:mode==='smooth'?120:90;
 let samples=[],seconds=0,wall=0,chars=0,peak=0;
 return {
  observe(audioSeconds,wallSeconds,characters){
   if(!(audioSeconds>0&&wallSeconds>=0))return;
   seconds+=audioSeconds;wall+=wallSeconds;chars+=Math.max(0,characters||0);
   samples.push(wallSeconds/audioSeconds);if(samples.length>8)samples.shift();
   peak=Math.max(peak*.88,wallSeconds);
  },
  get ratio(){return seconds?wall/seconds:0},
  get recent(){return samples.length?Math.max(...samples):0},
  get observed(){return samples.length},
  goal(remainingChars=0,recovering=false){
   // If inference is slower than playback, initial audio must cover the
   // forecast deficit. A capped stream cannot guarantee this for long docs.
   const remaining=chars?remainingChars*seconds/chars:0;
   const ratio=Math.max(this.ratio, this.recent*.85);
   const deficit=Math.max(0,ratio-1)*remaining;
   const reserve=Math.max(floor,Math.min(cap,peak*2.5),Math.min(cap,deficit+floor));
   return Math.min(cap,recovering?Math.max(reserve,20,peak*3):reserve);
  },
  watermarks(){const high=Math.min(cap,Math.max(mode==='fast'?30:60,peak*4,this.recent>1?cap:0));return {high,low:high*.55}}
 };
}
function wavHeader(rate,bytes){
 if(!Number.isInteger(rate)||rate<8000||rate>192000||bytes<0||bytes>0xffffffff-36||bytes%2)throw Error('Invalid or oversized WAV');
 const h=new ArrayBuffer(44),v=new DataView(h),word=(at,x)=>{for(let i=0;i<x.length;i++)v.setUint8(at+i,x.charCodeAt(i))};
 word(0,'RIFF');v.setUint32(4,36+bytes,true);word(8,'WAVE');word(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);word(36,'data');v.setUint32(40,bytes,true);return h;
}
// Remove only abnormally long leading/trailing silence on independently
// synthesized chunks. Preserve sentence rhythm; never trim streaming packets
// or internal pauses. A quiet/all-silent clip is left intact.
function edgeSilence(samples,rate){
 const window=Math.max(1,Math.round(rate*.01)),threshold=.0025;
 if(samples.length<rate*.45)return [0,samples.length];
 const quiet=(a,b)=>{let sum=0;for(let i=a;i<b;i++)sum+=samples[i]*samples[i];return Math.sqrt(sum/Math.max(1,b-a))<threshold};
 let start=0,end=samples.length;
 while(start+window<end&&quiet(start,start+window))start+=window;
 while(end-window>start&&quiet(end-window,end))end-=window;
 if(end-start<rate*.05)return [0,samples.length];
 const left=start>rate*.25?Math.max(0,start-Math.round(rate*.08)):0;
 const right=samples.length-end>rate*.30?Math.min(samples.length,end+Math.round(rate*.12)):samples.length;
 return [left,right];
}
function packPCM(samples){
 const bytes=new Uint8Array(samples.length*2),v=new DataView(bytes.buffer);
 for(let i=0;i<samples.length;i++){const x=Math.max(-1,Math.min(1,samples[i]));v.setInt16(i*2,x<0?x*32768:x*32767,true)}
 return bytes;
}
// Full preparation writes PCM incrementally to an origin-private temporary
// file when possible. Fallback is bounded memory, never unbounded float PCM.
// Only the final WAV is exposed to the media element; no model runs during playback.
async function createSpool(storage,{memoryLimit=96*1024*1024,diskLimit=1024*1024*1024}={}){
 let dir,handle,writer,name,parts=[],bytes=0,rate=0,closed=false,disposed=false;
 try{
  if(storage?.getDirectory){
   dir=await storage.getDirectory();name='tts-temp-'+Date.now()+'-'+Math.random().toString(36).slice(2)+'.wav';
   handle=await dir.getFileHandle(name,{create:true});writer=await handle.createWritable();await writer.write(new Uint8Array(44));
  }
 }catch(e){try{await writer?.abort()}catch{};try{if(dir&&name)await dir.removeEntry(name)}catch{};dir=handle=writer=null}
 const onDisk=!!writer;
 const clean=async()=>{if(disposed)return;disposed=true;parts=[];if(writer&&!closed)try{await writer.abort()}catch{};if(dir&&name)try{await dir.removeEntry(name)}catch{}};
 return {
  onDisk,get bytes(){return bytes},get rate(){return rate},
  async append(pcm,sampleRate){
   if(disposed||closed)throw Error('Audio spool closed');
   if(rate&&rate!==sampleRate)throw Error('Audio sample rate changed during preparation');
   rate=sampleRate;const packed=packPCM(pcm);
   if(bytes+packed.length>(onDisk?diskLimit:memoryLimit))throw Error('Prepared audio exceeds '+(onDisk?'the 1 GiB temporary file limit':'the 96 MiB memory limit')+'. Split the document or use adaptive streaming.');
   if(writer)await writer.write(packed);else parts.push(packed);bytes+=packed.length;
  },
  async finish(){
   if(disposed||closed||!bytes)throw Error('No prepared audio available');
   const header=wavHeader(rate,bytes);
   if(writer){await writer.seek(0);await writer.write(header);await writer.close();closed=true;return handle.getFile()}
   closed=true;const out=new Blob([header,...parts],{type:'audio/wav'});parts=[];return out;
  },
  dispose:clean
 };
}
// Serializes work for a single model; a rejected task never poisons the queue.
function serial(){let tail=Promise.resolve();return fn=>{const job=tail.then(fn);tail=job.catch(()=>{});return job}}
const api={prepare,chunks,serial,defaults,codeSpeech,mathSpeech,bufferPolicy,wavHeader,packPCM,createSpool,edgeSilence};
if(typeof module==='object'&&module.exports)module.exports=api;else root.MarkdownSpeech=api;
})(typeof globalThis!=='undefined'?globalThis:this);
