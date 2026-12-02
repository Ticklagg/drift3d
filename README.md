# Drift 3D

Arcade-Drift-Spiel in 3D. Es läuft im Browser (auch auf dem Handy) und als Windows-Desktop-App (`.exe`, über Electron), damit es später auch auf Steam veröffentlicht werden kann.

**Online spielen:** https://ticklagg.github.io/drift3d/

## Features
- Eigene Fahrphysik mit Heckantrieb, Handbremse, Drift-Assistent und Gegenlenk-Hilfe
- Punktewertung mit Combo und Multiplikator bis x5, Rundenzeiten, Bestzeit pro Strecke
- 3D-Garage mit Dyno-Prüfstand: Leistungs- und Drehmomentkurve live auf dem Monitor, Vergleich mit dem vorigen Lauf
- Münzsystem: Drifts, Runden und Bestzeiten bringen Münzen für neue Autos und Tuning
- 8 Tuning-Teile (Motor, Turbo, ECU, Getriebe, Reifen, Fahrwerk, Leichtbau, Sperrdifferenzial), die die Fahrphysik verändern
- 5 Autos (3 davon kaufbar), 9 Lackierungen, abnehmbarer Heckflügel
- Steuerung frei belegbar: 2 Tasten pro Aktion, Controller-Tasten und Lenkachse, Totzone, Lenk-Kurve, Vibration, Touch-Buttongröße, Neigungssteuerung am Handy
- 4 Strecken und ein Strecken-Editor für eigene Kurse
- 4 Kameras (Folgen, Weit, Tief, Haube), Minikarte, Reifenspuren, Rauch
- Synthetischer Sound für Motor, Reifen, Aufprall und Jingles (ohne Audiodateien)
- Steuerung per Tastatur, Touch und Gamepad (Xbox/PlayStation, Steam Deck)
- Alles wird lokal gespeichert (Einstellungen, Strecken, Bestwerte)

## Projektstruktur
```
index.html            UI: HUD, Menü, Editor
src/main.js           Spielschleife, Kamera, Menü, HUD
src/physics.js        Fahrphysik (Car) und Wertung (Score)
src/track.js          Strecken-Presets, Spline, Abstandssuche, Speicher
src/world.js          Himmel, Boden, Streckenaufbau in 3D
src/cars.js           Low-Poly-Autos
src/audio.js          WebAudio-Synth
src/input.js          Tastatur, Touch, Gamepad
src/editor.js         Strecken-Editor
src/tuning.js         Tuning-Teile, Preise, Dyno-Kurve
src/garage.js         3D-Garage mit Prüfstand
src/trees.js          Low-Poly-Wald mit Wind
src/retro.js          PS1-Look (Low-Res, Dithering, Vertex-Snapping)
src/drivetrain.js     7-Gang-DKG, Drehzahl
src/engine-worklet.js Motorsound-Synthese
vendor/               Three.js r160 (lokal, damit es offline läuft)
electron/             Desktop-Hülle
.github/workflows/    Pages-Deploy und Windows-Build
```

## Lokal starten
Web: `python tools/serve.py`, dann http://localhost:8123 öffnen.

Desktop (Node.js nötig):
```
npm install
npm start          # startet das Fenster
npm run dist       # baut dist/*.exe
```

## Builds
- Jeder Push auf `main` aktualisiert die Web-Version auf GitHub Pages.
- Jeder Push auf `main` baut die Windows-`.exe`. Du findest sie unter **Actions → Windows-Build → Artifacts**.
- Ein Tag wie `v0.2.0` erzeugt ein GitHub-Release mit Installer und portabler `.exe`.

## Steam
Für Steam lädst du den Inhalt von `dist/win-unpacked/` über Steamworks (SteamPipe) hoch. Für Achievements und Overlay kannst du später `steamworks.js` in `electron/main.js` einbinden.

## Schriften
Anton, Barlow Condensed und IBM Plex Mono liegen in `assets/fonts/` (SIL Open Font License, Lizenztexte daneben).

## Credits
- Automodell "VEHICLE - BMW M4 GTS (2015)" von Thcyrax, CC BY 4.0 – https://sketchfab.com/3d-models/vehicle-bmw-m4-gts-2015-fe629c7616314cff8243b667062b31d8 (Einbau siehe `assets/models/README.md`)
- Rad-Modell "Car wheel with brake disc - Low poly" von MMC Works, CC BY 4.0 – https://sketchfab.com/3d-models/car-wheel-with-brake-disc-low-poly-5b9bb83857674cd5a866f35fbf7fe8d4
- Motorsound: eigene Synthese in `src/engine-worklet.js`, angelehnt an Baldan et al. (2015), "Physically informed car engine sound synthesis for virtual and augmented environments"
