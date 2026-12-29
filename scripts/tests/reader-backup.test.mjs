import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareReaderBackup, READER_BACKUP_STORES } from '../../book/modules/reader-backup.mjs';
import { importReaderData, exportReaderData } from '../../book/modules/reading-memory.mjs';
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

const highlight={id:'h1',chapterId:'README.md',text:'Saved <excerpt>',range:{anchor:'guide'},color:'#f0d887',createdAt:now};
const history={id:'v1',chapterId:'README.md',title:'Guide',record:null,openedAt:now};
const searchHistory={id:'s1',query:'Saved search',timestamp:now};

test('export reads all durable reader stores in one snapshot and preserves previously omitted data',async()=>{
  const original=storage.getAllMany;
  let reads=0;
  const added={highlights:[highlight],history:[history],searchHistory:[searchHistory]};
  storage.getAllMany=async names=>{
    reads++;
    assert.deepEqual(names,READER_BACKUP_STORES);
    assert.equal(names.length,8);
    assert.ok(!names.includes('translations')&&!names.includes('cacheMetadata')&&!names.includes('uiState'));
    return Object.fromEntries(names.map(name=>[name,added[name]||[]]));
  };
  try {
    const exported=JSON.parse(await exportReaderData());
    assert.equal(reads,1);
    assert.equal(exported.version,1);
    for(const [name,records] of Object.entries(added))assert.deepEqual(exported[name],records);
    const batches=prepareReaderBackup(JSON.stringify(exported));
    assert.deepEqual(Object.fromEntries(batches.map(b=>[b.storeName,b.records])),added);
  } finally {storage.getAllMany=original;}
});

test('new backup sections must preflight before the atomic restore; previous version-one files remain compatible',async()=>{
  const original=storage.putMany;
  let calls=0;
  storage.putMany=async()=>{calls++};
  try {
    for(const bad of [
      {version:1,bookmarks:[bookmark],highlights:[{...highlight,range:[]}]},
      {version:1,highlights:[highlight],history:[{...history,title:null}]},
      {version:1,highlights:[highlight],searchHistory:[{...searchHistory,timestamp:'not a date'}]},
      {version:1,history:[history,history]},
    ]) await assert.rejects(importReaderData(JSON.stringify(bad)));
    assert.equal(calls,0);
    await importReaderData(JSON.stringify({version:1,bookmarks:[bookmark]}));
    assert.equal(calls,1);
  } finally {storage.putMany=original;}
});
