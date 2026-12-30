import { detectFileKind, extractZipImages, inferFileKind, listZipEntries, readFileKind } from "./photoFiles";

test("detects image kinds by signature, rejects others", () => {
  expect(detectFileKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
  expect(
    detectFileKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ).toBe("png");
  const webp = new Uint8Array(16);
  webp.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  webp.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  expect(detectFileKind(webp)).toBe("webp");
  const heic = new Uint8Array(16);
  heic.set([0x66, 0x74, 0x79, 0x70], 4); // ftyp
  heic.set([0x68, 0x65, 0x69, 0x63], 8); // heic
  expect(detectFileKind(heic)).toBe("heic");
  expect(detectFileKind(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBeNull(); // PDF
  expect(detectFileKind(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe("zip");
});

// Build a minimal stored (uncompressed) ZIP in memory.
function makeZip(entries) {
  const encoder = { encode: (str) => new Uint8Array([...str].map((c) => c.charCodeAt(0))) };
  const chunks = [];
  const central = [];
  let offset = 0;
  const u16 = (v) => new Uint8Array([v & 0xff, (v >> 8) & 0xff]);
  const u32 = (v) =>
    new Uint8Array([v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff]);
  for (const { name, data } of entries) {
    const nameBytes = encoder.encode(name);
    const local = [
      u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(0), u32(data.length), u32(data.length),
      u16(nameBytes.length), u16(0), nameBytes, data,
    ];
    const localSize = local.reduce((n, c) => n + c.length, 0);
    chunks.push(...local);
    central.push(
      u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(0), u32(data.length), u32(data.length),
      u16(nameBytes.length), u16(0), u16(0), u16(0), u16(0),
      u32(0), u32(offset), nameBytes
    );
    offset += localSize;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = [
    u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length),
    u32(centralSize), u32(offset), u16(0),
  ];
  const all = [...chunks, ...central, ...end];
  const total = all.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of all) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

test("extracts images from a ZIP and ignores non-images", async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const zip = makeZip([
    { name: "DCIM/Camera/IMG_1.jpg", data: jpeg },
    { name: "notes.txt", data: new Uint8Array([104, 101, 108, 108, 111]) },
  ]);
  expect(listZipEntries(zip.buffer).map((e) => e.name)).toEqual([
    "DCIM/Camera/IMG_1.jpg",
    "notes.txt",
  ]);
  const file = new File([zip], "originals.zip", { type: "application/zip" });
  const { images, skipped } = await extractZipImages(file);
  expect(images).toHaveLength(1);
  expect(images[0].name).toBe("IMG_1.jpg");
  expect(skipped).toEqual(["notes.txt"]);
});

test("Photo Picker JPEG with unreadable head is not unsupported", async () => {
  const pickerFile = {
    name: "11290.jpg",
    type: "image/jpeg",
    slice: () => ({ arrayBuffer: async () => new ArrayBuffer(0) }),
  };
  expect(inferFileKind(pickerFile)).toBe("jpeg");
  await expect(readFileKind(pickerFile)).resolves.toBe("jpeg");
  const brokenPickerFile = {
    name: "11290.jpg",
    type: "",
    slice: () => ({ arrayBuffer: async () => { throw new Error("unreadable"); } }),
  };
  await expect(readFileKind(brokenPickerFile)).resolves.toBe("jpeg");
});
