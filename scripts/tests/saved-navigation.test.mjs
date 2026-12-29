import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chapterBookmarkMatches,favoriteNumber,resolveFavorite} from '../../book/modules/saved-navigation.mjs';
import {isChapterBookmarked} from '../../book/modules/reading-memory.mjs';
import {storage} from '../../book/modules/storage.mjs';

const chapter='records/example.md', title='Example chapter';

test('null heading and legacy chapter title match, different section bookmarks remain distinct',()=>{
 assert.equal(chapterBookmarkMatches({chapterId:chapter,heading:null},chapter,title),true);
 assert.equal(chapterBookmarkMatches({chapterId:chapter,heading:title},chapter,title),true);
 assert.equal(chapterBookmarkMatches({chapterId:chapter,heading:'Other section'},chapter,title),false);
 assert.equal(chapterBookmarkMatches({chapterId:'another.md',heading:null},chapter,title),false);
 assert.equal(chapterBookmarkMatches({chapterId:'docs/00-front-matter/03-How-to-Use-MAT.md',heading:null},'docs/00-front-matter/03-How-to-Use-MAT-Codex.md','Guide'),true);
});

test('actual chapter lookup recognizes legacy persisted title after original UI mismatch',async()=>{
 const getAll=storage.getAll;
 try {
  storage.getAll=async()=>[{chapterId:chapter,heading:title}];
  assert.equal(await isChapterBookmarked(chapter,title),true);
  storage.getAll=async()=>[{chapterId:chapter,heading:'Section mark'}];
  assert.equal(await isChapterBookmarked(chapter,title),false);
 } finally {storage.getAll=getAll;}
});

test('favorites resolve canonical manifest chapter only; retain unavailable keys and normalize number forms',()=>{
 const elements=[{number:'0001',name:'Hydrogen',chapter:'records/0001-Hydrogen-H/0001-Hydrogen-H.md'}];
 for(const number of [1,'1','0001','MAT:0001']){
  assert.equal(favoriteNumber(number),'0001');
  assert.deepEqual(resolveFavorite(number,elements,()=>true),
    {label:'MAT:0001',chapter:elements[0].chapter,name:'Hydrogen'});
 }
 assert.equal(resolveFavorite(1,elements,()=>false).chapter,null);
 assert.deepEqual(resolveFavorite('9999',elements,()=>true),{label:'MAT:9999',chapter:null,name:''});
 assert.equal(resolveFavorite('invalid',elements,()=>true).chapter,null);
 assert.equal(favoriteNumber(-1),null);
 assert.equal(favoriteNumber(1.5),null);
});
