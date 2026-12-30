import fs from "fs";
import path from "path";

const read = (relative) => fs.readFileSync(path.join(process.cwd(), relative), "utf8");

test("phone shows gallery first and archive second, outside other options", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  const gallery = upload.indexOf('galleryLabel(primaryClass, "upload-button-gallery")');
  const archive = upload.indexOf('archiveLabel(secondaryClass, "upload-button-archive")');
  expect(gallery).toBeGreaterThan(-1);
  expect(archive).toBeGreaterThan(gallery);
  expect(upload).not.toContain("gallery_option");
  expect(upload).not.toContain("upload.gallery_option_body");
});

test("desktop has one photo action and drag and drop", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  expect(upload).toContain('archiveLabel(primaryClass, "upload-button-originals", "upload.choose")');
  expect(upload).toContain("onDrop={onDrop}");
  expect(upload).toContain('t("upload.or_drag")');
});

test("native labels use direct gallery and file selectors", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  expect(upload).toContain('accept="image/*"');
  expect(upload).toContain('accept=".jpg,.jpeg,.jfif,.png,.webp,.heic,.heif,.avif"');
  expect(upload).not.toContain('accept="*/*"');
  expect(upload.match(/multiple/g)).toHaveLength(2);
  expect(upload).toContain("htmlFor={galleryId}");
  expect(upload).toContain("htmlFor={originalsId}");
  expect(upload).toContain('e.currentTarget.value = ""');
});

test("selector labels are simple in Italian and English", () => {
  const translations = read("src/i18n/translations.js");
  expect(translations).toContain('gallery: "Scegli da Galleria"');
  expect(translations).toContain('archive: "Scegli da archivio"');
  expect(translations).toContain('gallery: "Choose from Gallery"');
  expect(translations).toContain('archive: "Choose from files"');
});

test("upload result names destination and CTA selects that trip and photo", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  expect(upload).toContain("buildUploadSummary(results, state)");
  expect(upload).toContain("destinationLine(destination)");
  expect(upload).toContain('type: "SET_CURRENT_CONTEXT"');
  expect(upload).toContain("specialContext(destination.kind)");
  expect(upload).toContain("to={destination.to}");
  expect(upload).toContain('t("upload.go_to_photo")');
  expect(upload).not.toContain('to="/photos"');
  const timeline = read("src/pages/Timeline.jsx");
  expect(timeline).toContain('searchParams.get("photo")');
  expect(timeline).toContain("contextForPhoto");
  expect(timeline).toContain("scrollIntoView");
  expect(timeline).toContain("formatTripTitle(focusedTrip, t)");
  const card = read("src/components/TimelineDayCard.jsx");
  expect(card).toContain("timeline-photo-${p.id}");
  expect(card).toContain("ring-vintago-moss/30");
});

test("upload result does not present existing trip stops as a no-GPS photo place", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  expect(upload).toContain("destination.withoutPlace === 0 && formatTripSubtitle(destination, t)");
  expect(upload).toContain('t("upload.done_next_missing_place", lastUpload.withoutPlace)');
  const translations = read("src/i18n/translations.js");
  expect(translations).toContain("Questa foto non ha il GPS e il luogo non è ancora indicato.");
  expect(translations).toContain("Prossimo passo: indica dove è stata scattata.");
  expect(translations).toContain("This photo has no GPS and its place is not set yet.");
  expect(translations).not.toContain("Luogo trovato per ${found} foto");
  expect(translations).not.toContain("Place found for ${found}");
});

test("manual place search is focused and no recognition panel remains", () => {
  const assigner = read("src/components/PlaceAssigner.jsx");
  expect(assigner).toContain("inputRef.current?.focus({ preventScroll: true })");
  expect(assigner).toContain('panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })');
  expect(assigner).toContain("setTimeout(focusSearch, 380)");
  expect(assigner).not.toContain("scopeDay");
  const translations = read("src/i18n/translations.js");
  expect(translations).toContain("entro 3 ore");
  expect(translations).not.toContain("dino:");
  expect(translations).not.toContain("Riconoscimento sperimentale");
});
