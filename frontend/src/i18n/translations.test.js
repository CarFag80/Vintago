import { translations } from "./translations";

test("missing-location copy is device-neutral in Italian and English", () => {
  expect(translations.it.diagnosis.no_gps_title).toBe("Questa copia della foto non contiene la posizione");
  expect(translations.en.diagnosis.no_gps_title).toBe("This copy of the photo has no location");
  expect(translations.it.diagnosis.no_gps_title).not.toMatch(/telefono/i);
  expect(translations.en.diagnosis.no_gps_title).not.toMatch(/phone/i);
  expect(translations.it.photo.preview_repair).toMatch(/rigenerare/);
  expect(translations.en.photo.preview_repair).toMatch(/regenerate/);
});

test("add navigation label does not duplicate the plus icon", () => {
  expect(translations.it.nav.add).toBe("Aggiungi");
  expect(translations.en.nav.add).toBe("Add");
});
