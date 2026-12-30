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
  const panel = read("src/components/PlaceAssigner.jsx");
  const propagation = read("src/components/PlacePropagationOffer.jsx");
  expect(upload).toContain("flex flex-col gap-2 sm:flex-row sm:flex-wrap");
  expect(upload).toContain("min-h-[52px]");
  expect(timeline).toContain("rounded-2xl");
  expect(card).toContain("scroll-mt-24");
  expect(panel).toContain("sm:flex-row");
  expect(panel).toContain("min-h-[52px]");
  expect(propagation).toContain("grid-cols-3");
  expect(propagation).toContain("min-h-[52px]");
});

test("no artificial empty tail: one tab-bar reserve, no stretched footer", () => {
  const shell = read("src/components/AppShell.jsx");
  const css = read("src/index.css");
  const nav = read("src/components/TopNav.jsx");
  // Content keeps its natural height: main is not a flex spacer and
  // the footer is not pushed to the viewport bottom.
  expect(shell).not.toContain("min-h-screen");
  expect(shell).not.toContain("flex-1");
  expect(shell).not.toContain("pb-28");
  expect(shell).not.toContain("mt-12");
  // Footer only closes the marketing home before any photo exists,
  // immediately after the content.
  expect(shell).toContain('location.pathname === "/" && state.photos.length === 0');
  expect(shell).toContain("mt-8");
  // One bottom reserve: compact 48px tab bar + safe area; pages add pb-6.
  expect(css).toContain("--vintago-tabbar-height: 48px");
  expect(nav).toContain("h-12 min-h-[48px]");
  expect(nav).toContain("text-[10px]");
  expect(nav).not.toContain("backdrop-blur-xl lg:hidden");
  expect(css).toContain("env(safe-area-inset-bottom");
  expect(css).toContain("--vintago-bottom-reserve: calc(var(--vintago-tabbar-height) + var(--vintago-safe-area-bottom))");
  expect(css).toContain(".app-main");
  expect(nav).toContain("app-tabbar");
  expect(nav).toContain("app-tabbar fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-vintago-border/50 lg:hidden");
  expect(css).toContain("background: rgb(252 250 248 / 0.72)");
  expect(css).toContain("backdrop-filter: blur(14px) saturate(1.25)");
  for (const page of ["src/pages/Home.jsx", "src/pages/Timeline.jsx", "src/pages/MapPage.jsx", "src/pages/Summary.jsx"]) {
    const source = read(page);
    expect(source).not.toContain("pb-28");
    expect(source).toContain("pb-6");
    expect(source).toContain("lg:pb-10");
  }
});

test("empty screens centre in the available space and mobile map fits its screen", () => {
  const css = read("src/index.css");
  expect(css).toContain(".empty-state-page");
  expect(css).toContain("100dvh - var(--vintago-topbar-height) - var(--vintago-bottom-reserve)");
  expect(css).toContain("place-items: center");
  for (const page of ["src/pages/Timeline.jsx", "src/pages/MapPage.jsx", "src/pages/Summary.jsx"]) {
    expect(read(page)).toContain("empty-state-page");
  }
  // Phone map height is the viewport left after bars and headers,
  // desktop keeps the generous map beside the stops panel.
  expect(css).toContain(".map-page-frame");
  expect(css).toContain("clamp(16rem, calc(100dvh - 29rem), 34rem)");
  expect(css).toContain("clamp(28rem, 62vh, 42rem)");
  expect(read("src/pages/MapPage.jsx")).toContain('heightClassName="map-page-frame"');
  expect(read("src/pages/Summary.jsx")).toContain('heightClassName="summary-map-frame"');
});

test("unknown date offers manual date entry first, anchored and focused", () => {
  const actions = read("src/components/DatelessPhotoActions.jsx");
  const card = read("src/components/TimelineDayCard.jsx");
  // Date is the primary closed-state action, before "put in a trip".
  expect(actions.indexOf("dateless-open-date-")).toBeLessThan(actions.indexOf("dateless-open-${photo.id}"));
  expect(actions).toContain('openPanel("date")');
  expect(actions).toContain("panelRef.current?.scrollIntoView");
  expect(actions).toContain("dateInputRef.current");
  expect(actions).toContain("scroll-mt-24");
  // In the card it sits above the manual place search, not below it.
  expect(card.indexOf("DatelessPhotoActions")).toBeLessThan(card.indexOf("<PlaceAssigner"));
  expect(card.match(/<DatelessPhotoActions/g)).toHaveLength(1);
});
