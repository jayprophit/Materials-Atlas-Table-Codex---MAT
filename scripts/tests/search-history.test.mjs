import test from 'node:test';
import assert from 'node:assert/strict';
import {uniqueSearchHistory} from '../../book/modules/reading-memory.mjs';

test('search history keeps newest literal query and ignores surrounding whitespace',()=>{
  const rows=[
    {id:'old',query:' Hydrogen ',timestamp:'2020-01-01T00:00:00Z'},
    {id:'latest',query:'Hydrogen',timestamp:'2020-01-03T00:00:00Z'},
    {id:'other',query:'hydrogen',timestamp:'2020-01-02T00:00:00Z'},
    {id:'blank',query:' ',timestamp:'2020-01-04T00:00:00Z'},
    {id:'malformed',query:null,timestamp:'2020-01-04T00:00:00Z'},
    {id:'invalid-time',query:'No trustworthy recency',timestamp:'bad date'}
  ];
  const before=structuredClone(rows);
  assert.deepEqual(uniqueSearchHistory(rows).map(({id,query})=>({id,query})),
    [{id:'latest',query:'Hydrogen'},{id:'other',query:'hydrogen'}]);
  assert.deepEqual(rows,before);
});

test('search history ties have deterministic ordering and preserve meaningful query differences',()=>{
  const timestamp='2020-01-01T00:00:00Z';
  const rows=[{id:'a',query:'a b',timestamp},{id:'b',query:'a  b',timestamp},
              {id:'c',query:'a b',timestamp}];
  assert.deepEqual(uniqueSearchHistory(rows).map(row=>row.id),['c','b']);
});
