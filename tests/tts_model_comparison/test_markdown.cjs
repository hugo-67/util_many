/* Run: node tests/tts_model_comparison/test_markdown.cjs */
'use strict';
const assert=require('node:assert/strict');
const {prepare,chunks,serial}=require('../../tts_markdown_speech.js');
const tick='\x60',fence=tick.repeat(3);
function has(s,x){assert.ok(s.includes(x),JSON.stringify(x)+' missing from '+s)}
function lacks(s,x){assert.ok(!s.includes(x),JSON.stringify(x)+' unexpectedly in '+s)}
const sample=[
'---','title: Metadata','---','# Heading','',
'**Bold** and _italic_ with ~~obsolete~~ text and [guide](https://example.com/path).',
'![A dolphin](photo.png) and [reference][ref].','[ref]: https://example.org/page',
'> [!WARNING] Check the result.','',
'1. First','2. Second','- [x] Finished','- [ ] Pending','',
'| Metric | Value |','| :--- | ---: |','| GPU | 8 GB |','| '+tick+'a|b'+tick+' | 12.5% |','',
fence+'python','print("hi")',fence,'',
'Use '+tick+'python -m http.server'+tick+' and '+tick+'my_file.jsonl'+tick+'.',
'Date 2026-12-11; 5–10; 25°C; e.g. 3 GHz and x ≤ 5.',
'Math $x^2 + 2 = 5$ and \\(\\frac{a}{b}\\).','',
'$$','\\sqrt{x} = 2','$$','',
'Note[^1].','[^1]: Additional information.',
'<!-- not spoken -->','<script>alert("not spoken")</script>','Visible &amp; audible.',
'---','Last sentence.'
].join('\n');
const d=prepare(sample);
for(const x of ['Heading.','Bold and italic','guide','Image: A dolphin','reference','Warning. Check','1. First','Completed: Finished','To do: Pending','Metric: G P U; Value: 8 gigabytes','Metric: a pipe b; Value: 12.5 percent','Code block, python. Omitted, 1 line.','python dash m http dot server','my underscore file dot jsonl','December 11, 2026','5 to 10','25 degrees Celsius','3 gigahertz','less than or equal to','x squared plus 2 equals 5','divided by','square root of x','Footnote: Additional information','Visible and audible','Last sentence'])has(d.text,x);
for(const x of ['Metadata','obsolete','https://','print("hi")','not spoken','[^1]','**Bold**'])lacks(d.text,x);
assert.equal(d.counts.tables,1);
const alternate=prepare(sample,{code:'read',links:'host',math:'skip',images:'skip',strikes:'read'}).text;
for(const x of ['obsolete','example dot com','print','open parenthesis','equation omitted','Equation omitted'])has(alternate,x);
lacks(alternate,'A dolphin');
const skipped=prepare(fence+'js\nlet x = 2;\n'+fence,{code:'skip'});assert.equal(skipped.text,'');
has(prepare('Title\n====\n\nNext').text,'Title.');
has(prepare('escaped \\*literal\\* and snake_case').text,'*literal* and snake_case');
has(prepare(fence+'html\n<!-- keep this -->\n'+fence,{code:'read'}).text,'keep this');
has(prepare('Costs $5 and $10.').text,'5 dollars and 10 dollars');
has(prepare('$x^{20}$ and 2e-3').text,'x to the power of 20');
has(prepare('$x^{20}$ and 2e-3').text,'2 times ten to the power of minus 3');
has(prepare('Use '+tick+'<script>example'+tick+' now.').text,'script greater than example now');
const large=('This is a complete sentence with enough words to span chunks. ').repeat(1800).trim();
const p=chunks(large,{first:100,target:230,max:250});assert.ok(p.length>100);assert.ok(p[0].length<=100);assert.ok(p.every(x=>x.length<=250&&x.length>0));assert.equal(p.join(' '),large);
const long='🐬'.repeat(250);assert.equal(chunks(long,{first:91,target:93,max:95}).join(''),long);
assert.deepEqual(chunks('   '),[]);
(async()=>{
 const q=serial(),events=[];let release;
 const a=q(async()=>{events.push('a');await new Promise(r=>release=r);events.push('A');throw Error('expected')}).catch(()=>{});
 const b=q(()=>events.push('b'));await Promise.resolve();assert.deepEqual(events,['a']);release();await Promise.all([a,b]);assert.deepEqual(events,['a','A','b']);
 console.log('PASS Markdown normalization, policies, Unicode/large chunks, serial model work');
})().catch(e=>{console.error(e);process.exitCode=1});
