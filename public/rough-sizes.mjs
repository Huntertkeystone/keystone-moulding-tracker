// Shared by the Worker and both browser pages. No default machining dimensions.
export const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
export function validSize(size) {
  return !!size && positive(size.thicknessInches) && (size.widthMode === 'variable'
    ? typeof size.allowanceInches === 'number' && Number.isFinite(size.allowanceInches) && size.allowanceInches >= 0
    : size.widthMode === 'fixed' && positive(size.widthInches));
}
export function parseInches(raw, allowZero = false) {
  const text = String(raw).trim().replace(/["″]$/, '').trim();
  const match = text.match(/^(?:(\d+)[\s-]+)?(\d+)\s*\/\s*(\d+)$/);
  const value = match ? Number(match[1] || 0) + Number(match[2]) / Number(match[3])
    : /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
  if (!Number.isFinite(value) || (allowZero ? value < 0 : value <= 0)) throw Error('Enter inches as a decimal or fraction, such as 0.840 or 1 3/4.');
  return value;
}
export function orderWidths(row) {
  const values = [];
  for (const text of [...(row.notes ?? []), row.description ?? '']) {
    const re = /((?:\d+[\s-]+)?\d+\s*\/\s*\d+|\d+(?:\.\d+)?)\s*(?:["″]|inches\b|in\b)\s*wide\b/gi;
    for (const m of text.matchAll(re)) { try { values.push(parseInches(m[1])); } catch {} }
  }
  return [...new Set(values)];
}
export function rowSizeIssue(row, sizes = {}) {
  const size = sizes[row.number];
  if (!validSize(size)) return 'Enter rough width and minimum thickness in Admin.';
  if (size.widthMode === 'variable') {
    if (!orderWidths(row).length) return 'Order width is missing for this variable-width profile.';
    // Every sizing note must carry a width; a partial note cannot cover the rest.
    const notes = row.notes ?? [];
    if (notes.length && notes.some(note => !orderWidths({notes:[note]}).length)) return 'An order sizing note is missing its width.';
    const covered = notes.reduce((n,note) => n + Number(note.match(/^\((\d+)\)/)?.[1] || 0), 0);
    if (notes.length && covered < row.qty && !orderWidths({description:row.description}).length) return 'Width is missing for some pieces on this order.';
  }
  return '';
}
export function actionableRows(data) {
  const handled = new Set();
  const add = row => { if (row && ['To Run','To Pull','Sent to Moulder'].includes(row.status)) handled.add(row.order+'|'+row.number); };
  for (const row of Object.values(data.archivedRecords ?? {})) add(row);
  for (const event of data.history ?? []) { add(event.previous); add(event.current); }
  for (const report of data.reports ?? []) for (const row of report.rows ?? []) handled.add(row.order+'|'+row.number);
  return (data.snapshot?.rows ?? []).filter(row => {
    if (row.alreadyRun || data.priorScheduled?.[row.order+'|'+row.number]) return false;
    const status = data.records?.[row.key]?.status;
    if (status === 'Sent to Moulder') return false;
    if (status === 'To Run' || status === 'To Pull') return true;
    return row.days <= 6 && !handled.has(row.order+'|'+row.number);
  });
}
export function missingSizes(data) {
  const missing = new Map();
  for (const row of actionableRows(data)) {
    const reason = rowSizeIssue(row, data.mouldingSizes);
    if (reason) {
      if (!missing.has(row.number)) missing.set(row.number,{number:row.number,profile:row.profile,reason,orders:[]});
      missing.get(row.number).orders.push(row.order);
    }
  }
  return [...missing.values()].sort((a,b)=>a.number.localeCompare(b.number));
}
export function assertProductionSizes(data, previous) {
  const assigns = Object.entries(data.records ?? {}).some(([key,row]) =>
    ['To Run','To Pull'].includes(row.status) && row.status !== previous.records?.[key]?.status);
  const prints = (data.reports?.length ?? 0) > (previous.reports?.length ?? 0);
  if ((assigns || prints) && missingSizes(data).length) throw Error('Rough sizes are missing. Save the dimensions in Moulding Admin before scheduling or printing.');
}
export function sameWork(a,b) {
  const work = value => { const c=structuredClone(value); for(const key of ['mouldingOverrides','mouldingSizes','savedAt']) delete c[key]; return c; };
  // Field insertion order may change after a database round trip.
  const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value==='object'
    ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])) : value;
  return JSON.stringify(stable(work(a)))===JSON.stringify(stable(work(b)));
}
