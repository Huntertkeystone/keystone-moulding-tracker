const DB_NAME='keystone-moulding-recovery-v1';
function open() { return new Promise((resolve,reject)=>{ const request=indexedDB.open(DB_NAME,1);request.onupgradeneeded=()=>request.result.createObjectStore('drafts');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error); }); }
async function transaction(email,mode,act) {
  const db=await open();
  try { return await new Promise((resolve,reject)=>{
    const tx=db.transaction('drafts',mode),request=act(tx.objectStore('drafts'),email.toLowerCase());let result;
    request.onsuccess=()=>{result=request.result;};tx.oncomplete=()=>resolve(result);
    tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Recovery storage unavailable.'));
  }); } finally {db.close();}
}
export const readDraft=email=>transaction(email,'readonly',(store,key)=>store.get(key));
export const writeDraft=(email,draft)=>transaction(email,'readwrite',(store,key)=>store.put(draft,key));
export const clearDraft=email=>transaction(email,'readwrite',(store,key)=>store.delete(key));
