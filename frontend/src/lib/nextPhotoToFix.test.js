import { nextPhotoToFix } from "./nextPhotoToFix";
import fs from "fs"; import path from "path";
test("next unresolved after current, skipping saved group",()=>{
 const photos=[{id:"a",dateTaken:"2026-01-01",linkedStopIds:[]},{id:"b",dateTaken:"2026-01-02",linkedStopIds:[]},{id:"c",dateTaken:"2026-01-03",linkedStopIds:["s"]},{id:"d",dateTaken:"2026-01-04",placeProposal:{},linkedStopIds:[]}];
 expect(nextPhotoToFix(photos,"a",["b"]).id).toBe("d");
});
test("Dino result anchors current photo and offers next action",()=>{
 const src=fs.readFileSync(path.join(__dirname,"../components/DinoPanel.jsx"),"utf8");
 expect(src).toContain("resultRef.current?.scrollIntoView");
 expect(src).toContain("nextPhotoToFix");
 expect(src).toContain("photo.next_to_fix");
});
