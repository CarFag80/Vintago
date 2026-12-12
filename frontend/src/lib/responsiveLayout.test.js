import fs from "fs";
import path from "path";

const read = (relative) => fs.readFileSync(path.join(process.cwd(), relative), "utf8");

test("map legend is in normal flow and cannot overlap the trip bar", () => {
  const mapPage = read("src/pages/MapPage.jsx");
  expect(mapPage).not.toContain("absolute top-4 left-4");
  expect(mapPage).toContain("flex flex-wrap items-center gap-2");
  expect(mapPage).toContain("lg:grid-cols-[minmax(0,1fr)_22rem]");
});

test("manual stop fields stay readable in a narrow side panel", () => {
  const form = read("src/components/ManualStopForm.jsx");
  expect(form).not.toContain("sm:grid-cols-3");
  expect(form).toContain("min-[420px]:grid-cols-2");
  expect(form).toContain("min-[420px]:col-span-2");
  expect(form).toContain("min-[560px]:flex-row");
});

test("tablet uses bottom navigation before the desktop header can crowd", () => {
  const nav = read("src/components/TopNav.jsx");
  expect(nav).toContain("hidden min-w-0 items-center");
  expect(nav).toContain("lg:flex");
  expect(nav).toContain("lg:hidden");
});
