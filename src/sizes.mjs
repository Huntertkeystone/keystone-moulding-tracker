import { readState, prepareUpdate, writeState } from './state.mjs';
import { validSize, missingSizes } from '../public/rough-sizes.mjs';
import { worksheetSizes } from '../public/size-suggestions.mjs';
import {matchRows,bypassMatch} from './match-bypass.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function sizesRequest(request,env,email,url) {
  const admin=env.TRACKER_SETUP_EMAIL?.trim().toLowerCase()===email.toLowerCase();
  if (!['GET','PUT','POST'].includes(request.method)) return json({error:'Method not allowed.'},405);
  if (request.method!=='GET' && (!admin || request.headers.get('Origin')!==url.origin
    || request.headers.get('Content-Type')?.split(';')[0]!=='application/json')) return json({error:'Moulding admin access is required.'},403);
  const current=await readState(env.DB);
  if (!current) return json({error:'Import tracking data before entering sizes.'},503);
  if (request.method==='GET') return json({revision:current.revision,sizes:current.data.mouldingSizes??{},
    missing:missingSizes(current.data),canAdmin:admin,legacyOverrides:current.data.mouldingOverrides??{},
    matchWarnings:admin?matchRows(current.data):[],email,
    profiles:[...new Map((current.data.snapshot?.rows??[]).map(r=>[r.number,{number:r.number,profile:r.profile}])).values()]});
  let input;
  try {const text=await request.text();if(text.length>4096)throw Error();input=JSON.parse(text);} catch {return json({error:'Invalid size entry.'},400);}
  const {revision,number,size}=input??{};
  if (request.method==='POST') {
    if(input?.action==='bypass-pdf-match')return bypassMatch(input,current,env,email);
    if(input?.action!=='import-worksheet'||!Number.isSafeInteger(revision))return json({error:'Invalid worksheet import.'},400);
    if(revision!==current.revision)return json({error:'Tracking changed. Check the latest sizes and import again.'},409);
    const sizes={...current.data.mouldingSizes};let importedCount=0;
    for(const [number,source] of Object.entries(worksheetSizes)){
      if(Object.hasOwn(sizes,number))continue;
      const legacySticks=current.data.mouldingOverrides?.[number]?.sticksPerPass;
      sizes[number]={...source,allowanceInches:null,
        sticksPerPass:Number.isSafeInteger(legacySticks)&&legacySticks>0?legacySticks:1,
        updatedBy:email,updatedAt:new Date().toISOString(),source:'Moulding_Dimensions(1).xlsx'};
      importedCount++;
    }
    if(!importedCount)return json({revision:current.revision,sizes,missing:missingSizes(current.data),importedCount:0});
    const data={...current.data,mouldingSizes:sizes};
    const update=prepareUpdate(data,current.data,email);
    return await writeState(env.DB,current.revision,update,email)
      ?json({revision:current.revision+1,sizes,missing:missingSizes(data),importedCount})
      :json({error:'Tracking changed. Your work is kept. Import again.'},409);
  }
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
