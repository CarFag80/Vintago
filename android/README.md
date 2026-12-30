# Vintago Android

Progetto Android nativo privato di Vintago. Il frontend React resta la stessa
base della web app desktop/vetrina; durante la build Android viene compilato
con `PUBLIC_URL` vuoto e incorporato negli asset dell'app. In questo modo
l'interfaccia e i viaggi salvati funzionano offline. Mappe, tile e ricerca
luoghi richiedono rete.

## Perché Android nativo

Su Android una normale web app/PWA può ricevere copie delle foto senza GPS
EXIF. L'app nativa dichiara `ACCESS_MEDIA_LOCATION` e, per gli elementi
MediaStore selezionati dall'utente, chiede l'originale non redatto con
`MediaStore.setRequireOriginal`. Le foto intere non vengono copiate nella
cache dell'app: Vintago legge lo stream originale e conserva localmente solo
anteprime ridotte, metadati e viaggi, come nella web app.

## Permessi

- Internet: mappe e ricerca luoghi.
- Foto/immagini e posizione nelle foto (`ACCESS_MEDIA_LOCATION`): richiesti
  in sequenza, con spiegazione in app, prima di aprire il selettore foto.
  Servono a leggere data, ora e GPS EXIF degli originali selezionati.
  Android può non mostrare un interruttore separato "posizione nelle foto"
  nelle impostazioni: non è la posizione del dispositivo.
- Posizione precisa/approssimativa del dispositivo: opzionale, richiesta con
  spiegazione solo se l'utente usa "Usa la mia posizione attuale" per casa.
  Non serve per importare foto e non è richiesta all'avvio.
- Nessun permesso di scrittura, contatti, microfono, fotocamera o notifiche.

Backup cloud e trasferimento dati dell'app sono disattivati per privacy.
Prima di disinstallare o cambiare telefono, esportare una copia completa da
Vintago. Gli aggiornamenti installati sopra la stessa firma conservano i dati
locali.

## Build locale

Requisiti: JDK 17, Android SDK 35, Node/npm, Gradle 8.9 per generare il wrapper locale (il jar wrapper non è versionato).

```bash
cd frontend && npm ci && cd ../android
gradle wrapper --gradle-version 8.9
./gradlew testDebugUnitTest lintRelease assembleRelease bundleRelease
```

La build sincronizza automaticamente il frontend corrente. Non modificare a
mano gli asset generati in `app/build`.

## Firma release privata

La chiave release e le password non devono mai entrare in git, in chat o in
una release pubblica. Creare `android/keystore.properties` partendo da
`keystore.properties.example`; il file è ignorato da git. In alternativa usare
`VINTAGO_STORE_FILE`, `VINTAGO_STORE_PASSWORD`, `VINTAGO_KEY_ALIAS` e
`VINTAGO_KEY_PASSWORD`.

Conservare almeno due copie cifrate del keystore e delle password fuori dal
repository. Se la chiave viene persa, Android non accetterà aggiornamenti
firmati con una chiave diversa sopra l'app installata: bisognerà disinstallare
e reinstallare, perdendo i dati locali non esportati.

## Distribuzione privata e aggiornamenti

Questo progetto non pubblica nulla automaticamente: niente Play Store,
GitHub Release o sito. L'APK release può essere consegnato privatamente e
installato extra-store (sideload) dopo aver consentito l'installazione da
quella origine. L'AAB è predisposto per un eventuale futuro canale store, ma
non viene pubblicato senza approvazione esplicita.

Ogni aggiornamento deve mantenere package `it.carfag80.vintago` e stessa
firma release, aumentando `versionCode`. Installarlo sopra la versione
precedente conserva dati e permessi. Non ridurre mai `versionCode`.

La prima versione release non può aggiornare l'APK di test firmato con chiave
debug: esportare i dati dal test, disinstallare il test e installare la
release. Le successive release si aggiornano normalmente.

## Privacy

Foto e metadati restano sul dispositivo. La rete è usata per tile cartografiche
e servizi di ricerca/geocodifica luoghi; in quei casi possono essere inviate
coordinate o testo cercato al servizio mappa, come già dichiarato nella web
app. Vintago Android non include analytics, pubblicità o account.

L'interfaccia Android applica gli insets di sistema (status bar, navigation
bar e ritaglio schermo), così ora, icone e batteria restano nella barra di
sistema senza sovrapporsi all'header Vintago anche con targetSdk 35
edge-to-edge.

La scelta Galleria usa il Photo Picker nativo Android (MediaStore su versioni
precedenti), selezione multipla foto; la scelta archivio usa separatamente il
selettore documenti File/Drive. Gli Uri MediaStore vengono aperti come
originali non redatti quando il permesso posizione nelle foto è concesso.
