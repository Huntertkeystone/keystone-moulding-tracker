import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {savedPaperwork} from '../public/saved-paperwork.mjs';
import {validSize,orderWidths} from '../public/rough-sizes.mjs';
const source=fs.readFileSync(new URL('../public/tracker.mjs',import.meta.url),'utf8');
const row={key:'old-key',order:'488544',number:'8001',qty:5,profile:'Corner',species:'Hard Maple',finish:'',days:3,notes:["(5) at 8'"],issues:[],stock:true};
const original={id:'OLD-REPORT',printedAt:'2026-12-07T17:00:00Z',rows:[row],mouldingSizes:{'8001':{widthMode:'fixed',widthInches:1.3125,thicknessInches:.84,sticksPerPass:2}},mouldingOverrides:{},stockRuns:[{number:'8001',runQty:40,orderedQty:5,extraQty:35}]};
test('saved report copies retain original sizes and targets independently of current catalogue',()=>{
 const data={reports:[original,{rows:[]}]},before=JSON.stringify(data),copy=savedPaperwork(data)[0];
 assert.equal(savedPaperwork(data).length,1);assert.equal(copy.reprint,true);
 copy.rows[0].qty=999;copy.mouldingSizes['8001'].widthInches=12;
 assert.equal(JSON.stringify(data),before);
 const legacy=savedPaperwork({reports:[{rows:[row]}]})[0];
 assert.deepEqual(legacy.mouldingSizes,{});assert.deepEqual(legacy.mouldingOverrides,{});assert.deepEqual(legacy.stockRuns,[]);
});
function packetContext(){
 const c=vm.createContext({validSize,orderWidths,structuredClone,stock:()=>false,drawingsFor:()=>[],review:()=>{throw Error('Reprint must not consult current row warnings');},displayState:()=>({mouldingSizes:{'8001':{widthMode:'fixed',widthInches:99,thicknessInches:99}},mouldingOverrides:{'8001':{widthInches:99}}}),esc:s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])),batchDate:new Intl.DateTimeFormat('en-US'),pendingPrint:{id:'ACTIVE-PRINT'}});
 vm.runInContext(source.slice(source.indexOf('function sizingLabel('),source.indexOf('function rowHTML('))+source.slice(source.indexOf('const STOCK_RUN_QTY='),source.indexOf('function report(')),c);return c;
}
test('reprinted stock pages use saved targets, hide orders, preserve decimals and label copy',()=>{
 const c=packetContext();c.saved=savedPaperwork({reports:[original]})[0];
 const html=vm.runInContext('packetReport(saved.rows,saved.id,saved,saved.mouldingOverrides)',c);
 assert.match(html,/REPRINT — SAVED REQUEST/);assert.match(html,/HARD MAPLE STOCK RUN: 40 PIECES/);
 assert.match(html,/1 5\/16″/);assert.match(html,/0\.84″/);assert(!html.includes('Other species:'));assert(!html.includes('488544'));assert(!html.includes('99″'));
 c.saved=savedPaperwork({reports:[{id:'LEGACY',rows:[{...row,stock:false}]}]})[0];
 const legacy=vm.runInContext('packetReport(saved.rows,saved.id,saved,saved.mouldingOverrides)',c);
 assert(!legacy.includes('99″'));assert(!legacy.includes('HARD MAPLE STOCK RUN'));assert.match(legacy,/488544/);
});
test('reprint action only reads drawings and prints; active work and pending print stay unchanged',async()=>{
 const elements=new Map(),element=()=>({style:{},open:false,images:[],close(){this.open=false;}}),$=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id);};
 let prints=0,drawings=0,html;
 const active={records:{a:{status:'To Run'}},reports:[]},pending={id:'PENDING'};
 const c=vm.createContext({$: $,busy:()=>false,dirty:false,printing:false,render(){},loadDrawings:async()=>{drawings++;},packetReport:()=>'<html>saved report</html>',message(){},setTimeout:fn=>fn(),db:active,pendingPrint:pending,document:{createElement(){const frame=element();frame.contentDocument={images:[]};frame.contentWindow={focus(){},print(){prints++;}};frame.remove=()=>{};return frame;},body:{append(frame){html=frame.srcdoc;frame.onload();}}}});
 vm.runInContext(source.slice(source.indexOf('async function reprintSavedPaperwork('),source.indexOf("$('viewBatches').onclick")),c);
 c.saved=savedPaperwork({reports:[original]})[0];const before=JSON.stringify(active);
 await vm.runInContext('reprintSavedPaperwork(saved)',c);
 assert.equal(prints,1);assert.equal(drawings,1);assert.match(html,/saved report/);
 assert.equal(JSON.stringify(active),before);assert.equal(c.pendingPrint,pending);assert.equal(c.printing,false);
});
