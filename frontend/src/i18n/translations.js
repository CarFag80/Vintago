export const SUPPORTED_LOCALES = ["en", "it"];
export const DEFAULT_LOCALE = "en";

export const translations = {
  en: {
    common: {
      brand_tagline: "Route from memories",
      photo_count: (n) => `${n} photo${n === 1 ? "" : "s"}`,
      stop_count: (n) => `${n} stop${n === 1 ? "" : "s"}`,
      cancel: "Cancel",
      save: "Save",
      delete: "Delete",
      edit: "Edit",
      close: "Close",
      language: "Language",
    },
    nav: {
      upload: "Upload",
      timeline: "Timeline",
      map: "Map",
      summary: "Summary",
      toggle_nav: "Toggle navigation",
    },
    footer: {
      tagline: "Rebuild your route from memories. Stored privately in your browser.",
    },
    storage: {
      toast_quota:
        "Couldn't save in this browser (storage full). Export your journey as JSON to avoid losing it.",
    },
    home: {
      eyebrow: "Rebuild routes from memory",
      title: "Turn old photos into a journey you can revisit.",
      lede:
        "Vintago reads EXIF data from your photo library — dates, GPS, and camera — then reconstructs your trip as a timeline and an interactive map. Everything happens locally in your browser.",
      cta_continue: "Continue to timeline",
      cta_how: "How it works",
      hero_alt: "Vintage camera resting on a topographical map",
      feature_exif_title: "EXIF in the browser",
      feature_exif_body:
        "Dates, GPS, and camera model are extracted locally with exifr — nothing is uploaded.",
      feature_pin_title: "Pin missing locations",
      feature_pin_body:
        "Drop manual stops to fill the gaps when photos don't carry GPS coordinates.",
      feature_private_title: "Private by default",
      feature_private_body:
        "Your journey is stored in localStorage and can be exported as a single JSON file.",
      step_label: "Step",
      step1_title: "Drop photos",
      step1_body: "JPG and PNG work best. Bring as many as you want.",
      step2_title: "Review the timeline",
      step2_body: "Photos are grouped by the date they were taken.",
      step3_title: "Map your stops",
      step3_body: "Click the map to confirm where each chapter happened.",
    },
    upload: {
      drop_title: "Drop photos here to begin",
      drop_body:
        "Vintago reads EXIF metadata locally in your browser. Your photos never leave your device. Supported formats: JPG, PNG.",
      choose: "Choose photos",
      or_drag: "or drag & drop",
      add_more: "Add photos",
      processing: "Reading EXIF metadata…",
      toast_skipped: (n) =>
        `${n} file${n === 1 ? "" : "s"} skipped — only JPG and PNG are supported.`,
      toast_imported: (n) =>
        `Imported ${n} photo${n === 1 ? "" : "s"}.`,
      toast_duplicates: (n) =>
        `${n} duplicate${n === 1 ? "" : "s"} skipped.`,
      toast_failed: (n) =>
        `${n} file${n === 1 ? "" : "s"} couldn't be read.`,
      toast_no_new: "No new photos added.",
      toast_error: "Something went wrong while processing photos.",
    },
    timeline: {
      eyebrow: "Your trip in motion",
      title: "Timeline",
      subtitle:
        "Photos grouped by the day they were taken. Expand a day to review thumbnails and remove anything that doesn't belong.",
      with_gps: (n) => `${n} with GPS`,
      confirmed: (n) => `${n} confirmed`,
      unknown_date_note:
        "These photos don't have a valid EXIF date. They appear here so you can still associate them with stops manually.",
      remove_photo: "Remove photo",
      empty_title: "Nothing on the timeline yet",
      empty_body: "Upload some photos and Vintago will sort them by day for you.",
      empty_cta: "Go to upload",
      unknown_date_label: "Unknown date",
      status_confirmed: "Confirmed",
      status_needs_confirmation: "Needs confirmation",
      status_unknown_location: "Location unknown",
    },
    map: {
      eyebrow: "Plot the route",
      title: "Map",
      subtitle:
        "Photos with GPS appear as pins. Click anywhere on the map to drop a manual stop and link the photos that belong to that place.",
      toggle_stops: "Stops",
      hide_stops: "Hide stops",
      legend_confirmed: "Confirmed",
      legend_unconfirmed: "Needs confirmation",
      legend_stop: "Manual stop",
      tip_label: "Tip",
      tip_body:
        "Click anywhere on the map to drop a new stop. You can link photos from that day so they turn green and become confirmed.",
      empty_title: "No places to plot yet",
      empty_body:
        "Upload photos first or jump straight to the timeline to start building stops.",
      empty_cta: "Upload photos",
      popup_stop: "Stop",
      popup_manual: "Manual",
      popup_exif: "EXIF",
      popup_linked_photos: (n) =>
        `${n} linked photo${n === 1 ? "" : "s"}`,
    },
    stop_form: {
      new_eyebrow: "New stop",
      edit_eyebrow: "Edit stop",
      new_title: "Confirm a place you visited",
      edit_title: "Update this place",
      name_label: "Place name",
      name_placeholder: "e.g. Hilltop café in Lisbon",
      date_label: "Date",
      lat_label: "Latitude",
      lng_label: "Longitude",
      link_photos: (n) => `Link photos (${n} selected)`,
      filter_note: "Showing first 60 photos. Filter further by date to narrow down.",
      submit_new: "Save stop",
      submit_edit: "Save changes",
      err_name: "Please give this stop a name.",
      err_coords: "Latitude and longitude must be valid numbers.",
      toast_updated: "Stop updated.",
      toast_saved: (name) => `Saved "${name}".`,
    },
    stops: {
      empty: "No stops yet. Click anywhere on the map to drop your first one.",
      focus: "Focus on map",
      edit: "Edit stop",
      delete: "Delete stop",
    },
    summary: {
      eyebrow: "Journey summary",
      title: "Your trip at a glance",
      stats_days: "Days",
      stats_stops: "Stops",
      stats_photos: "Photos",
      stats_with_gps: "With GPS",
      stops_in_order: "Stops in order",
      empty_title: "No journey to summarize yet",
      empty_body: "Add photos and build a few stops to see your trip come together here.",
      empty_cta: "Upload photos",
    },
    export: {
      export: "Export journey",
      clear: "Clear all",
      confirm_title: "Clear everything?",
      confirm_body:
        "This permanently removes all photos and stops from your browser. Make sure you've exported the JSON first if you'd like to keep a copy.",
      confirm_yes: "Yes, clear it",
      toast_exported: "Journey exported as JSON.",
      toast_export_err: "Couldn't export the journey.",
      toast_cleared: "Journey cleared.",
    },
  },

  it: {
    common: {
      brand_tagline: "Itinerari dai ricordi",
      photo_count: (n) => `${n} foto`,
      stop_count: (n) => `${n} tappa${n === 1 ? "" : "e"}`,
      cancel: "Annulla",
      save: "Salva",
      delete: "Elimina",
      edit: "Modifica",
      close: "Chiudi",
      language: "Lingua",
    },
    nav: {
      upload: "Carica",
      timeline: "Timeline",
      map: "Mappa",
      summary: "Riepilogo",
      toggle_nav: "Apri/chiudi navigazione",
    },
    footer: {
      tagline:
        "Ricostruisci il tuo itinerario dai ricordi. Tutto resta nel tuo browser.",
    },
    storage: {
      toast_quota:
        "Salvataggio nel browser non riuscito (spazio pieno). Esporta il viaggio in JSON per non perderlo.",
    },
    home: {
      eyebrow: "Itinerari dai ricordi",
      title: "Trasforma le vecchie foto in un viaggio da rivivere.",
      lede:
        "Vintago legge i dati EXIF della tua libreria di foto — date, GPS e fotocamera — e ricostruisce il tuo viaggio in una timeline e una mappa interattiva. Tutto avviene localmente nel tuo browser.",
      cta_continue: "Vai alla timeline",
      cta_how: "Come funziona",
      hero_alt: "Fotocamera vintage appoggiata su una mappa topografica",
      feature_exif_title: "EXIF nel browser",
      feature_exif_body:
        "Data, GPS e modello della fotocamera vengono estratti localmente con exifr — niente viene caricato online.",
      feature_pin_title: "Tappa le posizioni mancanti",
      feature_pin_body:
        "Aggiungi tappe manuali per colmare i vuoti quando le foto non hanno coordinate GPS.",
      feature_private_title: "Privato per design",
      feature_private_body:
        "Il tuo viaggio è salvato nel localStorage e può essere esportato come singolo file JSON.",
      step_label: "Passo",
      step1_title: "Carica le foto",
      step1_body: "JPG e PNG funzionano al meglio. Aggiungine quante vuoi.",
      step2_title: "Rivedi la timeline",
      step2_body: "Le foto vengono raggruppate per giorno di scatto.",
      step3_title: "Mappa le tue tappe",
      step3_body: "Clicca sulla mappa per confermare dove ogni capitolo è avvenuto.",
    },
    upload: {
      drop_title: "Trascina qui le foto per iniziare",
      drop_body:
        "Vintago legge i metadati EXIF localmente nel tuo browser. Le foto non lasciano mai il tuo dispositivo. Formati supportati: JPG, PNG.",
      choose: "Scegli le foto",
      or_drag: "o trascinale qui",
      add_more: "Aggiungi foto",
      processing: "Lettura dei metadati EXIF…",
      toast_skipped: (n) =>
        `${n} file ignorat${n === 1 ? "o" : "i"} — sono supportati solo JPG e PNG.`,
      toast_imported: (n) =>
        `Importat${n === 1 ? "a" : "e"} ${n} foto.`,
      toast_duplicates: (n) =>
        `${n} duplicat${n === 1 ? "o" : "i"} ignorat${n === 1 ? "o" : "i"}.`,
      toast_failed: (n) =>
        `${n} file non leggibil${n === 1 ? "e" : "i"}.`,
      toast_no_new: "Nessuna nuova foto aggiunta.",
      toast_error: "Qualcosa è andato storto durante l'elaborazione delle foto.",
    },
    timeline: {
      eyebrow: "Il tuo viaggio in movimento",
      title: "Timeline",
      subtitle:
        "Foto raggruppate per giorno di scatto. Espandi un giorno per rivedere le miniature e rimuovere ciò che non ti serve.",
      with_gps: (n) => `${n} con GPS`,
      confirmed: (n) => `${n} confermat${n === 1 ? "a" : "e"}`,
      unknown_date_note:
        "Queste foto non hanno una data EXIF valida. Compaiono qui per poterle comunque associare manualmente alle tappe.",
      remove_photo: "Rimuovi foto",
      empty_title: "Nessuna foto nella timeline",
      empty_body: "Carica qualche foto e Vintago la organizzerà per giorno.",
      empty_cta: "Vai al caricamento",
      unknown_date_label: "Data sconosciuta",
      status_confirmed: "Confermata",
      status_needs_confirmation: "Da confermare",
      status_unknown_location: "Posizione sconosciuta",
    },
    map: {
      eyebrow: "Disegna l'itinerario",
      title: "Mappa",
      subtitle:
        "Le foto con GPS appaiono come spilli. Clicca un punto qualsiasi della mappa per aggiungere una tappa manuale e collegare le foto di quel luogo.",
      toggle_stops: "Tappe",
      hide_stops: "Nascondi tappe",
      legend_confirmed: "Confermata",
      legend_unconfirmed: "Da confermare",
      legend_stop: "Tappa manuale",
      tip_label: "Suggerimento",
      tip_body:
        "Clicca un punto qualsiasi della mappa per aggiungere una nuova tappa. Puoi collegare le foto di quel giorno: diventeranno verdi e confermate.",
      empty_title: "Nessun luogo da mappare",
      empty_body:
        "Carica prima delle foto oppure vai alla timeline per iniziare a creare tappe.",
      empty_cta: "Carica foto",
      popup_stop: "Tappa",
      popup_manual: "Manuale",
      popup_exif: "EXIF",
      popup_linked_photos: (n) =>
        `${n} foto collegat${n === 1 ? "a" : "e"}`,
    },
    stop_form: {
      new_eyebrow: "Nuova tappa",
      edit_eyebrow: "Modifica tappa",
      new_title: "Conferma un luogo che hai visitato",
      edit_title: "Aggiorna questo luogo",
      name_label: "Nome del luogo",
      name_placeholder: "es. Caffè in collina a Lisbona",
      date_label: "Data",
      lat_label: "Latitudine",
      lng_label: "Longitudine",
      link_photos: (n) => `Collega foto (${n} selezionate)`,
      filter_note: "Mostro le prime 60 foto. Filtra per data per restringere la selezione.",
      submit_new: "Salva tappa",
      submit_edit: "Salva modifiche",
      err_name: "Dai un nome a questa tappa.",
      err_coords: "Latitudine e longitudine devono essere numeri validi.",
      toast_updated: "Tappa aggiornata.",
      toast_saved: (name) => `"${name}" salvata.`,
    },
    stops: {
      empty: "Ancora nessuna tappa. Clicca un punto qualsiasi della mappa per aggiungerne una.",
      focus: "Centra sulla mappa",
      edit: "Modifica tappa",
      delete: "Elimina tappa",
    },
    summary: {
      eyebrow: "Riepilogo del viaggio",
      title: "Il tuo viaggio in sintesi",
      stats_days: "Giorni",
      stats_stops: "Tappe",
      stats_photos: "Foto",
      stats_with_gps: "Con GPS",
      stops_in_order: "Tappe in ordine",
      empty_title: "Nessun viaggio da riassumere",
      empty_body: "Aggiungi foto e crea qualche tappa per vedere il tuo viaggio prendere forma.",
      empty_cta: "Carica foto",
    },
    export: {
      export: "Esporta viaggio",
      clear: "Cancella tutto",
      confirm_title: "Cancellare tutto?",
      confirm_body:
        "Questa azione rimuove definitivamente tutte le foto e le tappe dal tuo browser. Esporta prima il JSON se vuoi tenere una copia.",
      confirm_yes: "Sì, cancella",
      toast_exported: "Viaggio esportato come JSON.",
      toast_export_err: "Esportazione del viaggio non riuscita.",
      toast_cleared: "Viaggio cancellato.",
    },
  },
};

export function detectLocale() {
  try {
    const stored = localStorage.getItem("vintago_locale");
    if (stored && SUPPORTED_LOCALES.includes(stored)) return stored;
    const langs = navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language || ""];
    for (const l of langs) {
      const base = String(l).toLowerCase().split("-")[0];
      if (SUPPORTED_LOCALES.includes(base)) return base;
    }
  } catch {}
  return DEFAULT_LOCALE;
}
