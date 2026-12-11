# Vintago

Vintago è una web app che ricostruisce un viaggio a partire dalle tue foto:
legge i dati EXIF (data, posizione GPS, fotocamera), raggruppa le foto per
giorno in una timeline e le mostra su una mappa, dove puoi confermare le
tappe o aggiungerne a mano. Alla fine puoi esportare il viaggio in JSON.

## Avvio in locale

Serve Node.js (con npm). Dalla cartella `frontend/`:

```bash
npm install   # installa le dipendenze (versioni bloccate da package-lock.json)
npm start     # avvia l'app in sviluppo su http://localhost:3000
npm run build # crea la build di produzione in frontend/build/
```

## Privacy

Le foto non vengono caricate da nessuna parte: la lettura EXIF avviene
interamente nel browser e il viaggio viene salvato solo nella memoria locale
del browser (`localStorage`), con anteprime ridimensionate. Cancellando i
dati del browser si cancella anche il viaggio salvato: usa l'esportazione
JSON per conservarne una copia. La mappa usa le tile di OpenStreetMap, quindi
per visualizzarla serve una connessione.

## Limiti noti

- Formati supportati: **JPEG e PNG**. Le foto HEIC/HEIF (formato tipico
  iPhone) non sono ancora supportate: convertile in JPEG prima di caricarle.
- Le foto senza GPS o senza data valida restano disponibili in timeline e
  possono essere collegate a tappe manuali.
- Il salvataggio locale ha spazio limitato: con moltissime foto il browser
  può esaurirlo; in quel caso l'app avvisa e conviene esportare in JSON.
- La cartella `backend/` è una predisposizione per sviluppi futuri e non è
  usata dall'app attuale.
