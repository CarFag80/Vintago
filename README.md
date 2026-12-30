# Vintago

Vintago è una web app che ricostruisce un viaggio a partire dalle tue foto:
legge i dati EXIF (data, posizione GPS, fotocamera), raggruppa le foto in viaggi e tappe e le mostra su una mappa, dove puoi confermare le
tappe o aggiungerne a mano. Alla fine puoi esportare il viaggio in JSON.
Le foto con GPS vengono collocate automaticamente. Senza GPS il luogo si
indica a mano; dopo il salvataggio Vintago può proporre di applicarlo,
solo con conferma esplicita e con esclusioni singole, alle foto senza luogo
scattate entro 3 ore. Non c'è riconoscimento visivo automatico.

Sito pubblico: https://carfag80.github.io/Vintago/

## Avvio in locale

Serve Node.js (con npm). Dalla cartella `frontend/`:

```bash
npm install   # installa le dipendenze (versioni bloccate da package-lock.json)
npm start     # avvia l'app in sviluppo su http://localhost:3000
npm run build # crea la build di produzione in frontend/build/
```

## Posizione delle foto e permessi (Android)

Se le foto arrivano senza posizione, Android può aver rimosso il GPS per
privacy. Controlla nelle autorizzazioni dell'app o del browser che stai
usando che la **Posizione** sia esatta e **Foto e video** abbia accesso
completo, poi ricarica gli originali con il pulsante
**«Originali da File/Archivio»** andando in
Archivio interno › DCIM › Camera (evita Recenti/Galleria/Foto: il selettore
foto può consegnare copie senza posizione). In un normale browser sul
telefono il GPS può comunque essere rimosso dal sistema: in quel caso
carica gli originali da computer oppure assegna il luogo cercandolo per
nome nella Timeline. Quando una foto arriva senza posizione, Vintago
mostra una diagnosi (copia senza GPS, nessun EXIF o errore di lettura,
con nome, peso e dimensioni del file ricevuto) e ricaricarla dagli
originali aggiorna diagnosi e posizione senza perdere le tappe collegate.

## Luoghi senza GPS

In Foto, **«Indica il luogo»** apre la ricerca manuale per nome (strade,
piazze, monumenti e località). **«Altro luogo»** porta direttamente al
campo di ricerca, con focus anche su mobile. Dopo aver salvato un luogo,
Vintago elenca le foto senza luogo scattate entro 3 ore: puoi deselezionare
quelle di un altro posto e niente viene applicato finché non confermi.
Foto lontane nel tempo restano da sistemare singolarmente.

## Privacy

Le foto non vengono caricate da nessuna parte: la lettura EXIF avviene
interamente nel browser e il viaggio viene salvato solo nella memoria locale
del browser (`localStorage`), con anteprime ridimensionate. Cancellando i
dati del browser si cancella anche il viaggio salvato: usa l'esportazione
JSON per conservarne una copia. La mappa usa le tile di OpenStreetMap, quindi
per visualizzarla serve una connessione. La ricerca del luogo per nome
(Photon / OpenStreetMap) invia soltanto il nome che digiti. Per dare un nome
alle posizioni GPS, coordinate arrotondate a circa 1 metro vengono inviate
a OpenStreetMap/Nominatim; le foto restano sul dispositivo. La località di
casa facoltativa resta solo nel browser e non è inclusa nell'export standard. Non c'è nessun
tracciamento analytics.

## Limiti noti

- Formati supportati: **JPEG, PNG, HEIC/HEIF e WebP** (validati per firma
  del file, non solo per estensione). Se il browser non sa decodificare
  un formato, Vintago mostra un segnaposto con nome e formato invece di
  un'anteprima bianca; i dati EXIF vengono comunque letti.
- Su telefono Android un normale browser può ricevere le foto già senza
  GPS (vedi sopra): è un limite del sistema, non dell'app.
- Come ripiego avanzato si può caricare uno ZIP con le foto originali,
  aperto localmente nel browser; su cellulare è scomodo e non è la strada
  principale.
- Le foto senza GPS o senza data valida restano disponibili in timeline e
  possono essere collegate a tappe manuali.
- Il salvataggio locale ha spazio limitato: con moltissime foto il browser
  può esaurirlo; in quel caso l'app avvisa e conviene esportare in JSON.
- La cartella `backend/` è una predisposizione per sviluppi futuri e non è
  usata dall'app attuale.

## PWA (app installabile)

Vintago è una Progressive Web App: dal sito pubblico si può installare su
desktop e mobile (pulsante «Installa app» quando il browser lo propone;
su iPhone/iPad Safari: Condividi → «Aggiungi a Home»). Manifest in
`frontend/public/manifest.json`, icone PNG generate in build da
`frontend/scripts/generate-icons.js` (nessun binario nel repo),
service worker in `frontend/public/service-worker.js` (registrato solo in
produzione; mette in cache solo l'app shell e gli asset statici, mai tile,
API o dati utente).

Verifica in Chrome DevTools: **Application → Manifest** (nessun errore,
icone 192/512 + maskable, `display: standalone`) e **Application →
Service Workers** (worker `service-worker.js` attivo con scope `/Vintago/`).
In **Application → Storage** si può svuotare la cache per ripartire puliti.
