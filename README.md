# Dropdown

**[Website öffnen](https://dropdown.benjaminberger.at)** · **[Dropdown für Windows herunterladen](https://github.com/gravijet/Dropdown/releases/latest)** (Installer `Dropdown-Setup-x.y.z.exe`, Windows 10 und 11)

Lässt den Bildschirm kaputt aussehen: Pixel-Linie, die manchmal grün blitzt, Farbstreifen, tote Pixel, Displaybruch, Druckstelle, Lichthöfe, eingebranntes Bild, Flackern, unscharfes, pixeliges oder farbstichiges Bild, Staub auf dem Glas, „Windows aktivieren“, Bluescreen, Update-Bildschirm und eingefrorenes Bild.

1. Fehler rechts einschalten und einstellen, die Vorschau zeigt sie auf deinem echten Bildschirm.
2. **Jetzt anwenden** (oder mit 10 s, 1 min, 5 min Verzögerung). Dropdown verschwindet.
3. **Strg + Alt + Umschalt + E** beendet das Fehlerbild, Dropdown kommt zurück.

Fehler auf dem Panel und im Bildsignal lassen Maus und Tastatur durch, man arbeitet normal weiter.

Bluescreen, Updates und Eingefroren laufen im Vollbild über den ganzen Monitor, auch über die Taskleiste, und sperren alles, bis die Tastenkombination kommt:
- Tastatur gesperrt (Windows-Taste, Alt+Tab, Strg+Umschalt+Esc, Alt+F4 …), Taskleiste ausgeblendet, Benachrichtigungen aus
- Win+L, Task-Manager und Kennwort ändern sind abgeschaltet
- Strg+Alt+Entf kann kein Programm verhindern. Dort bleiben nur Abmelden und Herunterfahren als Notausgang.

**Bluescreen**: Vorher friert das Bild kurz ein, dann Absturz, Neustart, erneuter Absturz und am Ende die „Automatische Reparatur“ mit klickbaren Knöpfen. Wahlweise im klassischen Blau oder im neuen schwarzen Design.

**Updates**: Fortschritt in unregelmäßigen Schritten, zwischendurch echte Neustarts mit Windows-Logo. Wahlweise hängt es bei 99 % oder scheitert am Ende mit „Änderungen werden rückgängig gemacht“.

**Updates der App**: Dropdown sucht beim Start und alle drei Stunden nach einer neuen Version (der Update-Server spiegelt alle fünf Minuten das neueste GitHub-Release, siehe `server/`) und lädt sie im Hintergrund. Oben rechts erscheint dann „Auf x.y.z aktualisieren“; ein Klick installiert sie und startet neu. Ohne Klick wird sie beim nächsten Beenden installiert.

**Mit Windows starten** (oben): Aus, App öffnen oder direkt das zuletzt angewendete Fehlerbild zeigen.

Dropdown braucht Administratorrechte (Windows fragt beim Start), sonst greift die Sperre nicht vollständig.

## Entwickeln

```
npm install
npm start        # App starten (baut vorher das Sperr-Hilfsprogramm)
npm test         # Selbsttest der Effekte
npm run dist     # Installer in dist/
npm run release  # Version in package.json erhöhen, dann: Installer bauen und als GitHub-Release veröffentlichen (GH_TOKEN nötig)
```

Testen ohne Installation (eigenes Profil, stört ein installiertes Dropdown nicht):

```
$env:DROPDOWN_DEMO='[{"id":"bsod","kind":"screen","opts":{}}]'; npm start
```

Website lokal ansehen (Quelle in `site/`):

```
Copy-Item src\effects.js site\
python -m http.server 8765 --directory site
```
