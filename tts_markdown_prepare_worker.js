/* Same-origin, model-free Markdown preparation worker. */
'use strict';
importScripts('./tts_markdown_speech.js');
self.onmessage=e=>{try{self.postMessage({result:self.MarkdownSpeech.prepare(e.data.text,e.data.options)})}catch(err){self.postMessage({error:err.message||String(err)})}};
