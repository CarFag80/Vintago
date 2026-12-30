import fs from "fs";
import path from "path";
import { nearbyUnplacedPhotos } from "./placePropagation";

const read = (relative) =>
  fs.readFileSync(path.join(__dirname, "..", relative), "utf8");
const readRoot = (relative) =>
  fs.readFileSync(path.join(__dirname, "../..", relative), "utf8");

test("open-trip context and sheet selector stay persistent and explicit", () => {
  const bar = read("components/TripBar.jsx");
  expect(bar).toContain('data-testid="current-context-header"');
  expect(bar).toContain('t("context.open_trip")');
  expect(bar).toContain('data-testid="context-change"');
  expect(bar).toContain('data-testid="context-selector"');
  expect(bar).toContain('role="dialog"');
  expect(bar).toContain('aria-modal="true"');
  expect(bar).toContain('t("context.open_now")');
  expect(bar).toContain('dispatch({ type: "SET_CURRENT_CONTEXT", context })');
  expect(bar).toContain("sticky top-20 z-40");

  for (const page of ["pages/Timeline.jsx", "pages/MapPage.jsx", "pages/Summary.jsx"]) {
    expect(read(page)).toContain("<TripBar />");
  }
});

test("Foto, Mappa and Riepilogo tabs/routes stay on desktop and mobile", () => {
  const app = read("App.js");
  for (const route of ['path="/"', 'path="/add"', 'path="/photos"', 'path="/map"', 'path="/summary"']) {
    expect(app).toContain(route);
  }
  const nav = read("components/TopNav.jsx");
  for (const item of [
    '{ to: "/", label: t("nav.upload")',
    '{ to: "/photos", label: t("nav.timeline")',
    '{ to: "/add", label: t("nav.add")',
    '{ to: "/map", label: t("nav.map")',
    '{ to: "/summary", label: t("nav.summary")',
  ]) expect(nav).toContain(item);
  expect(nav).toContain('className="hidden min-w-0 items-center');
  expect(nav).toContain("lg:flex");
  expect(nav).toContain("app-tabbar fixed inset-x-0 bottom-0");
  expect(nav).toContain("grid-cols-5");
  expect(nav).toContain("lg:hidden");
  expect(nav).toContain('aria-current={isActive ? "page" : undefined}');
  expect(nav).toContain("h-12 min-h-[48px]");
});

test("current photo stays anchored after focus, search and save", () => {
  const timeline = read("pages/Timeline.jsx");
  expect(timeline).toContain('searchParams.get("photo")');
  expect(timeline).toContain("contextForPhoto(focusedPhotoId, aggregation)");
  expect(timeline).toContain("document.getElementById(`timeline-photo-${focusedPhotoId}`)?.scrollIntoView");
  expect(timeline).toContain('block: "center"');

  const card = read("components/TimelineDayCard.jsx");
  expect(card).toContain("id={`timeline-photo-${p.id}`}");
  expect(card).toContain("scroll-mt-24");
  expect(card).toContain('aria-current={p.id === focusedPhotoId ? "true" : undefined}');
  expect(card).toContain("ring-vintago-moss/30");

  const assigner = read("components/PlaceAssigner.jsx");
  expect(assigner).toContain("document.getElementById(`timeline-photo-${photo.id}`)?.scrollIntoView");
  expect(assigner).toContain("anchorCurrentPhoto();");
});

test("next photo to fix and View on map remain one clear action each", () => {
  const timeline = read("pages/Timeline.jsx");
  expect(timeline).toContain("const firstPlaceToCheck = (currentContextPhotos || []).find(");
  expect(timeline).toContain("!(photo.linkedStopIds || []).length");
  expect(timeline).toContain("to={`/photos?photo=${encodeURIComponent(firstPlaceToCheck.id)}`}");
  expect(timeline).toContain('t("context.check_places")');
  expect(timeline).toContain('to="/map"');
  expect(timeline).toContain('t("photo.view_map")');

  const card = read("components/TimelineDayCard.jsx");
  expect(card).toContain("to={`/map?photo=${encodeURIComponent(p.id)}`}");
  expect(card).toContain("data-testid={`photo-view-map-${p.id}`}");
  expect(card).toContain('t("photo.view_map")');
});

test("Altro luogo opens manual search scrolled and focused for mobile keyboard", () => {
  const card = read("components/TimelineDayCard.jsx");
  expect(card).toContain('t("photo.change_place")');
  expect(card).toContain('buttonLabel={t("photo.indicate_another")}');

  const assigner = read("components/PlaceAssigner.jsx");
  expect(assigner).toContain("panelRef.current?.scrollIntoView({ behavior: \"smooth\", block: \"start\" })");
  expect(assigner).toContain("inputRef.current?.focus({ preventScroll: true })");
  expect(assigner).toContain("setTimeout(focusSearch, 60)");
  expect(assigner).toContain("setTimeout(focusSearch, 380)");
  expect(assigner).toContain("scroll-mt-20");
  expect(assigner).toContain("autoFocus");
  expect(assigner).not.toContain("scopeDay");
});

test("temporal propagation is confirmed, excludable and limited to 3 hours", () => {
  const source = { id: "source", dateTaken: "2026-12-20T10:00:00.000Z", gps: null, linkedStopIds: ["stop"] };
  const stop = { id: "stop", name: "Via del Corso", lat: 41.9009, lng: 12.4803 };
  const photos = [
    source,
    { id: "near", dateTaken: "2026-12-20T12:59:00.000Z", gps: null, linkedStopIds: [] },
    { id: "edge", dateTaken: "2026-12-20T13:00:00.000Z", gps: null, linkedStopIds: [] },
    { id: "far", dateTaken: "2026-12-20T13:01:00.000Z", gps: null, linkedStopIds: [] },
    { id: "saved", dateTaken: "2026-12-20T11:00:00.000Z", gps: null, linkedStopIds: ["other"] },
  ];
  expect(nearbyUnplacedPhotos(photos, source, ["source"], 3, stop).map((p) => p.id))
    .toEqual(["near", "edge"]);

  const offer = read("components/PlacePropagationOffer.jsx");
  expect(offer).toContain("nearbyUnplacedPhotos(state.photos, photo, excludeIds, 3, stop)");
  expect(offer).toContain('type="checkbox"');
  expect(offer).toContain("excluded.has(p.id)");
  expect(offer).toContain('t("place.propagate_apply", selected.length)');
  expect(offer).toContain('t("place.propagate_skip")');

  const card = read("components/TimelineDayCard.jsx");
  expect(card).toContain("setSavedPlace({ photoId: p.id, stop })");
  expect(card).toContain("<PlacePropagationOffer photo={p} stop={savedPlace.stop}");
});

test("Map has no delete action anywhere; Foto keeps confirmed deletion", () => {
  const map = read("components/JourneyMap.jsx");
  expect(map).not.toContain("popup-delete-photo");
  expect(map).not.toContain("renderPhotoDelete");
  // Stop popup: thumbnails, place, date/time and open-photo links in a
  // fluid scroll area. Filenames carry no value and must not appear.
  expect(map).toContain("selectedPhoto.placeName || formatShortDate(selectedPhoto.dateTaken, locale)");
  expect(map).not.toContain("fileName");
  expect(map).toContain("map-place-gallery");
  expect(map).not.toContain("overflow-y-auto overscroll-contain");
  expect(map).toContain("map-place-panel-action");
  expect(map).toContain("formatTime(photo.dateTaken, locale)");
  expect(map).toContain('t("map.open_photo")');

  // Every Map surface: page, pins/popups, stops list under the map,
  // pending-place list and the manual stop form. No trash icon, no
  // stop/photo delete dispatch, no delete test ids or labels.
  for (const file of [
    "pages/MapPage.jsx",
    "components/JourneyMap.jsx",
    "components/StopsList.jsx",
    "components/ConfirmStopsList.jsx",
    "components/ManualStopForm.jsx",
  ]) {
    const source = read(file);
    expect(source).not.toContain("Trash2");
    expect(source).not.toContain("DELETE_STOP");
    expect(source).not.toContain("REMOVE_PHOTO");
    expect(source).not.toContain("stop-delete");
    expect(source).not.toContain('t("stops.delete")');
    expect(source).not.toContain('t("photos_admin.delete_one")');
  }

  // Editing a stop from the Map list stays available.
  const stops = read("components/StopsList.jsx");
  expect(stops).toContain("stop-edit-${stop.id}");
  expect(stops).toContain("onEdit(stop)");

  // Foto keeps single-photo deletion, always behind confirmation.
  const card = read("components/TimelineDayCard.jsx");
  expect(card).toContain("<AlertDialog>");
  expect(card).toContain("remove-photo-${p.id}");
  expect(card).toContain("remove-photo-confirm-${p.id}");
  expect(card).toContain('dispatch({ type: "REMOVE_PHOTO", id: p.id })');
  expect(card).toContain('t("photos_admin.delete_one")');
  expect(card).toContain('t("photos_admin.confirm_delete")');
  expect(card).toContain('t("common.cancel")');
});

test("mobile/desktop layout and PWA shell stay intact without DINO", () => {
  const css = read("index.css");
  expect(css).toContain("--vintago-tabbar-height: 48px");
  expect(css).toContain("env(safe-area-inset-bottom");
  expect(css).not.toContain("vintago-marker-pin.proposal");

  const manifest = JSON.parse(readRoot("public/manifest.json"));
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe(".");
  expect(manifest.scope).toBe(".");
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

  const sw = readRoot("public/service-worker.js");
  expect(sw).toContain('const CACHE_VERSION = "v18"');
  expect(sw).toContain("vintago-dino-v1");
  expect(sw).toContain('key.startsWith("vintago-") && key !== STATIC_CACHE');
  expect(sw).toContain("self.skipWaiting()");
  expect(sw).toContain("self.clients.claim()");
});

test("modals stay above Leaflet and delete confirmation omits filename", () => {
  const bar = read("components/TripBar.jsx");
  expect(bar).toContain("fixed inset-0 z-[1200]");
  expect(bar).toContain("max-h-[88dvh]");
  expect(bar).toContain("overflow-y-auto overscroll-contain");

  const css = read("index.css");
  expect(css).toContain(".leaflet-container");
  expect(css).toContain("z-index: 0");
  expect(css).toContain("isolation: isolate");

  for (const file of ["components/ui/alert-dialog.jsx", "components/ui/dialog.jsx"]) {
    const source = read(file);
    expect(source).toContain("fixed inset-0 z-[1200]");
    expect(source).toContain("z-[1200] grid max-h-[88dvh] overflow-y-auto overscroll-contain");
    expect(source).not.toContain("z-50");
  }

  const alert = read("components/ui/alert-dialog.jsx");
  expect(alert).toContain('"min-w-0 flex-1"');
  expect(alert).toContain('"mt-2 min-w-0 flex-1 sm:mt-0"');

  const translations = read("i18n/translations.js");
  expect(translations).toContain('delete_one_title: "Elimina questa foto"');
  expect(translations).toContain('delete_one_title: "Delete this photo"');
  expect(translations).not.toContain('delete_one_title: (name)');

  for (const file of ["components/TimelineDayCard.jsx"]) {
    const source = read(file);
    expect(source).toContain('t("photos_admin.delete_one_title")');
    expect(source).toContain('t("photos_admin.delete_one_details"');
    expect(source).not.toContain('delete_one_title",');
  }
  expect(read("components/JourneyMap.jsx")).not.toContain('title={photo.fileName}>{photo.fileName}</span>');
});
