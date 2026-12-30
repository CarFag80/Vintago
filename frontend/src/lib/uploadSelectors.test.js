import fs from "fs";
import path from "path";

const read = (relative) => fs.readFileSync(path.join(process.cwd(), relative), "utf8");

test("phone offers archive and gallery as two clear multi-photo choices", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  expect(upload).toContain('archiveLabel(primaryClass, "upload-button-archive")');
  expect(upload).toContain('galleryLabel(secondaryClass, "upload-button-gallery")');
  expect(upload).toContain('"upload-button-compact-archive"');
  expect(upload).toContain('"upload-button-compact-gallery"');
  expect(upload).toContain('t("upload.archive_hint")');
  expect(upload).toContain('t(isNativeAndroid ? "upload.gallery_hint_native" : "upload.gallery_hint")');
  expect(upload).not.toContain("showDirectoryPicker");
  expect(upload).not.toContain("collectDirectoryPhotos");
  expect(upload).not.toContain("savePhotoDirectoryHandle");
  expect(upload).not.toContain("upload-button-directory");
  expect(upload).not.toContain("upload.other_options");
});

test("desktop keeps archive, gallery and drag and drop", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  expect(upload).toContain('archiveLabel(primaryClass, "upload-button-archive")');
  expect(upload).toContain('galleryLabel(secondaryClass, "upload-button-gallery")');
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
  // The archive choice is the historical native-label document picker.
  // File System Access and the Camera-folder path were also tried on
  // Carmine's phone and still arrived without GPS, so they are not kept
  // as extra complexity or presented as a GPS fix.
  expect(upload).toContain("htmlFor={originalsId}");
  expect(upload).not.toContain("window.showOpenFilePicker");
  expect(upload).not.toContain("originalsRef.current?.click()");
  expect(upload).not.toContain("upload-received-diagnosis");
  expect(upload).not.toContain("received_diagnosis");
  expect(upload.match(/\n\s+multiple\n/g)).toHaveLength(2);
  expect(upload).toContain("htmlFor={galleryId}");
  expect(upload).toContain('e.currentTarget.value = ""');
});

test("selector labels are simple in Italian and English", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  const translations = read("src/i18n/translations.js");
  expect(translations).toContain('gallery: "Scegli da Galleria"');
  expect(translations).toContain('archive: "Scegli da archivio"');
  expect(translations).toContain('gallery: "Choose from Gallery"');
  expect(translations).toContain('archive: "Choose from files"');
  expect(translations).toContain("Puoi scegliere più foto insieme dai file originali.");
  expect(translations).toContain("Puoi scegliere più foto insieme. Su Android il luogo può non arrivare da nessuna delle due scelte");
  expect(translations).toContain("Puoi scegliere più foto insieme dalla Galleria.");
  expect(upload).toContain('window.location.hostname === "vintago.local"');
  expect(translations).toContain("Pick several photos at once from the original files.");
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
  expect(translations).toContain("Android non ha passato a Vintago il luogo di questa foto.");
  expect(translations).toContain("Indicalo una volta qui.");
  expect(translations).toContain("Android did not pass this photo’s place to Vintago.");
  expect(translations).toContain('indicate_place: "Indica il luogo"');
  expect(upload).toContain('t("upload.indicate_place")');
  expect(upload).not.toContain('t("upload.is_home"');
  expect(upload).not.toContain('assignHomeToMissing');
  expect(translations).not.toContain('is_home:');
  expect(translations).not.toContain('È a casa');
  expect(translations).not.toContain('It is at home');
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

test("android gps limit is brief, no zip or folder workaround", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  const translations = read("src/i18n/translations.js");
  expect(translations).toContain("Su Android il luogo può non arrivare da nessuna delle due scelte: lo indichi dopo, una volta.");
  expect(translations).toContain("Android può non passare il luogo della foto alle web app. Indicalo una volta per nome.");
  expect(translations).not.toContain("Foto dalla cartella Camera");
  expect(translations).not.toContain("DCIM › Camera");
  expect(translations).not.toContain("Photo Picker");
  expect(translations).not.toContain("File ricevuto da Vintago");
  expect(translations).not.toContain("ZIP");
  expect(upload).not.toContain("upload-button-zip");
});


test("delete everything is absent from Add and hidden behind Summary options", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  const translations = read("src/i18n/translations.js");
  expect(upload).not.toContain("DeletePhotosButton");
  expect(upload).not.toContain("delete-loaded-photos");
  expect(upload).not.toContain('t("photos_admin.loaded"');
  expect(translations).not.toContain("Elimina le foto caricate");
  expect(translations).not.toContain("Delete loaded photos");

  const summary = read("src/pages/Summary.jsx");
  const actions = read("src/components/ExportActions.jsx");
  expect(summary).toContain("<ExportActions />");
  expect(actions).toContain("<details");
  expect(actions).toContain('t("trips.other_options")');
  expect(actions.indexOf("<details")).toBeLessThan(actions.indexOf('data-testid="clear-all-button"'));
  expect(actions).toContain('data-testid="clear-confirm-dialog"');
  expect(actions).toContain('data-testid="clear-cancel"');
  expect(actions).toContain('data-testid="clear-confirm"');
});
