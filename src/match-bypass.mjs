import {prepareUpdate,writeState} from './state.mjs';
export const isMatchIssue=text=>/^WIP match missing or ambiguous\b/.test(text);
export const matchRows=data=>(data.snapshot?.rows??[]).filter(row=>row.issues?.some(isMatchIssue))
 .map(({key,fingerprint,order,number,qty,description,notes})=>({key,fingerprint,order,number,qty,description,notes}));
export async function bypassMatch(input,current,env,email){
 const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
 if(!Number.isSafeInteger(input.revision)||input.revision!==current.revision)return json({error:'Tracking changed. Your sizing entry is kept. Check the latest list and try again.'},409);
 const old=current.data.snapshot?.rows.find(row=>row.key===input.key);
 if(!old||old.fingerprint!==input.fingerprint||!old.issues?.some(isMatchIssue))return json({error:'This line changed or its warning was already resolved. Refresh the admin list.'},409);
 const notes=typeof input.notes==='string'?input.notes.split('\n').map(s=>s.trim()).filter(Boolean):[];
 let count=0;
 for(const note of notes){
  const match=note.match(/^\((\d+)\)\s+at\s+\S/i);
  const hasLength=/(?:\d\s*(?:['′’]|ft\b|feet\b)|(?:"|″|inches\b|in\b)\s*(?:long|length))/i.test(note);
  if(!match||Number(match[1])<1||!hasLength)return json({error:'Enter each sizing line as (quantity) at length, for example (5) at 8\u2032. Include width for variable-width orders.'},400);
  count+=Number(match[1]);
 }
 if(!notes.length||count!==old.qty)return json({error:'Sizing quantities must cover all '+old.qty+' pieces exactly.'},400);
 const data=structuredClone(current.data),row=data.snapshot.rows.find(row=>row.key===input.key);
 row.notes=notes;row.issues=row.issues.filter(issue=>!isMatchIssue(issue));
 // Rebuild the same over-8-foot warnings used by the PDF import.
 row.long=notes.filter(note=>{
  const text=note.replace(/[′’]/g,"'").replace(/″/g,'"');
  for(const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(?:'|feet\b|ft\b)(?:\s*(\d+(?:\.\d+)?)\s*(?:"|in\b))?/gi))if(+m[1]*12+ +(m[2]||0)>96)return true;
  for(const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(?:"|inches\b|in\b)\s*(?:long|length)/gi))if(+m[1]>96)return true;
  return false;
 });
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({qty:row.qty,notes:notes.map(n=>n.toLowerCase().replace(/\s+/g,' ').trim()).sort()})));
 row.fingerprint=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
 const review={key:row.key,order:row.order,number:row.number,qty:row.qty,previousFingerprint:old.fingerprint,
  fingerprint:row.fingerprint,previousNotes:old.notes??[],notes,clearedIssues:old.issues.filter(isMatchIssue),approvedBy:email,approvedAt:new Date().toISOString()};
 row.pdfMatchBypass={approvedBy:review.approvedBy,approvedAt:review.approvedAt};
 data.pdfMatchBypasses=[...(data.pdfMatchBypasses??[]),review];
 const update=prepareUpdate(data,current.data,email);
 return await writeState(env.DB,current.revision,update,email)
  ?json({revision:current.revision+1,resolved:{order:row.order,number:row.number}})
  :json({error:'Tracking changed. Your sizing entry is kept. Try again.'},409);
}
