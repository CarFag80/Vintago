import fs from "fs";
import path from "path";
const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");
test("mobile maps do not capture one-finger page scroll until activated", () => {
  const overlay = read("src/components/MapGestureOverlay.jsx");
  expect(overlay).toContain("touch-pan-y");
  expect(overlay).toContain('t("map.activate")');
  expect(overlay).toContain('t("map.deactivate")');
  for (const file of ["src/components/JourneyMap.jsx", "src/components/AllTripsMap.jsx"]) {
    const src = read(file);
    expect(src).toContain("dragging={mapActive}");
    expect(src).toContain("touchZoom={mapActive}");
    expect(src).toContain("scrollWheelZoom={mapActive}");
    expect(src).toContain("MapGestureOverlay");
  }
  const preview = read("src/components/PlacePreview.jsx");
  expect(preview).toContain("dragging={false}");
  expect(preview).toContain("touch-pan-y");
});
