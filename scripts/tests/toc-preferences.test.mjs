import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTocPreferences } from '../../book/modules/toc-preferences.mjs';

const key = 'mat-toc-open';
function store(initial = '{}') {
  let raw = initial, writes = 0;
  return {
    getItem(k) { assert.equal(k,key); return raw; },
    setItem(k,v) { assert.equal(k,key); raw=v; writes++; },
    get saved() { return JSON.parse(raw); },
    get writes() { return writes; },
  };
}
class Detail extends EventTarget {
  open = false;
  toggle() { this.dispatchEvent(new Event('toggle')); }
}

test('record and subgroup retain distinct state across restoration and delayed native events', () => {
  const storage = store('{"rec-0001":true,"rec-0002":false,"guide":"wrong","rec-0002-Data & Properties":true}');
  const p = createTocPreferences(() => storage);
  const one = new Detail(), two = new Detail(), group = new Detail();
  p.bindDetail(one, 'rec-0001');
  p.bindDetail(two, 'rec-0002');
  p.bindDetail(group, 'rec-0002-Data & Properties');
  assert.equal(one.open,true); assert.equal(two.open,false); assert.equal(group.open,true);
  one.toggle(); group.toggle(); assert.equal(storage.writes,0);
  two.open = true; two.toggle();
  assert.equal(storage.saved['rec-0002'],true);
  assert.equal(storage.saved.guide,undefined);
  one.open = false; one.toggle();
  assert.equal(storage.saved['rec-0001'],undefined);
  const restored = createTocPreferences(() => storage);
  const x = new Detail(); restored.bindDetail(x,'rec-0002'); assert.equal(x.open,true);
});

test('bulk expand and reset perform one persistence operation and delayed events do not restore stale entries', () => {
  const storage = store(), p = createTocPreferences(() => storage);
  const one = new Detail(), two = new Detail(), guide = new Detail();
  p.bindDetail(one,'rec-0001'); p.bindDetail(two,'rec-0002'); p.bindDetail(guide,'guide');
  p.setDetails([one,two],true); p.persist();
  assert.deepEqual(storage.saved,{'rec-0001':true,'rec-0002':true});
  one.toggle(); two.toggle(); assert.equal(storage.writes,1);
  guide.open=true; guide.toggle(); assert.equal(storage.saved.guide,true);
  p.setDetails(p.detailKeys.keys(),false); p.persist();
  one.toggle(); two.toggle(); guide.toggle();
  assert.deepEqual(storage.saved,{}); assert.equal(storage.writes,3);
});

test('malformed, null, array and inaccessible storage fail soft', () => {
  for(const raw of ['{invalid','null','[]','17','"text"']) {
    const p = createTocPreferences(() => store(raw));
    const detail = new Detail(); p.bindDetail(detail,'guide');
    assert.equal(detail.open,false); assert.deepEqual(Object.keys(p.open),[]);
  }
  const p = createTocPreferences(() => { throw new Error('storage denied'); });
  const detail = new Detail(); p.bindDetail(detail,'guide');
  detail.open=true;
  assert.doesNotThrow(() => detail.toggle());
  assert.equal(p.open.guide,true);
});
