import { nearbyUnplacedPhotos } from "./placePropagation";
import fs from "fs"; import path from "path";
test("only close date/time, unplaced",()=>{
 const src={id:"a",dayKey:"2026-01-01",dateTaken:"2026-01-01T10:00:00Z"};
 const photos=[src,{id:"b",dayKey:"2026-01-01",dateTaken:"2026-01-01T12:30:00Z",linkedStopIds:[]},{id:"c",dayKey:"2026-01-02",dateTaken:"2026-01-02T09:00:00Z",linkedStopIds:[]},{id:"d",dayKey:"2026-01-01",gps:{lat:1},linkedStopIds:[]},{id:"e",dayKey:"2026-01-01",linkedStopIds:["s"]}];
 expect(nearbyUnplacedPhotos(photos,src).map(p=>p.id)).toEqual(["b"]);
});
test("propagation requires confirm and allows exclude",()=>{
 const src=fs.readFileSync(path.join(__dirname,"../components/PlacePropagationOffer.jsx"),"utf8");
 expect(src).toContain("type=\"checkbox\""); expect(src).toContain("propagate_apply"); expect(src).toContain("ASSOCIATE_STOP");
});

test("same day far apart and different dates do not propagate",()=>{const src={id:"a",dateTaken:"2026-01-01T10:00:00Z"};const photos=[src,{id:"far",dateTaken:"2026-01-01T18:00:00Z",linkedStopIds:[]},{id:"nextday",dateTaken:"2026-01-02T10:30:00Z",linkedStopIds:[]},{id:"nodate",linkedStopIds:[]}];expect(nearbyUnplacedPhotos(photos,src)).toEqual([]);});

test("GPS photos near confirmed Via del Corso propagate, far GPS do not",()=>{
 const src={id:"a",dateTaken:"2026-01-01T10:00:00Z",gps:{lat:41.902,lng:12.481}};
 const stop={name:"Via del Corso",lat:41.902,lng:12.481};
 const photos=[src,{id:"near",dateTaken:"2026-01-01T11:00:00Z",gps:{lat:41.904,lng:12.483},linkedStopIds:[]},{id:"far",dateTaken:"2026-01-01T11:00:00Z",gps:{lat:41.95,lng:12.55},linkedStopIds:[]}];
 expect(nearbyUnplacedPhotos(photos,src,[],3,stop).map(p=>p.id)).toEqual(["near"]);
});
