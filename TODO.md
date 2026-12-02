# Offene Aufgaben (Drift 3D)

Was gewünscht, aber noch nicht (oder nur teilweise) umgesetzt ist. Erledigtes wird gestrichen.

## Noch offen
- [ ] **Themen-Strecken**: Winter (etwas rutschig, heller, Schnee), Berg (anderes Gras), weitere.
- [ ] **Motorsound wie echter Reihensechser**: Entscheidung offen: CC0-Samples, gekauftes Soundpack oder eigene Aufnahme. Bis dahin synthetischer Sound.
- [ ] **Weitere Autos im gleichen Stil**: Sketchfab-Modelle aus demselben Set (Thcyrax, CC BY) – müssen von dir heruntergeladen werden.
- [ ] **Credits-Bildschirm im Spiel** für die CC-BY-Modelle (Auto: Thcyrax, Räder: MMC Works) – Pflicht vor einer Veröffentlichung.
- [ ] **Markenrecht**: BMW-Name/-Design ist für Steam ein Problem → Fantasiename und leicht verändertes Design vor Release.
- [ ] **Scheinwerfer weiter verbessern**: Reflektor, Projektorlinse und Blinker sind drin; echte M4-Form (sechseckige Tagfahrlicht-Grafik) fehlt noch.
- [ ] **Licht-Glühen prüfen**: Glanzpunkte auf den Leuchtengläsern sind abgeschwächt; wenn es noch irgendwo komisch glüht, bitte Screenshot.

- [ ] **Rennmodus ausbauen**: mehrere Runden wählbar, Bestenliste pro Strecke im Menü anzeigen, Geist-Auto der besten Runde.
- [ ] **Rauch bei Radschlupf prüfen**: Seit dem echten Radschlupf qualmt Vollgas in niedrigen Gängen sehr stark – bei Bedarf dosieren.

## Erledigt
- [x] Clip-Wertung nach Abdeckung: überfahrene Abschnitte leuchten grün, Punkte = Abdeckung × Driftwinkel (ab 90 % Bonus)
- [x] Rennmodus („Rennen“ im Menü): Countdown, eine gewertete Runde, 12 Pflicht-Clips, Hütchen an den Clip-Kanten, Strafen (Hütchen −250, Clip verpasst −500, Mauer −300, Ausritt −200, Dreher −300), Ergebnis mit Bestwert pro Strecke und Münzen

- [x] Garage ohne Dyno-Bühne, Auto steht auf dem Hallenboden; Werkstatt-Deko (Hebebühne, Motor am Ständer, Reifen- und Teileregal, Fässer, Kompressor, TUNING-Leuchtschrift)
- [x] Kamera in Garage/Menü mit der Maus drehen, Zoom per Mausrad (auch beim Fahren)
- [x] Setup-Regler gesperrt → Hinweis mit Knopf „Zu den Teilen“
- [x] Orange Frontlippe entfernt
- [x] Karosserie sinkt beim Bremsen/Einlenken nicht mehr in den Boden
- [x] Echter Radschlupf: Vollgas im Gras lässt die Räder durchdrehen statt Gas wegzunehmen
- [x] Testgeld: `http://localhost:8123/?dev` = unendlich Münzen nur für diese Sitzung
