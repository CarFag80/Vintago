# Vintago

Vintago è una web app che ricostruisce un viaggio a partire dalle tue foto:
legge i dati EXIF (data, posizione GPS, fotocamera), raggruppa le foto per
giorno in una timeline e le mostra su una mappa, dove puoi confermare le
tappe o aggiungerne a mano. Alla fine puoi esportare il viaggio in JSON.

## Versione online

Vintago è pubblicato gratuitamente con GitHub Pages:
<https://carfag80.github.io/Vintago/>

Le foto restano nel browser di chi usa l'app e non vengono caricate sul
sito. Su telefono Android un normale browser può comunque ricevere le foto
già senza GPS per le protezioni di privacy del sistema: in quel caso carica
gli originali da computer oppure assegna il luogo cercandolo per nome.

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

## Privacy

Le foto non vengono caricate da nessuna parte: la lettura EXIF avviene
interamente nel browser e il viaggio viene salvato solo nella memoria locale
del browser (`localStorage`), con anteprime ridimensionate. Cancellando i
dati del browser si cancella anche il viaggio salvato: usa l'esportazione
JSON per conservarne una copia. La mappa usa le tile di OpenStreetMap, quindi
per visualizzarla serve una connessione. L'unica altra chiamata esterna è la
ricerca del luogo per nome (Photon / OpenStreetMap), attiva solo quando la
usi: viene inviato soltanto il nome che digiti, mai le foto né le loro
coordinate. Non c'è nessun tracciamento analytics.

## Limiti noti

- Formati supportati: **JPEG, PNG, HEIC/HEIF e WebP** (validati per firma
  del file, non solo per estensione). L'anteprima di alcuni HEIC può non
  essere generata da tutti i browser; i dati EXIF vengono comunque letti.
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
