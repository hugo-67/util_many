/* Same-origin, model-free Markdown preparation worker. */
'use strict';
importScripts('./tts_markdown_speech.js');
self.onmessage=e=>{try{const {text,counts}=self.MarkdownSpeech.prepare(e.data.text,e.data.options);self.postMessage({result:{text,counts}})}catch(err){self.postMessage({error:err.message||String(err)})}};
