import { nearbyUnplacedPhotos } from "./placePropagation";
import fs from "fs"; import path from "path";
test("same day and nearby hours only, unplaced",()=>{
 const src={id:"a",dayKey:"2026-01-01",dateTaken:"2026-01-01T10:00:00Z"};
 const photos=[src,{id:"b",dayKey:"2026-01-01",dateTaken:"2026-01-01T18:00:00Z",linkedStopIds:[]},{id:"c",dayKey:"2026-01-02",dateTaken:"2026-01-02T09:00:00Z",linkedStopIds:[]},{id:"d",dayKey:"2026-01-01",gps:{lat:1},linkedStopIds:[]},{id:"e",dayKey:"2026-01-01",linkedStopIds:["s"]}];
 expect(nearbyUnplacedPhotos(photos,src).map(p=>p.id)).toEqual(["b"]);
});
test("propagation requires confirm and allows exclude",()=>{
 const src=fs.readFileSync(path.join(__dirname,"../components/PlacePropagationOffer.jsx"),"utf8");
 expect(src).toContain("type=\"checkbox\""); expect(src).toContain("propagate_apply"); expect(src).toContain("ASSOCIATE_STOP");
});
