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
