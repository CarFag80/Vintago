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
