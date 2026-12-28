// Loads the viewer's plain scripts for Node, in the order of index.html.
'use strict';
const path = require('node:path'), dir = path.resolve(__dirname, '../../vidau_sync_viewer');
for (const f of ['js/time.js', 'vendor/sync_player.plain.js', 'js/session_files.js', 'js/made_up_session.js']) require(path.join(dir, f));
module.exports = { ...globalThis.Vidau, dir };
