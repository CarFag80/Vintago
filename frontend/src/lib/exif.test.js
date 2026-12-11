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
