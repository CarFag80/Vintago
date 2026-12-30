export function nextPhotoToFix(photos = [], currentPhotoId, excludeIds = []) {
  const excluded = new Set([currentPhotoId, ...excludeIds]);
  const ordered = [...photos].sort((a,b)=>String(a.dateTaken||"").localeCompare(String(b.dateTaken||"")));
  const start = Math.max(0, ordered.findIndex((p)=>p.id===currentPhotoId));
  const rotated = [...ordered.slice(start+1), ...ordered.slice(0,start+1)];
  return rotated.find((p)=>!excluded.has(p.id) && (p.placeProposal || !(p.linkedStopIds||[]).length)) || null;
}
