/* Run: node tests/tts_model_comparison/test_buffering.cjs */
'use strict';
const assert=require('node:assert/strict');
const {bufferPolicy,createSpool,edgeSilence,chunks,wavHeader}=require('../../tts_markdown_speech.js');
(async()=>{
 const policy=bufferPolicy('balanced');
 assert.equal(policy.goal(10000),12);
 policy.observe(10,16,100);
 assert.equal(policy.goal(10000),90,'Slow device must prebuffer the forecast deficit (bounded)');
 assert.ok(policy.goal(100,true)>=20);
 assert.ok(policy.watermarks().high>policy.watermarks().low);
 const fast=bufferPolicy('fast');fast.observe(10,1,100);assert.ok(fast.goal(1000)<12);
 const samples=new Float32Array(24000);samples.fill(.15,8400,15600);
 const [a,b]=edgeSilence(samples,24000);
 assert.ok(a>0&&b<samples.length&&a<8400&&b>15600,'Trim excessive outer silence only');
 assert.deepEqual(edgeSilence(new Float32Array(24000),24000),[0,24000]);
 const input='A complete sentence with a natural boundary. '.repeat(20000).trim();
 const parts=chunks(input,{first:120,target:280,max:300});
 assert.equal(parts.join(' '),input);assert.ok(parts.every(x=>x.length<=300));
 const memory=await createSpool(null,{memoryLimit:16});
 await memory.append(Float32Array.of(0,.5,-.5),24000);
 await assert.rejects(memory.append(new Float32Array(10),24000),/limit/);
 const blob=await memory.finish(),bytes=new DataView(await blob.arrayBuffer());
 assert.equal(blob.size,50);assert.equal(bytes.getUint32(40,true),6);assert.equal(bytes.getUint32(24,true),24000);
 await memory.dispose();
 // A mocked OPFS implementation exercises header rewrite and file deletion.
 let file=new Uint8Array(1000),pos=0,size=0,removed=0,closed=0;
 const dir={async getFileHandle(){return {
  async createWritable(){return {async write(data){const x=data instanceof Uint8Array?data:new Uint8Array(data);file.set(x,pos);pos+=x.length;size=Math.max(size,pos)},async seek(n){pos=n},async close(){closed++},async abort(){}}},
  async getFile(){return new Blob([file.slice(0,size)],{type:'audio/wav'})}
 }},async removeEntry(){removed++}};
 const disk=await createSpool({getDirectory:async()=>dir},{diskLimit:100});
 assert.equal(disk.onDisk,true);await disk.append(Float32Array.of(.1,.2),24000);await disk.append(Float32Array.of(-.1),24000);
 const audio=await disk.finish();assert.equal(closed,1);assert.equal(audio.size,50);
 const data=new DataView(await audio.arrayBuffer());assert.equal(data.getUint32(40,true),6);assert.equal(data.getInt16(44,true),3276);
 await disk.dispose();await disk.dispose();assert.equal(removed,1);
 assert.equal(new DataView(wavHeader(24000,6)).getUint32(40,true),6);
 console.log('PASS adaptive reserve, hysteresis, long chunking, edge silence, bounded memory and disk WAV spool');
})().catch(e=>{console.error(e);process.exitCode=1});
