import fs from "fs";
import path from "path";

const source = fs.readFileSync(
  path.join(__dirname, "../components/HomeSettings.jsx"),
  "utf8"
);

test("home panel closes after saving, leaving only Casa / Modifica row", () => {
  expect(source).toContain("const [open, setOpen] = useState(false)");
  expect(source).toContain("<details open={open}");
  expect(source).toContain('setProposal(null); setResults([]); setQuery(""); setOpen(false);');
  expect(source).toContain('t("trips.home_row"');
  expect(source).toContain('t("trips.home_edit")');
});
