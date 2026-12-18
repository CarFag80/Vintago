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

test("dateless actions and focused map stay usable on phone and desktop", () => {
  const actions = read("src/components/DatelessPhotoActions.jsx");
  const card = read("src/components/TimelineDayCard.jsx");
  const map = read("src/pages/MapPage.jsx");
  expect(actions).toContain("min-h-[52px]");
  expect(actions).toContain("sm:grid-cols-2");
  expect(actions).toContain("w-full");
  expect(card).toContain("DatelessPhotoActions");
  expect(card).toContain("/map?photo=");
  expect(map).toContain("focused-photo-banner");
  expect(map).toContain("lg:grid-cols-[minmax(0,1fr)_22rem]");
});

test("upload destinations and focused photo actions stay touchable and wrap", () => {
  const upload = read("src/components/UploadDropzone.jsx");
  const timeline = read("src/pages/Timeline.jsx");
  const card = read("src/components/TimelineDayCard.jsx");
  const panel = read("src/components/DinoPanel.jsx");
  expect(upload).toContain("flex flex-col gap-2 sm:flex-row sm:flex-wrap");
  expect(upload).toContain("min-h-[52px]");
  expect(timeline).toContain("rounded-2xl");
  expect(card).toContain("scroll-mt-24");
  expect(panel).toContain("sm:grid-cols-2");
  expect(panel).toContain("min-h-[48px]");
});
