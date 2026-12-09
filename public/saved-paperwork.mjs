// Reprints use only dimensions and stock targets captured with the saved report.
export function savedPaperwork(data){
 return (data?.reports??[]).filter(report=>Array.isArray(report.rows)&&report.rows.length)
  .map(report=>({...structuredClone(report),mouldingSizes:structuredClone(report.mouldingSizes??{}),
   mouldingOverrides:structuredClone(report.mouldingOverrides??{}),stockRuns:structuredClone(report.stockRuns??[]),reprint:true}));
}
