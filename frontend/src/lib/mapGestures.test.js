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
  expect(journeyMap).toContain("map-place-panel-action");
  expect(journeyMap).not.toContain("max-h-[72dvh] overflow-y-auto overscroll-contain");
  expect(journeyMap).toContain('block: "start"');
  const css = read("src/index.css");
  expect(css).toContain(".map-place-panel-action");
  expect(css).toContain("bottom: calc(var(--vintago-bottom-reserve) + 0.75rem)");
  expect(journeyMap).toContain("setMapActive(false)");
  expect(journeyMap).toContain("window.scrollTo({ top: scrollY");
});

test("pin colours mean confirmation state, manual origin is ring and pencil", () => {
  const journeyMap = read("src/components/JourneyMap.jsx");
  expect(journeyMap).toContain('vintago-numbered-pin ${s.confirmed === false ? "unconfirmed" : "confirmed"}');
  expect(journeyMap).toContain('s.source === "manual" ? " manual"');
  expect(journeyMap).toContain("manual-badge");
  expect(journeyMap).not.toContain("background:#B95C3E");
  const css = read("src/index.css");
  expect(css).toContain(".vintago-numbered-pin.confirmed { background: var(--vintago-moss); }");
  expect(css).toContain(".vintago-numbered-pin.unconfirmed { background: #d97706; }");
  expect(css).toContain(".vintago-marker-pin.unconfirmed");
  const page = read("src/pages/MapPage.jsx");
  expect(page).toContain('data-testid="map-legend-confirmed"');
  expect(page).toContain('data-testid="map-legend-unconfirmed"');
  expect(page).toContain('data-testid="map-legend-manual"');
  expect(page).toContain('t("map.legend_unconfirmed")');
});
