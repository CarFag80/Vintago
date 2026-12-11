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
      step1_body: "JPG, PNG, HEIC and WebP. On your phone, pick the originals via Files so the GPS survives.",
      step2_title: "Review the timeline",
      step2_body: "Photos are grouped by the date they were taken.",
      step3_title: "Map your stops",
      step3_body: "Click the map to confirm where each chapter happened.",
    },
    upload: {
      drop_title: "Drop photos here to begin",
      drop_body:
        "Vintago reads EXIF metadata locally in your browser. Your photos never leave your device. Supported formats: JPG, PNG, HEIC, WebP.",
      choose: "Choose photos",
      originals: "Originals via Files app",
      gallery: "Choose from Gallery",
      gallery_warning: "The Gallery is handy, but your phone may deliver copies without a location.",
      add_originals: "Add originals",
      zip_advanced: "Advanced: ZIP of originals",
      zip_body: "Only if needed: load a ZIP containing the original photos. It is opened locally in your browser; non-image files are ignored.",
      toast_rejected_names: (names) => `Not supported: ${names}`,
      toast_updated: (n) => `${n} photo${n === 1 ? "" : "s"} updated.`,
      toast_zip_skipped: (n) => `${n} non-image file${n === 1 ? "" : "s"} in the ZIP ignored.`,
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
    permissions: {
      note_short:
        "If photos arrive without a location, Android may have removed the GPS for privacy: check the permissions of the app or browser you are using (precise Location, full Photos and videos access) and reload the originals from Files. In a regular phone browser the GPS may still be missing: load the originals from a computer, or assign the place by name in the Timeline.",
      note_detailed:
        "Check in Android Settings › Apps › [the app or browser you are using] › Permissions that Location is precise and Photos and videos has full access, then reload the original from Files › Internal storage › DCIM › Camera (avoid Recents/Gallery/Photos). In a regular phone browser Android may still remove the GPS: in that case load the originals from a computer, or assign the place by searching its name.",
      steps: "Originals via Files › Internal storage (not Recents/Gallery/Photos) › DCIM › Camera › IMG_….jpg",
    },
    diagnosis: {
      no_gps_title: "Your phone delivered a copy without a location",
      no_exif_title: "No EXIF data in the received file",
      error_title: "Metadata could not be read",
      read_both: "Date and camera were read — only the position is missing.",
      read_date: "The date was read, but not the camera or the position.",
      read_camera: "The camera was read, but not the date or the position.",
      read_none: "Neither date nor camera could be read.",
      received: (name, size, dims) => `Received by Vintago: ${name} · ${size}${dims ? ` · ${dims}` : ""}`,
      compare:
        "Compare with the original in your gallery: if size or pixels are smaller, this is a reduced copy without GPS.",
      no_size: "Reload this photo from the originals to see the received file details.",
      aggregate_title: "Some photos arrived without a location",
      aggregate_body: (n) =>
        `${n} photo${n === 1 ? "" : "s"} without position. If date and camera are readable but GPS is not, the photos are fine: the phone is delivering copies with the location removed.`,
    },
    assign: {
      button: "Assign a stop",
      day_button: (n) => `Assign a place to the ${n} photos of this day without a location`,
      title: "Assign a place",
      search_label: "Search the place by name",
      search_placeholder: "e.g. Coltodino, Fara in Sabina",
      search_button: "Search",
      searching: "Searching…",
      no_results: "No results. Try adding the town or region.",
      search_error: "Search failed. Check your connection and try again.",
      privacy:
        "Place search uses Photon / OpenStreetMap: only the name you type is sent, never your photos or their coordinates.",
      scope_one: "Only this photo",
      scope_day: (n) => `All ${n} photos of this day without a location`,
      existing: "Or reuse an existing stop",
      chosen: "Chosen place",
      change: "Change place",
      save: "Save stop",
      toast_saved: (name, n) => `Place "${name}" assigned to ${n} photo${n === 1 ? "" : "s"}.`,
    },
    photos_admin: {
      loaded: (n) => `${n} photo${n === 1 ? "" : "s"} loaded`,
      delete_all: "Delete loaded photos",
      delete_all_title: (n) => `Delete ${n} loaded photo${n === 1 ? "" : "s"}?`,
      delete_all_body: (stops) =>
        `Only the copies stored in this browser are deleted: the originals in your gallery are untouched.${stops > 0 ? ` Your ${stops} manual stop${stops === 1 ? "" : "s"} will stay, unlinked from the deleted photos.` : ""}`,
      delete_one: "Delete this photo",
      delete_one_title: (name) => `Delete "${name}"?`,
      delete_one_body:
        "Only the copy stored in this browser is deleted: the original in your gallery is untouched, and any linked stop stays without this photo.",
      confirm_delete: "Yes, delete",
    },
    confirm_stop: {
      list_title: (n) => `Photos with a location to confirm (${n})`,
      list_hint: "You don't need to tap the pin: confirm each stop here.",
      button: "Confirm stop",
      popup_button: "Confirm this stop",
      default_name: (date) => `Stop of ${date}`,
      toast: "Stop confirmed. The pin is now green.",
    },
    export: {
      export: "Export journey",
      clear: "Clear all",
      confirm_title: "Clear everything?",
      confirm_body:
        "This permanently removes all loaded photos and stops from this browser only: the originals in your gallery are untouched. Export the JSON first if you'd like to keep a copy.",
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
      step1_body: "JPG, PNG, HEIC e WebP. Sul telefono scegli gli originali da File/Archivio, così il GPS resta.",
      step2_title: "Rivedi la timeline",
      step2_body: "Le foto vengono raggruppate per giorno di scatto.",
      step3_title: "Mappa le tue tappe",
      step3_body: "Clicca sulla mappa per confermare dove ogni capitolo è avvenuto.",
    },
    upload: {
      drop_title: "Trascina qui le foto per iniziare",
      drop_body:
        "Vintago legge i metadati EXIF localmente nel tuo browser. Le foto non lasciano mai il tuo dispositivo. Formati supportati: JPG, PNG, HEIC, WebP.",
      choose: "Scegli le foto",
      originals: "Originali da File/Archivio",
      gallery: "Scegli da Galleria",
      gallery_warning: "La Galleria è comoda, ma il telefono può consegnare copie senza posizione.",
      add_originals: "Aggiungi originali",
      zip_advanced: "Avanzate: ZIP degli originali",
      zip_body: "Solo se serve: carica uno ZIP con le foto originali. Viene aperto localmente nel browser; i file non immagine vengono ignorati.",
      toast_rejected_names: (names) => `Non supportati: ${names}`,
      toast_updated: (n) => `${n} foto aggiornat${n === 1 ? "a" : "e"}.`,
      toast_zip_skipped: (n) => `${n} file non immagine nello ZIP ignorati.`,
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
    permissions: {
      note_short:
        "Se le foto arrivano senza posizione, Android può aver rimosso il GPS per privacy: controlla le autorizzazioni dell'app o del browser che stai usando (Posizione esatta, Foto e video con accesso completo) e ricarica gli originali da File/Archivio. In un normale browser sul telefono il GPS può mancare comunque: carica gli originali da computer oppure, nella Timeline, assegna il luogo cercandolo per nome.",
      note_detailed:
        "Controlla in Impostazioni Android › App › [l'app o il browser che stai usando] › Autorizzazioni che la Posizione sia esatta e Foto e video abbia accesso completo, poi ricarica l'originale da File/Archivio › Archivio interno › DCIM › Camera (evita Recenti/Galleria/Foto). In un normale browser sul telefono Android può comunque rimuovere il GPS: in quel caso carica gli originali da computer oppure assegna il luogo cercandolo per nome.",
      steps: "Originali da File/Archivio › Archivio interno (non Recenti/Galleria/Foto) › DCIM › Camera › IMG_….jpg",
    },
    diagnosis: {
      no_gps_title: "Il telefono ha consegnato una copia senza posizione",
      no_exif_title: "Nessun dato EXIF nel file ricevuto",
      error_title: "Errore di lettura dei metadati",
      read_both: "Data e fotocamera lette — manca solo la posizione.",
      read_date: "Data letta, ma non fotocamera né posizione.",
      read_camera: "Fotocamera letta, ma non data né posizione.",
      read_none: "Né data né fotocamera leggibili.",
      received: (name, size, dims) => `Ricevuto da Vintago: ${name} · ${size}${dims ? ` · ${dims}` : ""}`,
      compare:
        "Confronta con l'originale in galleria: se peso o pixel sono minori, è una copia ridotta senza GPS.",
      no_size: "Ricarica questa foto dagli originali per vedere i dettagli del file ricevuto.",
      aggregate_title: "Alcune foto sono arrivate senza posizione",
      aggregate_body: (n) =>
        `${n} foto senza posizione. Se data e fotocamera si leggono ma il GPS no, le foto sono a posto: è il telefono a consegnare copie con la posizione rimossa.`,
    },
    assign: {
      button: "Assegna una tappa",
      day_button: (n) => `Assegna un luogo alle ${n} foto del giorno senza posizione`,
      title: "Assegna un luogo",
      search_label: "Cerca il luogo per nome",
      search_placeholder: "es. Coltodino, Fara in Sabina",
      search_button: "Cerca",
      searching: "Ricerca in corso…",
      no_results: "Nessun risultato. Prova ad aggiungere paese o regione.",
      search_error: "Ricerca non riuscita. Controlla la connessione e riprova.",
      privacy:
        "La ricerca luogo usa Photon / OpenStreetMap: viene inviato solo il nome che digiti, mai le tue foto o le loro coordinate.",
      scope_one: "Solo questa foto",
      scope_day: (n) => `Tutte le ${n} foto del giorno senza posizione`,
      existing: "Oppure riusa una tappa esistente",
      chosen: "Luogo scelto",
      change: "Cambia luogo",
      save: "Salva tappa",
      toast_saved: (name, n) => `Luogo "${name}" assegnato a ${n} foto.`,
    },
    photos_admin: {
      loaded: (n) => `${n} foto caricat${n === 1 ? "a" : "e"}`,
      delete_all: "Elimina le foto caricate",
      delete_all_title: (n) => `Eliminare ${n} foto caricat${n === 1 ? "a" : "e"}?`,
      delete_all_body: (stops) =>
        `Si eliminano solo le copie nella memoria di questo browser: gli originali in galleria non vengono toccati.${stops > 0 ? ` Le tue ${stops} tappe manuali resteranno, scollegate dalle foto eliminate.` : ""}`,
      delete_one: "Elimina questa foto",
      delete_one_title: (name) => `Eliminare "${name}"?`,
      delete_one_body:
        "Si elimina solo la copia nella memoria di questo browser: l'originale in galleria non viene toccato e l'eventuale tappa collegata resta senza questa foto.",
      confirm_delete: "Sì, elimina",
    },
    confirm_stop: {
      list_title: (n) => `Foto con posizione da confermare (${n})`,
      list_hint: "Non serve toccare il pin: conferma ogni tappa da qui.",
      button: "Conferma tappa",
      popup_button: "Conferma questa tappa",
      default_name: (date) => `Tappa del ${date}`,
      toast: "Tappa confermata. Ora il pin è verde.",
    },
    export: {
      export: "Esporta viaggio",
      clear: "Cancella tutto",
      confirm_title: "Cancellare tutto?",
      confirm_body:
        "Questa azione rimuove definitivamente tutte le foto caricate e le tappe solo da questo browser: gli originali in galleria non vengono toccati. Esporta prima il JSON se vuoi tenere una copia.",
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
