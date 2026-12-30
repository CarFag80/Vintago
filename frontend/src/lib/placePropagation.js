export function nearbyUnplacedPhotos(photos=[], source, excludeIds=[], windowHours=12){
 if(!source) return [];
 const excluded=new Set([source.id,...excludeIds]);
 const sourceTime=Date.parse(source.dateTaken||"");
 return photos.filter(p=>{
  if(excluded.has(p.id)||p.gps||(p.linkedStopIds||[]).length) return false;
  if(source.dayKey&&source.dayKey!=="unknown"&&p.dayKey===source.dayKey) return true;
  const t=Date.parse(p.dateTaken||"");
  return Number.isFinite(sourceTime)&&Number.isFinite(t)&&Math.abs(t-sourceTime)<=windowHours*3600*1000;
 }).sort((a,b)=>String(a.dateTaken||"").localeCompare(String(b.dateTaken||"")));
}
