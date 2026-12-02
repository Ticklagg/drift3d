# Drift 3D – Hinweise für Claude

- Sprache im Spiel und in Commits: Deutsch.
- Reines HTML/JS mit ES-Modulen, kein Build-Schritt. Three.js liegt in `vendor/three.module.min.js` (r160) und wird per Import-Map als `three` geladen. Bitte nicht auf ein CDN umstellen, sonst läuft die `.exe` nicht offline.
- Zum Testen: `python tools/serve.py` (Server ohne Browser-Cache), dann http://localhost:8123 öffnen.
- Die Physik läuft mit festem Zeitschritt (120 Hz) in `src/physics.js`. Die Tuning-Werte stehen in `DEF`.
- Neue Strecken kommen als Kontrollpunkte in `PRESETS` in `src/track.js` (geschlossene Schleife, Punkt 1 ist der Start).
- Neue Autos kommen in `CARS` in `src/cars.js`.
- localStorage-Schlüssel beginnen mit `drift3d.` (siehe `store` in `src/track.js`).
- Desktop: `electron/main.js` liefert die Dateien über das Protokoll `app://`. Builds laufen über GitHub Actions (`.github/workflows/windows.yml`).
