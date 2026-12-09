import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
test('admin bypass keeps sizing through failed saves and reopening, then confirms success',async()=>{
 const code=fs.readFileSync(new URL('../public/match-admin.mjs',import.meta.url),'utf8');
 const storage=new Map(),row={key:'test-key',fingerprint:'test-fp',order:'488544',number:'5005',qty:5,description:'Crown - Maple',notes:[]};
 let offline=false,resolved=false,revision=1,submitted;
 async function page(){
  const elements=new Map();
  const element=()=>({style:{},value:'',hidden:true,listeners:{},addEventListener(name,fn){this.listeners[name]=fn;},replaceChildren(...children){this.children=children;}});
  const $=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);};
  const localStorage={getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const context=vm.createContext({document:{getElementById:$,createElement:element},localStorage,window:{addEventListener(){}},fetch:async(path,opts={})=>{
   assert.equal(path,'/api/moulding-sizes');
   if(opts.method==='POST'){
    submitted=JSON.parse(opts.body);if(offline)throw Error('offline');
    assert.equal(submitted.revision,revision);resolved=true;revision++;
    return Response.json({revision,resolved:{order:row.order,number:row.number}});
   }
   return Response.json({revision,email:'admin@shop.com',canAdmin:true,matchWarnings:resolved?[]:[row]});
  }});
  await vm.runInContext('(async()=>{'+code+'})()',context);return $;
 }
 let $=await page();$('matchList').children[0].onclick();$('matchEight').onclick();
 assert.equal($('matchNotes').value,'(5) at 8\u2032');
 offline=true;await $('matchForm').onsubmit({preventDefault(){}});
 assert.equal(storage.size,1);assert.equal($('matchNotes').value,'(5) at 8\u2032');
 $=await page();assert.equal($('matchNotes').value,'(5) at 8\u2032');assert(!$('matchForm').hidden);
 assert.match($('matchMessage').textContent,/restored/);
 offline=false;await $('matchForm').onsubmit({preventDefault(){}});
 assert.equal(submitted.action,'bypass-pdf-match');assert.equal(storage.size,0);
 assert.equal($('matchForm').hidden,true);assert.match($('matchMessage').textContent,/Saved: order 488544/);
});
