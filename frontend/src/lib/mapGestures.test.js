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
  // A partially visible map can put its top-right button beside the
  // fixed tab bar while scrolling. Both frames must isolate their
  // z-500 overlay below the z-50 tab bar, never above its tabs.
  const nav = read("src/components/TopNav.jsx");
  expect(nav).toContain("app-tabbar fixed inset-x-0 bottom-0 z-50");
  for (const file of ["src/components/JourneyMap.jsx", "src/components/AllTripsMap.jsx"]) {
    expect(read(file)).toContain("relative z-0 isolate");
  }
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
    // Pin details are a panel below the map, never a Leaflet popup
    // covering actions or hiding photos.
    expect(src).not.toContain("<Popup");
  }
  const preview = read("src/components/PlacePreview.jsx");
  expect(preview).toContain("dragging={false}");
  expect(preview).toContain("touch-pan-y");
});


test("confirming a stop keeps page scroll anchored and returns gestures to the page", () => {
  const confirmList = read("src/components/ConfirmStopsList.jsx");
  expect(confirmList).toContain("anchorRef");
  expect(confirmList).toContain("window.scrollBy");
  expect(confirmList).toContain("justConfirmed");
  expect(confirmList).toContain("pending.length === 0 && !justConfirmed");

  const journeyMap = read("src/components/JourneyMap.jsx");
  expect(journeyMap).toContain('data-testid="map-place-panel"');
  expect(journeyMap).toContain('data-testid="map-place-gallery"');
  expect(journeyMap).toContain("overflow-x-auto");
  expect(journeyMap).toContain("snap-x");
  expect(journeyMap).toContain('data-testid="map-place-panel-close"');
  expect(journeyMap).toContain("sticky bottom-0");
  expect(journeyMap).toContain("setMapActive(false)");
  expect(journeyMap).toContain("window.scrollTo({ top: scrollY");
});
