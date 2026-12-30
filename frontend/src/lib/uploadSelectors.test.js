import fs from "fs";
import path from "path";

const read = (relative) => fs.readFileSync(path.join(process.cwd(), relative), "utf8");

test("phone shows archive first and gallery second, outside other options", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  const archive = upload.indexOf('archiveLabel(primaryClass, "upload-button-archive")');
  const gallery = upload.indexOf('galleryLabel(secondaryClass, "upload-button-gallery")');
  expect(archive).toBeGreaterThan(-1);
  expect(gallery).toBeGreaterThan(archive);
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
  // Archive must be a generic document picker: an image-filtered
  // accept list routes Android to the Photo Picker, which redacts GPS.
  expect(upload).toContain('accept="*/*"');
  expect(upload).not.toContain('accept=".jpg,.jpeg,.jfif,.png,.webp,.heic,.heif,.avif"');
  // Regression a43c7c9 (12 Dec): extension accept replaced the proven
  // generic document picker from 3a2b645 and GPS stopped arriving.
  // The generic input alone still arrived redacted on Carmine's Chrome,
  // so archive now tries File System Access with no image types first.
  expect(upload).toContain("window.showOpenFilePicker");
  expect(upload).toContain("excludeAcceptAllOption: false");
  expect(upload).not.toContain("types:");
  expect(upload).toContain("originalsRef.current?.click()");
  expect(upload).toContain("upload-received-diagnosis");
  expect(upload.match(/multiple/g).length).toBeGreaterThanOrEqual(2);
  expect(upload).toContain("htmlFor={galleryId}");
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

test("android gps redaction guidance is honest, no zip fallback", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  const translations = read("src/i18n/translations.js");
  expect(translations).toContain("DCIM › Camera");
  expect(translations).toContain("Android può rimuovere il GPS");
  expect(translations).toContain("Photo Picker redige i metadati di posizione");
  expect(translations).not.toContain("ZIP");
  expect(upload).not.toContain("upload-button-zip");
  expect(translations).not.toContain("controlla anche che browser o app abbiano posizione esatta");
});
