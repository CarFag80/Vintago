function km(a,b){if(!a||!b)return Infinity;const r=x=>x*Math.PI/180;const dLat=r(b.lat-a.lat),dLng=r(b.lng-a.lng);const h=Math.sin(dLat/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dLng/2)**2;return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));}
export function nearbyUnplacedPhotos(photos=[], source, excludeIds=[], windowHours=3, stop=null){
 if(!source) return [];
 const excluded=new Set([source.id,...excludeIds]);
 const sourceTime=Date.parse(source.dateTaken||"");
 const reference=stop?.lat!=null?{lat:Number(stop.lat),lng:Number(stop.lng)}:source.gps;
 return photos.filter(p=>{
  if(excluded.has(p.id)||(p.linkedStopIds||[]).length) return false;
  if(p.gps && km(reference,p.gps)>1) return false;
  const t=Date.parse(p.dateTaken||"");
  return Number.isFinite(sourceTime)&&Number.isFinite(t)&&Math.abs(t-sourceTime)<=windowHours*3600*1000;
 }).sort((a,b)=>String(a.dateTaken||"").localeCompare(String(b.dateTaken||"")));
}
