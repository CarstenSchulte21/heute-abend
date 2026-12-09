# Heute Abend

Eine Web-App für das iPhone, die einem Paar abends Filme und Serien vorschlägt, die zum gemeinsamen Geschmack passen und gerade in den eigenen Abos und Mediatheken laufen.

- Daten: TMDB (Titel, Verfügbarkeit über JustWatch), OMDb (IMDb, Rotten Tomatoes), Streaming Availability (Ablaufdaten, Sprachen).
- Optional: Claude (Anthropic-API) als Filmkritiker. Wählt aus den verfügbaren Kandidaten aus, begründet jede Wahl und schlägt ältere Perlen vor, die die App bei TMDB prüft. Die Anfrage geht direkt vom Gerät an api.anthropic.com.
- Die Schlüssel werden in der App eingegeben und bleiben im Browser des Geräts. Im Code stehen keine Schlüssel.
- Bewertungen und Listen liegen lokal auf dem Gerät. Optional gleichen zwei iPhones sie über einen eigenen kostenlosen Supabase-Speicher ab („Geschmack“ → „Gemeinsam nutzen“). Sicherung über „Geschmack“ → „Sicherung“.
- Ohne Schlüssel lässt sich die App im Testdaten-Modus ausprobieren.

Installieren: Seite in Safari öffnen → Teilen → „Zum Home-Bildschirm“.

This product uses the TMDB API but is not endorsed or certified by TMDB.
