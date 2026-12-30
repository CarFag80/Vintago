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

test("home marketing copy is approved and equivalent in Italian and English", () => {
  expect(translations.it.home.title).toBe("Le tue foto ricordano il viaggio. Vintago lo ricostruisce.");
  expect(translations.it.home.cta_add).toBe("Aggiungi le tue foto");
  expect(translations.en.home.title).toBe("Your photos remember the trip. Vintago rebuilds it.");
  expect(translations.en.home.cta_add).toBe("Add your photos");
  expect(translations.it.home.benefit_places_title).toBe("GPS o luogo manuale");
  expect(translations.en.home.benefit_places_body).toBe("Automatic with GPS, simple without it");
  expect(translations.it.home.lede).toContain("entro 3 ore");
  expect(translations.it.dino).toBeUndefined();
  expect(translations.en.dino).toBeUndefined();
});
