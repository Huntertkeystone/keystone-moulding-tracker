import { readState, prepareUpdate, writeState } from './state.mjs';
import { validSize, missingSizes } from '../public/rough-sizes.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function sizesRequest(request,env,email,url) {
  const admin=env.TRACKER_SETUP_EMAIL?.trim().toLowerCase()===email.toLowerCase();
  if (!['GET','PUT'].includes(request.method)) return json({error:'Method not allowed.'},405);
  if (request.method==='PUT' && (!admin || request.headers.get('Origin')!==url.origin
    || request.headers.get('Content-Type')?.split(';')[0]!=='application/json')) return json({error:'Moulding admin access is required.'},403);
  const current=await readState(env.DB);
  if (!current) return json({error:'Import tracking data before entering sizes.'},503);
  if (request.method==='GET') return json({revision:current.revision,sizes:current.data.mouldingSizes??{},
    missing:missingSizes(current.data),canAdmin:admin,legacyOverrides:current.data.mouldingOverrides??{},
    profiles:[...new Map((current.data.snapshot?.rows??[]).map(r=>[r.number,{number:r.number,profile:r.profile}])).values()]});
  let input;
  try {const text=await request.text();if(text.length>4096)throw Error();input=JSON.parse(text);} catch {return json({error:'Invalid size entry.'},400);}
  const {revision,number,size}=input??{};
  if (!/^\d{4}$/.test(number??'') || typeof number!=='string' || !Number.isSafeInteger(revision)
    || (size!==null && (!validSize(size)||!Number.isSafeInteger(size.sticksPerPass)||size.sticksPerPass<1))) return json({error:'Enter a four-digit moulding number, complete rough dimensions and a whole sticks-per-pass value.'},400);
  if (revision!==current.revision) return json({error:'Tracking changed. Your form is kept. Review the latest values and save again.'},409);
  const sizes={...current.data.mouldingSizes};
  if(size===null) delete sizes[number];
  else sizes[number]={widthMode:size.widthMode,widthInches:size.widthMode==='fixed'?size.widthInches:null,
    allowanceInches:size.widthMode==='variable'?size.allowanceInches:null,thicknessInches:size.thicknessInches,
    sticksPerPass:size.sticksPerPass,updatedBy:email,updatedAt:new Date().toISOString()};
  const data={...current.data,mouldingSizes:sizes};
  const update=prepareUpdate(data,current.data,email);
  return await writeState(env.DB,current.revision,update,email)
    ?json({revision:current.revision+1,sizes,missing:missingSizes(data)})
    :json({error:'Tracking changed. Your form is kept. Save again.'},409);
}
