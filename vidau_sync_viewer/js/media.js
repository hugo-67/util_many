// Opening folders and files. Files are only ever read.
(function (root) {
'use strict';
const Vidau = root.Vidau = root.Vidau || {};
const LARGEST_TEXT = 64 * 2 ** 20;      // sync tables are small; detections get their own reader in step 5
const WANTED = new Set(['session_sync.csv', 'session_sync.json', 'sync_delay.csv']);

/** A dropped folder comes as entries that have to be walked. Hidden files are left out. */
async function walk(entry, before = '') {
  const path = before + entry.name;
  if (entry.isFile) return [{ path, file: await new Promise((ok, no) => entry.file(ok, no)) }];
  if (!entry.isDirectory || entry.name.startsWith('.')) return [];
  const reader = entry.createReader(), all = [];
  for (;;) { const some = await new Promise((ok, no) => reader.readEntries(ok, no)); if (!some.length) break; all.push(...some); }     // Chrome gives 100 at a time
  return (await Promise.all(all.map(e => walk(e, path + '/')))).flat();
}

/** Must be called inside the drop event: the list of items is empty afterwards. */
function dropped(transfer) {
  const entries = [...transfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  if (entries.length) return Promise.all(entries.map(e => walk(e))).then(lists => lists.flat());
  return Promise.resolve(chosen(transfer.files));
}

const chosen = list => [...list].map(file => ({ path: file.webkitRelativePath || file.name, file }));

/** Adds the text of the files that readSession needs. */
async function withText(items) {
  return Promise.all(items.map(async i => WANTED.has(Vidau.files.baseName(i.path)) && i.file && i.file.size <= LARGEST_TEXT ? { ...i, text: await i.file.text() } : i));
}

Vidau.media = { dropped, chosen, withText };
})(typeof self !== 'undefined' ? self : globalThis);
