import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReadingPositionTracker, scrollPercent, scrollTarget } from '../../book/modules/reading-position.mjs';
import { savePosition } from '../../book/modules/reading-memory.mjs';
import { storage } from '../../book/modules/storage.mjs';

const metrics = pct => ({scrollTop:pct*10,scrollHeight:1100,clientHeight:100});
function setup(save) {
  const writes=[];
  const timers=new Map(); let id=0;
  const tracker=createReadingPositionTracker({
    save:save || (async (chapter,percent)=>writes.push({chapter,percent})),
    schedule: fn => {timers.set(++id,fn); return id;},
    cancel: handle => timers.delete(handle),
  });
  return {tracker,writes,timers,tick:async()=>{for(const fn of [...timers.values()])fn();await tracker.flush();}};
}

test('delayed scroll snapshot is bound to the originating chapter and survives immediate navigation', async()=>{
  const {tracker,writes,timers,tick}=setup();
  tracker.enter('A',metrics(0));
  tracker.observe(metrics(30)); tracker.observe(metrics(60));
  assert.equal(timers.size,1);
  // Without capturing the originating chapter/geometry this writes B at 5%.
  tracker.enter('B',metrics(5));
  await tracker.flush();
  assert.deepEqual(writes,[{chapter:'A',percent:60}]);
  tracker.observe(metrics(70)); await tick();
  assert.deepEqual(writes,[{chapter:'A',percent:60},{chapter:'B',percent:70}]);
});

test('cover and loading scrolls produce no empty chapter record; restore baseline does not save again', async()=>{
  const {tracker,writes,timers}=setup();
  assert.equal(tracker.observe(metrics(60)),0);
  tracker.enter('A',metrics(0));
  tracker.rebase(metrics(35));
  assert.equal(tracker.observe(metrics(35)),35);
  assert.equal(tracker.hasChanged(),false);
  assert.equal(timers.size,0);
  tracker.observe(metrics(60));
  assert.equal(tracker.hasChanged(),true);
  await tracker.leave();
  assert.equal(tracker.observe(metrics(80)),0);
  await tracker.flush();
  assert.deepEqual(writes,[{chapter:'A',percent:60}]);
});

test('writes stay ordered across chapters even if an earlier persistence call fails', async()=>{
  const seen=[];let firstReject;
  const {tracker}=setup((chapter,percent)=>{
    seen.push({chapter,percent});
    if(seen.length===1)return new Promise((_,reject)=>{firstReject=reject;});
    return Promise.resolve();
  });
  tracker.enter('A',metrics(0));tracker.observe(metrics(25));
  const first=tracker.flush();first.catch(()=>{});
  tracker.enter('B',metrics(0));tracker.observe(metrics(70));
  const second=tracker.flush();
  await Promise.resolve();
  assert.deepEqual(seen,[{chapter:'A',percent:25}]);
  firstReject(new Error('temporary storage failure'));
  await assert.rejects(first);
  await second;
  assert.deepEqual(seen,[{chapter:'A',percent:25},{chapter:'B',percent:70}]);
});

test('scroll math clamps overscroll and rejects missing/degenerate geometry',()=>{
  assert.equal(scrollPercent(metrics(-5)),0);
  assert.equal(scrollPercent(metrics(110)),100);
  assert.equal(scrollPercent({scrollTop:10,scrollHeight:100,clientHeight:100}),null);
  assert.equal(scrollPercent({...metrics(15),scrollTop:NaN}),null);
  assert.equal(scrollTarget(metrics(0),75),750);
  assert.equal(scrollTarget(metrics(0),120),1000);
  assert.equal(scrollTarget(metrics(0),NaN),0);
});

test('storage never accepts an empty chapter or nonfinite position; valid overscroll is normalized',async()=>{
  const original=storage.put;const writes=[];
  storage.put=async(name,value)=>{writes.push({name,value});};
  try {
    await assert.rejects(savePosition('',50));
    await assert.rejects(savePosition('A',NaN));
    await savePosition('A',120);
    assert.equal(writes.length,1);
    assert.equal(writes[0].name,'readingPositions');
    assert.equal(writes[0].value.chapterId,'A');
    assert.equal(writes[0].value.scrollPct,100);
  } finally {storage.put=original;}
});

test('discard cancels a pending scroll and drains already queued writes before data reset',async()=>{
  const seen=[];let release;
  const {tracker,timers}=setup((chapter,percent)=>{
    seen.push({chapter,percent});
    return new Promise(resolve=>{release=resolve;});
  });
  tracker.enter('A',metrics(0));tracker.observe(metrics(20));
  const first=tracker.flush();
  await Promise.resolve();
  tracker.observe(metrics(60));
  assert.equal(timers.size,1);
  let drained=false;
  const discard=tracker.discard().then(()=>{drained=true;});
  assert.equal(timers.size,0);
  assert.equal(tracker.observe(metrics(90)),0);
  await Promise.resolve();assert.equal(drained,false);
  release();await first;await discard;
  await tracker.flush();
  assert.deepEqual(seen,[{chapter:'A',percent:20}]);
});
