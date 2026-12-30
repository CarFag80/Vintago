import fs from "fs";
import path from "path";
const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");
test("mobile maps do not capture one-finger page scroll until activated", () => {
  const overlay = read("src/components/MapGestureOverlay.jsx");
  expect(overlay).toContain("touch-pan-y");
  expect(overlay).toContain('t("map.activate")');
  expect(overlay).toContain('t("map.deactivate")');
  // Button anchored top-right inside the frame: never sticky, never at
  // the map bottom where the fixed tab bar can cover it while scrolling.
  expect(overlay).toContain("right-3 top-3");
  expect(overlay).not.toContain("bottom-3");
  // React-Leaflet MapContainer props are initial options only, so live
  // Leaflet handlers must be toggled by the controller.
  expect(overlay).toContain("MapInteractionController");
  expect(overlay).toContain("map.dragging");
  expect(overlay).toContain("handler.enable()");
  expect(overlay).toContain("handler.disable()");
  expect(overlay).toContain('container.style.touchAction = active ? "none" : "pan-y"');
  for (const file of ["src/components/JourneyMap.jsx", "src/components/AllTripsMap.jsx"]) {
    const src = read(file);
    expect(src).toContain("<MapInteractionController active={mapActive} />");
    expect(src).toContain("dragging={false}");
    expect(src).not.toContain("dragging={mapActive}");
    expect(src).toContain("MapGestureOverlay");
    // Pin popups auto-pan fully into the readable frame.
    expect(src).toContain("autoPanPaddingTopLeft={[16, 72]}");
    expect(src).toContain("keepInView");
  }
  const preview = read("src/components/PlacePreview.jsx");
  expect(preview).toContain("dragging={false}");
  expect(preview).toContain("touch-pan-y");
});
