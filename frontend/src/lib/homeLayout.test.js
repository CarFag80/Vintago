import fs from "fs";
import path from "path";
const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");
test("Casa setting anchors to page bottom above footer and scrolls after many trips", () => {
  const home = read("src/pages/Home.jsx");
  const css = read("src/index.css");
  expect(home).toContain("home-page-layout");
  expect(home.match(/home-settings-anchor/g)).toHaveLength(4);
  expect(css).toContain("min-height: calc(100dvh - var(--vintago-topbar-height) - var(--vintago-bottom-reserve))");
  expect(css).toContain("flex-direction: column");
  expect(css).toContain(".home-settings-anchor");
  expect(css).toContain("margin-top: auto");
});
