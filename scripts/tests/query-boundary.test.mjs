import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getByPath, queryProperty, compareValues, loadPropertyRecords } from "../material-query.mjs";
import { readProperty, findRecord, startServer } from "../mat-query-service.mjs";

test("property traversal rejects inherited keys and noncanonical paths", () => {
  const record = Object.create({ inherited: { value: 42 } });
  record.valid = { value: 7 };
  for (const prop of ["inherited", "__proto__", "constructor", "valid..value", ".valid", "valid."]) {
    assert.equal(getByPath(record, prop), undefined);
    assert.equal(readProperty(record, prop).found, false);
  }
  assert.equal(getByPath(record, "valid.value"), 7);
  assert.equal(readProperty(record, "valid.value").value, 7);
});
test("record fixture never substitutes an approximate value for explicit missing primary", () => {
  const entries=[{record_id:"MAT:fixture",file:"fixture.yaml",data:{item:{value:null,approximate_value:99,unit:"fixture"}}}];
  const out=queryProperty("MAT:fixture","item",{entries});
  assert.equal(out.matches[0].value,null);
  assert.equal(out.matches[0].value_field,"value");
});
test("numeric comparisons reject nonfinite or unspecified-unit arithmetic", () => {
  for (const [a,b] of [[NaN,1],[Infinity,1],[-1e308,1e308]]) {
    assert.equal(compareValues({value:a,unit:"fixture"},{value:b,unit:"fixture"}).comparable,false);
  }
  assert.equal(compareValues({value:1},{value:2}).comparable,false);
});
test("property loading never follows symlinked record data directories", () => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"mat-query-fixture-"));
  try {
    const outside=path.join(root,"outside");fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside,"fixture.yaml"),"record_id: MAT:fixture\nitem: 1\n");
    const record=path.join(root,"records","fake","data");fs.mkdirSync(record,{recursive:true});
    fs.symlinkSync(outside,path.join(record,"properties"),"dir");
    assert.deepEqual(loadPropertyRecords(root),[]);
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});
test("record IDs must be exact and selectors cannot disagree", () => {
  assert.equal(findRecord({mat_id:"MAT:"}),null);
  assert.equal(findRecord({mat_id:"MAT:0001",symbol:"He"}),null);
});
test("HTTP cannot select a non-loopback listener", async () => {
  let unexpected;
  try {
    await assert.rejects(async()=>{unexpected=await startServer({host:"0.0.0.0",port:0});});
  } finally {if(unexpected) await new Promise(r=>unexpected.close(r));}
});

test("loopback HTTP rejects missing selectors, writes and oversized query targets", async () => {
  const server=await startServer({port:0});
  const url="http://127.0.0.1:"+server.address().port;
  try {
    assert.equal((await fetch(url+"/query")).status,400);
    assert.equal((await fetch(url+"/query",{method:"POST"})).status,405);
    assert.equal((await fetch(url+"/search?q="+"a".repeat(4200))).status,414);
    const r=await fetch(url+"/health");
    assert.equal(r.status,200);
    assert.equal((await r.json()).ok,true);
  } finally {await new Promise(r=>server.close(r));}
});
