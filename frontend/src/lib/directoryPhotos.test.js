import { collectDirectoryPhotos, isDirectoryImageName } from "./directoryPhotos";

const fileHandle = (name, lastModified) => ({
  kind: "file",
  name,
  getFile: async () => ({ name, size: 100, lastModified }),
});
const dirHandle = (name, entries) => ({
  kind: "directory",
  name,
  values: async function* values() { for (const entry of entries) yield entry; },
});

test("directory photos include DCIM/Camera originals newest first", async () => {
  const camera = dirHandle("Camera", [
    fileHandle("old.jpg", 1000),
    fileHandle("notes.txt", 4000),
    fileHandle("new.heic", 3000),
  ]);
  const dcim = dirHandle("DCIM", [camera, fileHandle("root.png", 2000)]);
  const files = await collectDirectoryPhotos(dcim);
  expect(files.map((file) => file.name)).toEqual(["new.heic", "root.png", "old.jpg"]);
});

test("directory image names are limited to photo formats", () => {
  expect(isDirectoryImageName("PXL_1.MV.jpg")).toBe(true);
  expect(isDirectoryImageName("IMG.HEIC")).toBe(true);
  expect(isDirectoryImageName("archive.zip")).toBe(false);
});
