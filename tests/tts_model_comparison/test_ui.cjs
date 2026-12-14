/* Offline controller regression; run: node tests/tts_model_comparison/test_ui.cjs
 * Uses the actual HTML JS and Markdown helper; no model/CDN/browser required.
 * Audio clock and speech/inference adapters are mocked; not a mobile performance test.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const MarkdownSpeech=require('../../tts_markdown_speech.js');
const html=fs.readFileSync(path.resolve(__dirname,'../../tts_model_comparison.html'),'utf8');
const code=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
assert.ok(code&&code.length>10000);assert.match(html,/Programmer Reference Summary/);assert.match(html,/<meta name="description"/);assert.match(html,/<meta name="keywords"/);
for(const name of ['browser','kitten','pocket7','pocket18','kokoro','piper','espeak'])assert.ok(html.includes('value="'+name+'"'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,ms=2500){const deadline=Date.now()+ms;while(!fn()){if(Date.now()>deadline)throw Error('Timeout: '+label);await sleep(5)}}
const elements=new Map(),spoken=[],requested=[],workers=[],docWorkers=[],scheduled=[],gen=[],mediaStarts=[];
class El{
 constructor(id){Object.assign(this,{id,value:'',textContent:'',className:'',disabled:false,hidden:false,checked:false,options:[],style:{},handlers:{},children:[],scrollHeight:0,scrollTop:0})}
 addEventListener(t,fn){(this.handlers[t]??=[]).push(fn)}
 fire(t,props={}){for(const fn of this.handlers[t]||[])fn({target:this,preventDefault(){},...props})}
 replaceChildren(...children){this.children=[...children];this.options=[...children];this.value=children[0]?.value||''}
 append(...children){this.children.push(...children);this.options.push(...children);if(!this.value)this.value=children[0]?.value||''}
 removeAttribute(name){this[name]=''}
 get selectedOptions(){return this.options.filter(x=>x.value===this.value)}
 click(){this.onclick?.()}
}
const el=id=>elements.get(id)||(elements.set(id,new El(id)),elements.get(id));
el('text').value='A local TTS smoke test';el('speed').value='1';el('inputMode').value='markdown';el('keepWav').checked=true;el('bufferMode').value='fast';
const voices=[{voiceURI:'en',name:'English',lang:'en-US',localService:true},{voiceURI:'uk',name:'British',lang:'en-GB',localService:true}];
let nativeQueue=[],nativeActive=null,nativeTimer=null,nativePaused=false,maxNative=0;
function nativePump(){if(nativePaused||nativeTimer)return;if(!nativeActive)nativeActive=nativeQueue.shift();if(!nativeActive)return;const u=nativeActive;u.onstart?.();nativeTimer=setTimeout(()=>{nativeTimer=null;nativeActive=null;u.onend?.();nativePump()},12)}
const speech={getVoices:()=>voices,addEventListener(){},removeEventListener(){},cancel(){clearTimeout(nativeTimer);nativeTimer=null;nativeQueue=[];nativeActive=null;nativePaused=false},pause(){nativePaused=true;clearTimeout(nativeTimer);nativeTimer=null},resume(){nativePaused=false;nativePump()},speak(u){spoken.push(u.text);nativeQueue.push(u);maxNative=Math.max(maxNative,nativeQueue.length+(nativeActive?1:0));nativePump()}};
class Audio{constructor(){this.duration=1;this.timer=null}pause(){clearTimeout(this.timer)}load(){}removeAttribute(){}play(){mediaStarts.push({generated:gen.length,at:Date.now()});this.timer=setTimeout(()=>this.onended?.(),50);return Promise.resolve()}}
class FakeAudioContext{
 constructor(){this.state='running';this.epoch=Date.now();this.offset=0;this.sampleRate=24000;this.destination={};this.sources=new Set()}
 get currentTime(){return this.offset+(this.state==='running'?(Date.now()-this.epoch)/1000:0)}
 resume(){if(this.state!=='running'){this.epoch=Date.now();this.state='running';for(const s of this.sources)s.arm()}return Promise.resolve()}
 suspend(){if(this.state==='running'){this.offset=this.currentTime;this.state='suspended';for(const s of this.sources)clearTimeout(s.timer)}return Promise.resolve()}
 close(){return this.suspend()}
 createBuffer(c,n,r){const data=Array.from({length:c},()=>new Float32Array(n));return{duration:n/r,length:n,sampleRate:r,numberOfChannels:c,getChannelData:i=>data[i],copyToChannel:(x,i)=>data[i].set(x)}}
 decodeAudioData(){return Promise.resolve(this.createBuffer(1,2400,24000))}
 createBufferSource(){const ctx=this;const src={playbackRate:{value:1},connect(){},arm(){clearTimeout(this.timer);if(ctx.state!=='running'||this.stopped)return;this.timer=setTimeout(()=>{ctx.sources.delete(this);this.onended?.()},Math.max(0,(this.end-ctx.currentTime)*1000))},start(at){this.at=at;this.end=at+this.buffer.duration/this.playbackRate.value;scheduled.push({at,end:this.end,wall:Date.now(),src:this});ctx.sources.add(this);this.arm()},stop(){this.stopped=true;clearTimeout(this.timer);ctx.sources.delete(this);this.onended?.()}};return src}
}
let generating=0,maxConcurrent=0,delay=6,pocketWorks=false;
const kitten={KittenTTS:{async create(){return {async generate(text,opts){const item={text,voice:opts.voice,begin:Date.now()};gen.push(item);generating++;maxConcurrent=Math.max(maxConcurrent,generating);await sleep(delay);generating--;item.end=Date.now();return{wavData:()=>new Uint8Array(44)}},dispose(){}}}}};
class Worker{
 constructor(url,options){this.url=url;this.options=options;this.messages=[];this.dead=false;(url.includes('markdown_prepare')?docWorkers:workers).push(this)}
 send(data){if(!this.dead)this.onmessage?.({data})}
 postMessage(m){this.messages.push(m);if(this.url.includes('markdown_prepare')){setTimeout(()=>this.send({result:MarkdownSpeech.prepare(m.text,m.options)}),1);return}if(m.type==='load'){setTimeout(()=>{if(!pocketWorks)this.send({type:'error',error:'Pocket mock model unavailable'});else{this.send({type:'voices_loaded',voices:['alba','jean'],defaultVoice:'alba'});this.send({type:'bundle_loaded',sampleRate:24000});this.send({type:'loaded'})}},1)}
 if(m.type==='generate'){const id=m.data.requestId;setTimeout(()=>this.send({type:'audio_chunk',requestId:id,data:new Float32Array(1200)}),3);setTimeout(()=>this.send({type:'stream_ended',requestId:id}),5)}
 if(m.type==='stop'){const id=m.data.requestId;setTimeout(()=>this.send({type:'audio_chunk',requestId:id,data:new Float32Array(1200)}),8);setTimeout(()=>this.send({type:'stream_ended',requestId:id,canceled:true}),9)}
 }
 terminate(){this.dead=true}
}
const mem=new Map(),clipboard=[];
const scope={MarkdownSpeech,Worker,document:{getElementById:el,head:{append(s){setTimeout(()=>s.onerror?.(),1)}},body:{append(){}},createElement:id=>new El(id)},window:{AudioContext:FakeAudioContext,speechSynthesis:speech,KittenTTSWeb:kitten,addEventListener(){}},Audio,AudioContext:FakeAudioContext,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},speechSynthesis:speech,navigator:{platform:'test',hardwareConcurrency:2,deviceMemory:4,storage:{estimate:async()=>({usage:0})},clipboard:{writeText:async x=>clipboard.push(x)}},crossOriginIsolated:false,localStorage:{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)},fetch:async u=>{requested.push(u);throw Error('No network in smoke test')},Blob,Float32Array,Uint8Array,ArrayBuffer,DataView,Set,Map,WeakMap,URL:class{static createObjectURL(){return 'blob:mock'}static revokeObjectURL(){}constructor(u){this.href=u;this.protocol='https:';this.pathname='/7m/';this.username='';this.password=''}},Option:class{constructor(t,v){this.textContent=t;this.value=v}},performance:{now:()=>Date.now()},setTimeout,clearTimeout,console:{info(){},warn(){}}};
vm.runInNewContext(code+'\n;globalThis.testState=()=>({session,activeRead});',scope,{filename:'tts_model_comparison.js'});
const state=()=>scope.testState();
const select=async id=>{el('engine').value=id;el('engine').fire('change');await until(()=>!state().session.loading&&!state().session.speaking,'selection '+id)};
const finished=()=>!state().session.speaking&&!state().session.busy;
(async()=>{
 assert.equal(requested.length,0);assert.equal(workers.length,0);
 await select('browser');assert.ok(spoken.some(t=>t.includes('Browser native TTS')));
 el('voice').value='uk';el('voice').fire('change');await until(()=>!state().session.voiceLoading&&finished(),'voice preview');assert.ok(spoken.some(t=>t.includes('British')));
 el('play').onclick();await until(finished,'plain sample');assert.ok(spoken.some(t=>t.includes('A local T T S smoke test')));
 const imported='# Heading\n\n**Useful** content.\n\n- [x] Complete.';
 el('markdownFile').files=[{name:'demo.md',size:100,text:async()=>imported}];el('markdownFile').fire('change');await until(()=>el('text').value===imported,'file import');assert.equal(el('inputMode').value,'markdown');assert.equal(el('bufferMode').value,'full');
 await el('previewSpeech').onclick();assert.ok(el('speechPreview').textContent.includes('Completed: Complete'));assert.ok(!el('speechPreview').textContent.includes('**'));await el('copySpeech').onclick();assert.ok(clipboard[0].includes('Useful content'));
 el('inputMode').value='plain';el('inputMode').fire('change');await el('previewSpeech').onclick();assert.ok(el('speechPreview').textContent.includes('**Useful**'));
 el('dropzone').fire('drop',{dataTransfer:{files:[{name:'drop.md',size:20,text:async()=> '# Dropped'}]}});await until(()=>el('text').value==='# Dropped','drag drop');
 el('markdownFile').files=[{name:'big.md',size:3*1024*1024,text:async()=>{throw Error('must not read oversized file')}}];el('markdownFile').fire('change');assert.match(el('fileInfo').textContent,/exceeds/i);
 const passage=('A complete sentence with enough words for a natural break. ').repeat(32).trim();el('text').value='# Reading\n\n'+passage;
 const nativeStart=spoken.length;el('play').onclick();await until(finished,'native multi-chunk');assert.ok(spoken.length-nativeStart>2);assert.ok(maxNative<=2);assert.ok(!spoken.slice(nativeStart).join(' ').includes('#'));
 await select('kitten');el('bufferMode').value='fast';const baseSchedule=scheduled.length,baseGen=gen.length;
 el('text').value=passage;el('play').onclick();
 await until(()=>scheduled.length>=baseSchedule+2,'two audio chunks scheduled');
 const first=scheduled[baseSchedule],second=scheduled[baseSchedule+1];
 assert.ok(Math.abs(second.at-first.end)<0.00001,'Adjacent audio buffers must be contiguous');
 assert.ok(gen[baseGen+1].begin-first.wall<100,'Next synthesis must begin before first playback ends');
 el('pause').onclick();const prepared=gen.length;await sleep(35);assert.equal(gen.length,prepared,'Pause must not request more chunks');el('resume').onclick();
 await until(finished,'all WAV chunks',4000);assert.ok(state().session.generated instanceof Blob);assert.ok(state().session.generated.size>44);assert.equal(maxConcurrent,1);
 // Balanced startup retains a short passage until its initial buffer is
 // ready. The short-document flush must still play it, even under 4 seconds.
 el('bufferMode').value='balanced';el('keepWav').checked=false;delay=25;
 const pre=scheduled.length;el('text').value=('This is a sentence for startup buffering. ').repeat(12);el('play').onclick();
 await until(()=>state().activeRead?.pending.length>0,'initial prebuffer');
 assert.equal(scheduled.length,pre,'No playback before the selected initial buffer');
 await until(finished,'short prebuffered document');assert.ok(scheduled.length>pre);assert.equal(state().session.generated,null);
 // Deliberately starve streaming: after the initial gap, the reader must
 // collect a reserve rather than restarting a tiny fragment every chunk.
 el('bufferMode').value='fast';el('keepWav').checked=false;delay=190;
 const starveSchedule=scheduled.length;
 el('text').value=('A sentence deliberately testing slow synthesis and rebuffering. ').repeat(19);el('play').onclick();
 await until(finished,'slow stream recovery',7000);
 const starved=scheduled.slice(starveSchedule);assert.ok(starved.length>3);
 let gaps=0;for(let i=1;i<starved.length;i++)if(starved[i].at-starved[i-1].end>.025)gaps++;
 assert.equal(gaps,1,'Recover once, instead of producing a pause after every chunk');
 assert.match(el('readProgress').textContent,/1 buffer gaps/);
 // Full mode must not start playback until all chunks have been generated,
 // even if synthesis is much slower than the mock audio duration.
 el('bufferMode').value='full';el('keepWav').checked=true;delay=140;
 const beforeFull=gen.length,beforeMedia=mediaStarts.length,beforeSchedule=scheduled.length;
 el('text').value=('A Markdown sentence for a slow phone. ').repeat(20);el('play').onclick();
 await until(()=>gen.length>beforeFull,'full preparation started');assert.equal(mediaStarts.length,beforeMedia);
 await until(finished,'complete preparation and playback',6000);assert.equal(mediaStarts.length,beforeMedia+1);assert.equal(mediaStarts.at(-1).generated,gen.length);assert.equal(scheduled.length,beforeSchedule);assert.ok(gen.length-beforeFull>1);assert.ok(state().session.generated.size>44);
 el('bufferMode').value='fast';el('keepWav').checked=true;
 // Stop while the non-cancelable model is generating, then restart. Its late
 // result must be discarded and a second inference must never overlap it.
 delay=45;el('text').value='First canceled document';const g0=gen.length,s0=scheduled.length;el('play').onclick();await until(()=>gen.length>g0,'in-flight generation');el('stop').onclick();el('text').value='Second document';el('play').onclick();await until(finished,'restart after cancellation');assert.equal(scheduled.length,s0+1);assert.equal(maxConcurrent,1);
 await select('pocket7');assert.match(el('status').textContent,/no confirmed compatible/i);assert.equal(requested.length,0);assert.equal(el('play').disabled,true);
 await select('pocket18');assert.equal(workers[0].url,'./tts_pocket18_worker.js');assert.match(el('status').textContent,/Pocket mock model unavailable/i);assert.equal(el('play').disabled,true);
 pocketWorks=true;await select('pocket18');const worker=workers[workers.length-1];assert.ok(worker.messages.some(m=>m.type==='generate'&&m.data.requestId));
 const p0=scheduled.length;el('text').value='Streamed local speech.';el('play').onclick();await until(finished,'Pocket streaming');assert.equal(scheduled.length,p0+1);
 el('text').value='Stopped Pocket document';el('play').onclick();await until(()=>worker.messages.filter(m=>m.type==='generate').length>=3,'Pocket generation started');el('stop').onclick();const count=scheduled.length;el('text').value='Replacement Pocket document';el('play').onclick();await until(finished,'Pocket restart after cancellation');await sleep(30);assert.equal(scheduled.length,count+1,'Only the replacement request may schedule new audio');
 // Long Markdown uses the preparation worker and caches its result; no model
 // work is required merely to import or preview the document.
 const large='# Long upload\n\n'+('This is a paragraph with **bold** words.\n\n').repeat(1000);
 const oldGen=gen.length;
 el('markdownFile').files=[{name:'long.md',size:large.length,text:async()=>large}];el('markdownFile').fire('change');
 await until(()=>el('text').value===large,'large Markdown import');
 await el('previewSpeech').onclick();assert.ok(el('speechPreview').textContent.includes('bold words'));assert.ok(!el('speechPreview').textContent.includes('**bold**'));assert.equal(gen.length,oldGen);
 assert.equal(docWorkers.length,1,'Import and preview reuse one worker preparation');
 console.log('PASS UI: Markdown import defaults to complete audio, slow synthesis finishes before media playback, adaptive/native queues, cancellation and Pocket IDs');
})().catch(e=>{console.error(e);process.exitCode=1});
