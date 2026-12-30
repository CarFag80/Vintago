import { parsePhotoFile } from "./exif";

jest.mock("exifr", () => ({
  __esModule: true,
  default: { parse: async () => global.__exifMock },
}));

function makeFile() {
  return new File([new Uint8Array([0xff, 0xd8, 0xff])], "photo.jpg", {
    type: "image/jpeg",
    lastModified: 1780000000000,
  });
}

test("invalid EXIF date lands in unknown, photo is not discarded", async () => {
  global.__exifMock = {
    DateTimeOriginal: new Date("not-a-date"),
    CreateDate: "garbage",
    latitude: 41.9028,
    longitude: 12.4964,
    Make: "TestCam",
    Model: "Model X",
  };
  const p = await parsePhotoFile(makeFile());
  expect(p.dateTaken).toBeNull();
  expect(p.dayKey).toBe("unknown");
  expect(p.gps).toEqual({ lat: 41.9028, lng: 12.4964 });
  expect(p.status).toBe("needs_confirmation");
});

test("valid CreateDate is used when DateTimeOriginal is invalid", async () => {
  global.__exifMock = {
    DateTimeOriginal: new Date("not-a-date"),
    CreateDate: new Date("2026-08-15T10:30:00Z"),
    latitude: 41.9028,
    longitude: 12.4964,
  };
  const p = await parsePhotoFile(makeFile());
  expect(p.dateTaken).toBe("2026-08-15T10:30:00.000Z");
  expect(p.dayKey).not.toBe("unknown");
});

test("EXIF without GPS is diagnosed as a copy without location", async () => {
  global.__exifMock = {
    DateTimeOriginal: new Date("2026-12-08T18:11:50Z"),
    Make: "Xiaomi",
    Model: "M2012K11AG",
  };
  const p = await parsePhotoFile(makeFile());
  expect(p.gps).toBeNull();
  expect(p.exifStatus).toBe("no_gps");
  expect(p.cameraModel).toBe("Xiaomi M2012K11AG");
  expect(p.fileSize).toBe(3);
  expect(p.status).toBe("unknown_location");
});

test("file without EXIF is diagnosed separately", async () => {
  global.__exifMock = undefined;
  const p = await parsePhotoFile(makeFile());
  expect(p.gps).toBeNull();
  expect(p.exifStatus).toBe("no_exif");
  expect(p.dateTaken).toBeNull();
});

test("zero GPS coordinates are not treated as a real position", async () => {
  global.__exifMock = { latitude: 0, longitude: 0, Make: "Xiaomi" };
  const p = await parsePhotoFile(makeFile());
  expect(p.gps).toBeNull();
  expect(p.exifStatus).toBe("no_gps");
});

test("undecodable preview is explicit instead of a blank image", async () => {
  global.__exifMock = { Make: "Xiaomi", Model: "M2012K11AG" };
  const p = await parsePhotoFile(new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "photo.jpg", { type: "image/jpeg", lastModified: 1780000000000 }));
  expect(p.previewStatus).toBe("unavailable");
  expect(p.previewUrl).toBeNull();
  expect(p.fileKind).toBe("jpeg");
});

test("decodable JPEG gets a downscaled preview instead of unavailable", async () => {
  global.__exifMock = { DateTimeOriginal: new Date("2017-06-02T17:02:04Z") };
  const originalBitmap = global.createImageBitmap;
  const originalCreateElement = document.createElement.bind(document);
  global.createImageBitmap = jest.fn(async () => ({ width: 4000, height: 3000, close: jest.fn() }));
  document.createElement = (tag) => tag === "canvas"
    ? { width: 0, height: 0, getContext: () => ({ fillRect: jest.fn(), drawImage: jest.fn() }), toDataURL: () => `data:image/jpeg;base64,${"x".repeat(64)}` }
    : originalCreateElement(tag);
  try {
    const p = await parsePhotoFile(new File([new Uint8Array([0xff,0xd8,0xff,0xe0])], "IMG_20170602_170204.jpg", { type: "image/jpeg", lastModified: 1496420524000 }));
    expect(p.previewStatus).toBe("ready");
    expect(p.previewError).toBeNull();
    expect(p.previewUrl).toMatch(/^data:image\/jpeg/);
    expect(p.imageWidth).toBe(4000);
  } finally {
    global.createImageBitmap = originalBitmap;
    document.createElement = originalCreateElement;
  }
});

test("JPEG decode failure is repairable, not unsupported format", async () => {
  global.__exifMock = {};
  const p = await parsePhotoFile(new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "photo.jpg", { type: "image/jpeg", lastModified: 1780000000000 }));
  expect(p.previewStatus).toBe("unavailable");
  expect(p.previewError).toBe("decode_failed");
});

test("OffsetTimeOriginal gives the real instant and photo-local day", async () => {
  // exifr revives the naive wall time in the browser timezone; the
  // components below are 2026-12-27 00:30 local wall time at +09:00.
  global.__exifMock = {
    DateTimeOriginal: new Date(2026, 11, 27, 0, 30, 0),
    OffsetTimeOriginal: "+09:00",
    SubSecTimeOriginal: "434",
    latitude: 35.6762,
    longitude: 139.6503,
  };
  const p = await parsePhotoFile(makeFile());
  expect(p.dateTaken).toBe("2026-12-26T15:30:00.434Z");
  expect(p.dayKey).toBe("2026-12-27");
});

test("raw GPS DMS tags honour south and west hemisphere references", async () => {
  global.__exifMock = {
    DateTimeOriginal: new Date(2026, 0, 15, 12, 0, 0),
    GPSLatitude: [33, 51, 24.48], GPSLatitudeRef: "S",
    GPSLongitude: [74, 0, 21.5], GPSLongitudeRef: "W",
  };
  const p = await parsePhotoFile(makeFile());
  expect(p.gps.lat).toBeCloseTo(-33.8568, 6);
  expect(p.gps.lng).toBeCloseTo(-74.005972, 6);
  expect(p.exifStatus).toBe("gps");
});

test("XMP GPSPosition string is a recoverable position fallback", async () => {
  global.__exifMock = {
    DateTimeOriginal: new Date(2026, 0, 15, 12, 0, 0),
    GPSPosition: "41,54.171N 12,29.788E",
  };
  const p = await parsePhotoFile(makeFile());
  expect(p.gps.lat).toBeCloseTo(41.90285, 5);
  expect(p.gps.lng).toBeCloseTo(12.496467, 5);
});
