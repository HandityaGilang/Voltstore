// Shared pure calculations. Dates are calendar days in Asia/Jakarta.
globalThis.VoltMetrics={
 activeSales(db){return db.sales.filter(s=>!s.archivedAt);},
 activeReturns(db){const removed=new Set(db.sales.filter(s=>s.archivedAt).map(s=>s.id));return (db.returns||[]).filter(r=>!removed.has(r.saleId));},
 dateAt(value){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date(value));},
 series(db,today,count){
  const snapshots=[...(db.inventorySnapshots||[])].sort((a,b)=>a.date.localeCompare(b.date));
  return Array.from({length:count},(_,i)=>{
   const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-count+1+i);const date=d.toISOString().slice(0,10);
   const sales=this.activeSales(db).filter(s=>s.date===date),returns=this.activeReturns(db).filter(r=>r.date===date);
   const gross=sales.reduce((n,s)=>n+s.total,0),credit=returns.reduce((n,r)=>n+r.credit,0);
   const snapshot=snapshots.filter(s=>s.date<=date).at(-1);
   const current=db.products.filter(p=>!p.archived&&!p.temporary);
   return {date,gross,credit,net:gross-credit,transactions:sales.length,
    supplierReturns:(db.damaged||[]).filter(r=>r.date===date).length,
    supplierCredit:(db.damaged||[]).filter(r=>r.settlement?.type==='credit'&&this.dateAt(r.settlement.at)===date).reduce((n,r)=>n+r.settlement.amount,0),
    products:date===today?current.length:snapshot?.products??null,
    low:date===today?current.filter(p=>p.stock<=p.min).length:snapshot?.low??null};
  });
 }
};
