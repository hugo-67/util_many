// Makes vendor/sync_player.plain.js from the unchanged vendor/sync_player.js.
//   node tests/vidau_sync_viewer/make_plain_sync_player.cjs
// Pages opened from disk can't load script modules, so the plain version only drops the word "export" and hangs the same
// functions on Vidau.syncPlayer. sync_player_test.cjs fails when the two files no longer belong together.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const dir = path.resolve(__dirname, '../../vidau_sync_viewer/vendor');

function plain(source) {
  const names = [...source.matchAll(/^export (?:function|class) (\w+)/gm)].map(m => m[1]);
  const body = source.replace(/^export (?=function|class)/gm, '');
  if (/^\s*(import|export)\b/m.test(body)) throw Error('sync_player.js uses a form of import or export that this script does not know.');
  return '// MADE BY tests/vidau_sync_viewer/make_plain_sync_player.cjs FROM sync_player.js. DO NOT EDIT.\n' +
    '(function (root) {\n\'use strict\';\n' + body +
    `\nroot.Vidau = root.Vidau || {};\nroot.Vidau.syncPlayer = { ${names.join(', ')} };\n})(typeof self !== 'undefined' ? self : globalThis);\n`;
}
module.exports = { plain, dir };
if (require.main === module) {
  fs.writeFileSync(path.join(dir, 'sync_player.plain.js'), plain(fs.readFileSync(path.join(dir, 'sync_player.js'), 'utf8')));
  console.log('sync_player.plain.js written');
}
