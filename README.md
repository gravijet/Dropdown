# Dropdown

Lässt den Bildschirm kaputt aussehen: Pixel-Linie, die manchmal grün blitzt, Farbstreifen, tote Pixel, Displaybruch, Druckstelle, Lichthöfe, eingebranntes Bild, Flackern, unscharfes, pixeliges oder farbstichiges Bild, Staub auf dem Glas, „Windows aktivieren“, Bluescreen, Update-Bildschirm und eingefrorenes Bild.

1. Fehler rechts einschalten und einstellen, die Vorschau zeigt sie auf deinem echten Bildschirm.
2. **Jetzt anwenden** (oder mit 10 s, 1 min, 5 min Verzögerung). Dropdown verschwindet.
3. **Strg + Alt + Umschalt + E** beendet das Fehlerbild, Dropdown kommt zurück.

Fehler auf dem Panel und im Bildsignal lassen Maus und Tastatur durch, man arbeitet normal weiter.

Bluescreen, Updates und Eingefroren laufen im Vollbild und sperren alles, bis die Tastenkombination kommt:
- Tastatur gesperrt (Windows-Taste, Alt+Tab, Strg+Umschalt+Esc, Alt+F4 …), Taskleiste ausgeblendet, Benachrichtigungen aus
- Win+L, Task-Manager und Kennwort ändern sind abgeschaltet
- Strg+Alt+Entf kann kein Programm verhindern. Dort bleiben nur Abmelden und Herunterfahren als Notausgang.

**Mit Windows starten** (oben): Aus, App öffnen oder direkt das zuletzt angewendete Fehlerbild zeigen.

Dropdown braucht Administratorrechte (Windows fragt beim Start), sonst greift die Sperre nicht vollständig.

## Entwickeln

```
npm install
npm start        # App starten (baut vorher das Sperr-Hilfsprogramm)
npm test         # Selbsttest der Effekte
npm run dist     # Installer in dist/
```
