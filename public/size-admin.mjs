import {sizeSuggestions} from './size-suggestions.mjs';
import {parseInches} from './rough-sizes.mjs';
const $=id=>document.getElementById(id),fields=['sizeNumber','widthMode','roughWidth','allowance','roughThickness','sizeSticks'];
let revision=0,sizes={},missing=[],legacyOverrides={},busy=false,dirty=false;
const draftKey='keystone-rough-size-form-v1';
function message(text,error=false){$('sizeMessage').textContent=text;$('sizeMessage').style.color=error?'#8f322a':'';}
function draft(){return Object.fromEntries(fields.map(id=>[id,$(id).value]));}
function remember(){dirty=true;message('Unsaved size entry. Save sizes before closing.');try{localStorage.setItem(draftKey,JSON.stringify(draft()));}catch{message('This browser could not back up the form. Keep this page open until Save succeeds.',true);}}
function widthMode(){const variable=$('widthMode').value==='variable';$('fixedField').hidden=variable;$('allowanceField').hidden=!variable;}
function edit(number){
 if(dirty&&!confirm('Replace the unsaved form with moulding '+number+'?'))return;
 const suggestion=sizeSuggestions[number]??{},setting=sizes[number]??suggestion,legacy=legacyOverrides[number]??{};
 $('sizeNumber').value=number;$('widthMode').value=setting.widthMode??'fixed';
 $('roughWidth').value=setting.widthInches??legacy.widthInches??'';$('allowance').value=setting.allowanceInches??'';
 $('roughThickness').value=setting.thicknessInches??'';$('sizeSticks').value=setting.sticksPerPass??legacy.sticksPerPass??1;
 widthMode();remember();if(!sizes[number]&&sizeSuggestions[number])message('Worksheet suggestion loaded. Review the dimensions and Save sizes to confirm.');$('roughWidth').focus();window.scrollTo({top:0,behavior:'smooth'});
}
function render(){
 $('sizeFields').disabled=busy||!revision;
 $('importWorksheet').disabled=busy||!revision;
 $('missingSizesText').textContent=missing.length?missing.length+' moulding profiles need dimensions before work can continue.':'No missing sizes in the current work list.';
 $('missingSizesList').replaceChildren(...missing.map(item=>{const b=document.createElement('button');b.type='button';b.textContent=item.number;b.title=item.reason;b.disabled=busy;b.onclick=()=>edit(item.number);return b;}));
 $('sizeRows').replaceChildren(...Object.entries(sizes).sort(([a],[b])=>a.localeCompare(b)).map(([number,size])=>{
  const tr=document.createElement('tr');for(const text of [number,size.widthMode==='variable'?'Order width + '+size.allowanceInches+'″':size.widthInches+'″',size.thicknessInches+'″',size.sticksPerPass]){const td=document.createElement('td');td.textContent=text;tr.append(td);}
  const td=document.createElement('td');for(const action of ['Edit','Remove']){const b=document.createElement('button');b.type='button';b.textContent=action;b.disabled=busy;b.onclick=()=>action==='Edit'?edit(number):remove(number);td.append(b);}tr.append(td);return tr;
 }));
}
async function load(){const res=await fetch('/api/moulding-sizes',{cache:'no-store',redirect:'error'});const result=await res.json();if(!res.ok||!result.canAdmin)throw Error(result.error||'Moulding admin access is required.');revision=result.revision;sizes=result.sizes;missing=result.missing;legacyOverrides=result.legacyOverrides??{};render();}
$('importWorksheet').onclick=async()=>{
 if(busy||!revision)return;
 busy=true;render();message('Importing worksheet sizes…');
 try{
  const res=await fetch('/api/moulding-sizes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,action:'import-worksheet'}),redirect:'error'});
  const result=await res.json();if(!res.ok){if(res.status===409)await load();throw Error(result.error||'Import failed.');}
  revision=result.revision;sizes=result.sizes;missing=result.missing;
  message(result.importedCount+' sizes imported and saved. Existing entries were kept.'+(dirty?' Your unsaved form is also kept.':''));
 }catch(error){message(error.message+' Your form and tracking work are kept. You can retry the import safely.',true);}
 finally{busy=false;render();}
};
async function save(number,size){
 if(busy||!revision)return;remember();busy=true;render();message('Saving sizes…');
 try{
  const res=await fetch('/api/moulding-sizes',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,number,size}),redirect:'error'});
  const result=await res.json();if(!res.ok){if(res.status===409)await load();throw Error(result.error||'Save failed.');}
  revision=result.revision;sizes=result.sizes;missing=result.missing;dirty=false;
  try{localStorage.removeItem(draftKey);}catch{}message('Sizes saved for '+number+'. The tracker can check them now.');
 }catch(error){message(error.message+' Your form has been kept. Try Save again.',true);}finally{busy=false;render();}
}
async function remove(number){if(confirm('Remove sizes for '+number+'? That profile will block production until sizes are entered again.'))await save(number,null);}
$('sizeForm').onsubmit=event=>{event.preventDefault();try{
 const widthMode=$('widthMode').value,number=$('sizeNumber').value.trim(),sticksPerPass=Number($('sizeSticks').value);
 if(!/^\d{4}$/.test(number)||!Number.isInteger(sticksPerPass)||sticksPerPass<1)throw Error('Enter a four-digit moulding number and whole sticks-per-pass value.');
 save(number,{widthMode,widthInches:widthMode==='fixed'?parseInches($('roughWidth').value):null,
  allowanceInches:widthMode==='variable'?parseInches($('allowance').value,true):null,
  thicknessInches:parseInches($('roughThickness').value),sticksPerPass});
 }catch(error){message(error.message,true);}};
for(const id of fields)$(id).addEventListener('input',()=>{widthMode();remember();});
window.addEventListener('beforeunload',event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}});
try{await load();let saved;try{saved=JSON.parse(localStorage.getItem(draftKey)||'null');}catch{}
 if(saved){for(const id of fields)if(saved[id]!=null)$(id).value=saved[id];dirty=true;message('Unsaved size entry restored. Save sizes to finish.');}
 else{const number=new URL(location.href).searchParams.get('number');if(/^\d{4}$/.test(number??''))edit(number);else message('');}
 widthMode();
}catch(error){message(error.message,true);}
