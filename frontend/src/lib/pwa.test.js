import fs from "fs";
import path from "path";
import { isIosSafari, isStandalone, registerServiceWorker } from "./pwa";

const read = (relative) => fs.readFileSync(path.join(process.cwd(), relative), "utf8");
const pngSize = (file) => {
  const buf = fs.readFileSync(file);
  expect(buf.subarray(1, 4).toString()).toBe("PNG");
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
};

test("manifest has the installability fields and relative Pages-safe paths", () => {
  const manifest = JSON.parse(read("public/manifest.json"));
  expect(manifest.name).toMatch(/Vintago/);
  expect(manifest.short_name).toBe("Vintago");
  expect(manifest.description.length).toBeGreaterThan(20);
  expect(manifest.start_url).toBe(".");
  expect(manifest.scope).toBe(".");
  expect(manifest.display).toBe("standalone");
  expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);
  expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  const bySize = Object.fromEntries(manifest.icons.map((i) => [`${i.sizes}:${i.purpose}`, i]));
  expect(bySize["192x192:any"].src).toBe("icons/icon-192.png");
  expect(bySize["512x512:any"].src).toBe("icons/icon-512.png");
  expect(bySize["512x512:maskable"].src).toBe("icons/icon-maskable-512.png");
  manifest.icons.forEach((icon) => expect(icon.src.startsWith("/")).toBe(false));
});

test("generated icons are real PNGs at the declared sizes", () => {
  // Icons are generated at prestart/prebuild, not committed as binaries.
  const { generate } = require("../../scripts/generate-icons");
  const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "vintago-icons-"));
  generate(dir);
  expect(pngSize(path.join(dir, "icon-192.png"))).toEqual([192, 192]);
  expect(pngSize(path.join(dir, "icon-512.png"))).toEqual([512, 512]);
  expect(pngSize(path.join(dir, "icon-maskable-512.png"))).toEqual([512, 512]);
  expect(pngSize(path.join(dir, "apple-touch-icon.png"))).toEqual([180, 180]);
});

test("index.html links the manifest and carries the iOS meta tags", () => {
  const html = read("public/index.html");
  expect(html).toContain('rel="manifest" href="%PUBLIC_URL%/manifest.json"');
  expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
  expect(html).toContain('name="apple-mobile-web-app-status-bar-style"');
  expect(html).toContain('rel="apple-touch-icon" sizes="180x180"');
});

test("service worker never caches cross-origin or non-GET traffic", () => {
  const sw = read("public/service-worker.js");
  expect(sw).toContain('request.method !== "GET"');
  expect(sw).toContain("url.origin !== self.location.origin");
  expect(sw).toContain("skipWaiting");
  expect(sw).toContain("clients.claim");
  expect(sw).toContain("caches.delete");
});

test("service worker registers only in production, under the base path", async () => {
  const register = jest.fn().mockResolvedValue({ scope: "/Vintago/" });
  const nav = { serviceWorker: { register } };
  const win = { document: { readyState: "complete" }, addEventListener: jest.fn() };

  await expect(
    registerServiceWorker({ env: "development", publicUrl: "/Vintago", nav, win }),
  ).resolves.toBeNull();
  expect(register).not.toHaveBeenCalled();

  await registerServiceWorker({ env: "production", publicUrl: "/Vintago", nav, win });
  expect(register).toHaveBeenCalledWith("/Vintago/service-worker.js");
});

test("standalone and iOS Safari detection", () => {
  expect(isStandalone({ matchMedia: () => ({ matches: true }), navigator: {} })).toBe(true);
  expect(isStandalone({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } })).toBe(true);
  expect(isStandalone({ matchMedia: () => ({ matches: false }), navigator: {} })).toBe(false);

  const iphoneSafari = {
    navigator: {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      maxTouchPoints: 5,
    },
  };
  const iphoneChrome = {
    navigator: {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1",
      maxTouchPoints: 5,
    },
  };
  expect(isIosSafari(iphoneSafari)).toBe(true);
  expect(isIosSafari(iphoneChrome)).toBe(false);
});
