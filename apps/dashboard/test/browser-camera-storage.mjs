// Actual IndexedDB/Web Crypto; isolated Chrome profile only. Synthetic content only.
import assert from "node:assert/strict";
import { connectBrowser } from "./browser-helpers.mjs";
const b = await connectBrowser();
const base = process.env.CAMERA_TEST_URL ?? "http://127.0.0.1:5181/dashboard/";
try {
  await b.call("Page.navigate", { url: `${base}upload?backend=mock` });
  await b.waitFor("document.body.textContent.includes('수거 지역')");
  const result = await b.evaluate(`(async()=>{
    const {createEncryptedStore}=await import('${base}src/shared/storage/encryptedStore.ts');
    const name='ongi-test-camera-store-'+crypto.randomUUID();
    const a=createEncryptedStore(name,'test-key','test-record'), b=createEncryptedStore(name,'test-key','test-record');
    await Promise.all([a.write({photo:'data:image/jpeg;base64,synthetic-one'}),b.write({photo:'data:image/jpeg;base64,synthetic-two'})]);
    const saved=await a.read();
    const open=()=>new Promise((resolve,reject)=>{const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    const originalPut=IDBObjectStore.prototype.put;
    let quotaRejected=false;
    try {
      IDBObjectStore.prototype.put=function(...args){if(this.transaction.db.name===name&&this.name==='drafts')throw new DOMException('Synthetic quota','QuotaExceededError');return originalPut.apply(this,args)};
      try{await a.write({photo:'should-not-replace-existing'})}catch{quotaRejected=true}
    }finally{IDBObjectStore.prototype.put=originalPut}
    const quotaPreserved=JSON.stringify(await a.read())===JSON.stringify(saved);
    const db=await open();
    const key=await new Promise(resolve=>{db.transaction('keys').objectStore('keys').get('test-key').onsuccess=e=>resolve(e.target.result)});
    const record=await new Promise(resolve=>{db.transaction('drafts').objectStore('drafts').get('test-record').onsuccess=e=>resolve(e.target.result)});
    record.ciphertext=new Uint8Array([1,2,3]).buffer;
    await new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put(record,'test-record');tx.oncomplete=resolve;tx.onerror=reject});
    let rejected=false;try{await a.read()}catch{rejected=true}
    await Promise.all([a.write({photo:'data:image/jpeg;base64,synthetic-three'}),a.write(null)]);
    const removed=await a.read();db.close();indexedDB.deleteDatabase(name);
    return {saved:!!saved?.photo.startsWith('data:image/jpeg'),removed:removed===null,nonExtractable:key.extractable===false,rejected,quotaRejected,quotaPreserved};
  })()`);
  assert.deepEqual(result, {
    saved: true,
    removed: true,
    nonExtractable: true,
    rejected: true,
    quotaRejected: true,
    quotaPreserved: true,
  });
  assert.deepEqual(b.errors, []);
  console.log(
    "Encrypted storage PASS: cross-instance key creation, serialized writes/delete, non-extractable key, tampered ciphertext rejection and recovery.",
  );
} finally {
  b.close();
}
