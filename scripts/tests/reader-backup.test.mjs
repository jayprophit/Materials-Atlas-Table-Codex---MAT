import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareReaderBackup } from '../../book/modules/reader-backup.mjs';
import { importReaderData } from '../../book/modules/reading-memory.mjs';
import { storage } from '../../book/modules/storage.mjs';

const now = '2026-12-29T20:00:00.000Z';
const bookmark = { id:'b1', chapterId:'README.md', heading:'Chapter', record:null, createdAt:now };
const note = { id:'n1', chapterId:'README.md', text:'Unchanged', heading:null, record:null, createdAt:now, updatedAt:now };

test('malformed later sections, invalid records and duplicate keys cause zero writes', async () => {
  const original = storage.putMany;
  let writes=0;
  storage.putMany = async () => { writes++; };
  try {
    for(const bad of [
      {version:1,bookmarks:[bookmark],notes:{invalid:true}},
      {version:1,bookmarks:[bookmark],notes:[{...note,text:null}]},
      {version:1,bookmarks:[bookmark,bookmark]},
      {version:1,readingPositions:[{chapterId:'README.md',scrollPct:101,updatedAt:now}]},
      {version:1,preferences:[{name:'theme'}]},
      null,
    ]) await assert.rejects(importReaderData(JSON.stringify(bad)));
    assert.equal(writes,0);
  } finally { storage.putMany = original; }
});

test('version-one backups preserve valid values, remove unrecognized fields and call a single atomic batch', async () => {
  const original = storage.putMany;
  let called=0;
  const backup = {version:1,exportedAt:now,bookmarks:[{...bookmark,extra:'ignored'}],notes:[note],
    favorites:[{recordNumber:'0001',addedAt:now}],
    readingPositions:[{chapterId:'README.md',scrollPct:42,anchor:null,updatedAt:now}],
    preferences:[{name:'theme',value:'dark'}]};
  const declared = prepareReaderBackup(JSON.stringify(backup));
  assert.equal(declared.length,5);
  assert.deepEqual(declared[0],{storeName:'bookmarks',records:[bookmark]});
  storage.putMany = async batches => { called++; assert.deepEqual(batches,declared); };
  try { assert.equal(await importReaderData(JSON.stringify(backup)),true); assert.equal(called,1); }
  finally { storage.putMany = original; }
});

test('empty compatibility backup does not clear data; quoted values are retained literally', () => {
  assert.deepEqual(prepareReaderBackup('{"version":1,"bookmarks":[],"notes":[]}'),[]);
  const id = 'quote" data-probe="literal';
  assert.equal(prepareReaderBackup(JSON.stringify({version:1,bookmarks:[{...bookmark,id}]}))[0].records[0].id,id);
});
