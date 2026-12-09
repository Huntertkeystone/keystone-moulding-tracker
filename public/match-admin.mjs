const $=id=>document.getElementById(id);
let revision=0,rows=[],selected=null,busy=false,dirty=false,email='';
const message=(text,error=false)=>{$('matchMessage').textContent=text;$('matchMessage').style.color=error?'#8f322a':'';};
const draftKey=row=>'keystone-pdf-match:'+email+':'+row.key+':'+row.fingerprint;
function remember(){if(!selected)return;dirty=true;try{localStorage.setItem(draftKey(selected),$('matchNotes').value);}catch{message('Browser backup is unavailable. Keep this page open until approval saves.',true);}}
function render(){
 $('matchFields').disabled=busy;
 $('matchList').replaceChildren(...rows.map(row=>{const b=document.createElement('button');b.type='button';b.disabled=busy;b.textContent=row.order+' / '+row.number;b.onclick=()=>choose(row);return b;}));
}
function choose(row){
 selected=row;$('matchForm').hidden=false;
 $('matchDescription').textContent='Order '+row.order+' · Moulding '+row.number+' · '+row.qty+' pieces — '+row.description;
 let draft=null;try{draft=localStorage.getItem(draftKey(row));}catch{}
 $('matchNotes').value=draft??(row.notes??[]).join('\n');dirty=draft!==null;
 message(dirty?'Unsaved sizing restored. Check it and approve to finish.':'Check sizing against the order paperwork, then approve this line.');
}
async function load(){
 const res=await fetch('/api/moulding-sizes',{cache:'no-store',redirect:'error'}),result=await res.json();
 if(!res.ok||!result.canAdmin)throw Error(result.error||'Moulding admin access is required.');
 revision=result.revision;rows=result.matchWarnings??[];email=result.email;render();
}
for(const event of ['input','change'])$('matchNotes').addEventListener(event,remember);
$('matchEight').onclick=()=>{if(selected&&!busy){$('matchNotes').value='('+selected.qty+') at 8\u2032';remember();}};
$('matchForm').onsubmit=async event=>{
 event.preventDefault();if(busy||!selected)return;
 remember();busy=true;render();message('Saving admin approval…');
 const row=selected;
 try{
  const res=await fetch('/api/moulding-sizes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'bypass-pdf-match',revision,key:row.key,fingerprint:row.fingerprint,notes:$('matchNotes').value}),redirect:'error'});
  const result=await res.json();if(!res.ok){if(res.status===409)await load();throw Error(result.error||'Approval was not saved.');}
  dirty=false;try{localStorage.removeItem(draftKey(row));}catch{}
  selected=null;$('matchForm').hidden=true;
  await load();message('Saved: order '+row.order+' / moulding '+row.number+'. Return to the tracker to continue with this batch.');
 }catch(error){message(error.message+' Your sizing entry is kept.',true);}
 finally{busy=false;render();}
};
window.addEventListener('beforeunload',event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}});
try{
 await load();message(rows.length?rows.length+' lines have PDF match warnings. Select one to review.':'No PDF match warnings in the current batch.');
 const pending=rows.find(row=>{try{return localStorage.getItem(draftKey(row))!==null;}catch{return false;}});if(pending)choose(pending);
}catch(error){message(error.message,true);$('matchFields').disabled=true;}
