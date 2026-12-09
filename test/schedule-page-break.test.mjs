import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/tracker.mjs',import.meta.url),'utf8');
const c=vm.createContext({crypto,Uint8Array,TextEncoder,STOCK:new Set()});
vm.runInContext(source.slice(source.indexOf('const norm=s=>'),source.indexOf('function record(r)')),c);
const first='Maple, Hard - ELITE River Rock';
const schedule=(continuation='(413163) - Pick-up')=>[
 'Days Until Due',
 '               5              488544          5        5005 - Crown - '+first,
 '      http://mfg.kwsi.co/moulding_schedule                  Page 1 of 2',
 'PAGE_BREAK',
 '      Moulding Schedule                                 12/9/26, 9:27 AM',
 '                                                        '+continuation
].join('\n');
const oe=(description='Crown - '+first+' (413163) - Pick-up')=>[
 'INVOICE ASSEMBLE BY',
 ' 488544 12/16/2026 5 5005 - '+description,
 "                                   (1) at 10'",
 ' TOTAL 5 PCS'
].join('\n');
test('description continues across browser page footer, page break and header',async()=>{
 c.mfg=schedule();c.oe=oe();
 const result=await vm.runInContext('mergePDFs(mfg,oe)',c);
 assert.equal(result.rows.length,1);assert.equal(result.rows[0].issues.length,0);
 assert.equal(result.rows[0].description,'Crown - '+first+' (413163) - Pick-up');
 assert.equal(result.rows[0].notes[0],"(1) at 10'");
});
test('new product section ends previous row; section continuation is not appended',()=>{
 c.mfg=schedule()+'\n               8069 - Outside Corner\n                                   Open\n               degree angle\n';
 const rows=vm.runInContext('parseSchedule(mfg)',c);
 assert(!rows[0].description.includes('Outside Corner'));assert(!rows[0].description.includes('degree angle'));
});
test('unmatched and ambiguous OE rows still need review',async()=>{
 c.mfg=schedule();c.oe=oe('Crown - Walnut - No Finish - Pick-up');
 let result=await vm.runInContext('mergePDFs(mfg,oe)',c);assert.match(result.rows[0].issues[0],/missing or ambiguous/);
 c.oe=oe()+'\n'+oe();result=await vm.runInContext('mergePDFs(mfg,oe)',c);
 assert.match(result.rows[0].issues[0],/missing or ambiguous/);
});
test('crossed-off state survives a description page break',()=>{
 c.mfg=schedule().replace('               5','MFG_CROSSED_OFF                5');
 const row=vm.runInContext('parseSchedule(mfg)[0]',c);
 assert.equal(row.alreadyRun,true);assert.match(row.description,/413163/);
});
