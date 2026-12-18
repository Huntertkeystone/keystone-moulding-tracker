import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/tracker.mjs',import.meta.url),'utf8');
function parse(lines){
 const c=vm.createContext({text:['INVOICE ASSEMBLE BY PRODUCT',...lines].join('\n')});
 vm.runInContext(source.slice(source.indexOf('function splitFields('),source.indexOf('async function hash('))+source.slice(source.indexOf('function parseWip('),source.indexOf('function stock(')),c);
 return JSON.parse(JSON.stringify(vm.runInContext('parseWip(text)',c)));
}
const first=['488544 12/16/2026 5 5005 - Crown - Maple, Hard - No Finish - Pick-up',"      (1) at 10'",'TOTAL 5 PCS'];
test('known unnumbered finishing service is accounted for but never becomes moulder work',()=>{
 const result=parse([...first,"488533 12/14/2026 10 Finishing Customer's Moulding - Red Oak - Mahogany - Pick-up",'      (2) at 2.5" wide','      (2) at 2.5" wide','      (6) at 2.5" wide','TOTAL 10 PCS']);
 assert.equal(result.length,1);assert.equal(result[0].order,'488544');assert.equal(result[0].qty,5);
 assert.deepEqual(result[0].notes,["(1) at 10'"]);assert(!result[0].description.includes('Finishing'));
});
test('service identity on a wrapped row and curly apostrophe is recognized without stealing next sizing',()=>{
 const result=parse([...first,'       10 Finishing Customer’s Moulding - Red Oak - Mahogany -','488533 12/14/2026 Pick-up','      (10) at 2.5" wide','TOTAL 10 PCS','488600 12/21/2026 2 1002 - Baseboard - Walnut - No Finish', '       (2) at 5" wide']);
 assert.equal(result.length,2);assert.equal(result[1].order,'488600');assert.deepEqual(result[1].notes,['(2) at 5" wide']);
});
test('unknown unnumbered products and orphan finishing rows still fail validation',()=>{
 assert.throws(()=>parse([...first,'488533 12/14/2026 10 Unknown Custom Product - Red Oak','TOTAL 10 PCS']),/validation failed/);
 assert.throws(()=>parse([...first,"10 Finishing Customer's Moulding - Red Oak",'TOTAL 10 PCS']),/validation failed/);
 assert.throws(()=>parse(["488533 12/14/2026 10 Finishing Customer's Moulding - Red Oak",'TOTAL 10 PCS']),/validation failed/);
});
test('numbered profiles with finishing words remain moulding rows',()=>{
 const rows=parse(["488533 12/14/2026 10 1205 - Finishing Customer's Moulding - Red Oak",'TOTAL 10 PCS']);
 assert.equal(rows.length,1);assert.equal(rows[0].number,'1205');assert.equal(rows[0].qty,10);
});
test('duplicate invoice occurrences are not hidden by recognizing a finishing service',()=>{
 assert.throws(()=>parse([...first,"488533 12/14/2026 10 Finishing Customer's Moulding - Red Oak",'488533 12/14/2026','TOTAL 10 PCS']),/validation failed/);
});
