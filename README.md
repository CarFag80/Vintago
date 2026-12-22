# Vintago

Vintago è una web app che ricostruisce un viaggio a partire dalle tue foto:
legge i dati EXIF (data, posizione GPS, fotocamera), raggruppa le foto in viaggi e tappe e le mostra su una mappa, dove puoi confermare le
tappe o aggiungerne a mano. Alla fine puoi esportare il viaggio in JSON.
Può proporre luoghi vicini e riconoscere visivamente il luogo, anche con GPS,
con riconoscimento locale (DINOv2 Small), sempre da confermare a mano.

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

## Riconoscimento del luogo

In Foto, una foto mostra **«Riconosci il luogo»**; le foto scattate entro ±15 minuti vengono confrontate insieme.
La zona dei candidati deriva dal contesto vicino del viaggio oppure da
una località approssimativa cercata per nome, con raggio 5, 15 o 30 km.
Solo toccando **«Scarica e prova»** Vintago scarica una volta il modello
DINOv2 Small quantizzato (circa 24,45 MB, poi in cache del browser) e
fino a quattro immagini di riferimento per candidato da Wikidata,
Wikimedia Commons e OpenStreetMap/Overpass. Il confronto gira nel
browser con ONNX Runtime Web: mostra similarità e margine sulla seconda
proposta, ma non assegna mai una tappa da solo. Selezionando una proposta e toccando **«Salva come nome della tappa»** l'utente conferma il luogo per il gruppo di foto.

In una prova sul telefono con le foto interna/esterna dell'abbazia di
Farfa, confrontando 8 luoghi entro 30 km, Farfa è risultata prima con
similarità 0,74 e margine +0,57 sulla seconda.
Non è una garanzia generale: la qualità dipende da candidati e immagini
di riferimento disponibili, e luoghi poco fotografati o senza riferimenti
aperti possono non essere riconosciuti.

Crediti: DINOv2 Small è distribuito con licenza Apache 2.0; i dati dei
luoghi vengono da Wikidata e dai contributori OpenStreetMap (ODbL), le
immagini di riferimento da Wikimedia Commons secondo le rispettive
licenze.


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
casa facoltativa resta solo nel browser e non è inclusa nell'export standard. Il
riconoscimento DINO, solo se lo avvii, scarica modello e immagini di
riferimento e invia ai servizi dei candidati la località cercata oppure
una zona approssimativa arrotondata a circa 1 km: le foto non vengono
mai inviate e vengono analizzate nel browser. Non c'è nessun
tracciamento analytics.

## Limiti noti

- Formati supportati: **JPEG, PNG, HEIC/HEIF e WebP** (validati per firma
  del file, non solo per estensione). Se il browser non sa decodificare
  un formato, Vintago mostra un segnaposto con nome e formato invece di
  un'anteprima bianca; i dati EXIF vengono comunque letti, ma DINO ha
  bisogno di un'anteprima leggibile (per esempio JPEG o PNG).
- Il primo uso di DINO richiede connessione e circa 25 MB di download
  del modello, più le immagini di riferimento; tempi e cache dipendono
  da telefono e browser. Overpass può non rispondere: in quel caso
  Vintago usa gli altri candidati disponibili o segnala l'errore e resta
  l'assegnazione manuale per nome.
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
