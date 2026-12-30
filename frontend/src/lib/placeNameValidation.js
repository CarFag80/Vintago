// A saved/manual place must have a real name, never a placeholder or Q-id.
const PLACEHOLDER=new Set(["il luogo della foto","luogo della foto","the photo s place","the photos place","photo s place","photos place","the place in the photo","place in the photo"]);
export function normalizePlaceName(name){return String(name||"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();}
export function isRealPlaceName(name){return typeof name==="string"&&Boolean(name.trim())&&!/^Q\d+$/i.test(name.trim())&&!PLACEHOLDER.has(normalizePlaceName(name));}
