# Trainingslog – Gym-Tracker

Offline-first Web-App für Krafttraining und Ernährung: Workout-Logger mit PR-Erkennung, Stärken-/Schwächen-Analyse,
Plan-Generator inkl. Anfänger-Fokus-Modus, Kalorien-/Makro-Rechner mit Rechenweg und Ernährungstagebuch.
Mobile-first für das Gym, mit Sidebar auf dem Desktop. UI komplett auf Deutsch.

## Schnellstart

Voraussetzung: Node.js ≥ 20.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Unit-Tests (Vitest)
npm run build      # Typecheck + Produktions-Build nach dist/
npm run preview    # Build lokal ausliefern (inkl. Offline-Service-Worker)
```

Beim ersten Start werden realistische Demo-Daten geladen (8 Wochen Training, 14 Tage Ernährung).
Unter **Profil → Daten & Sync** lassen sie sich mit einem Klick zurücksetzen oder komplett leeren.

## Online nutzen (GitHub Pages)

Jeder Push auf `main` testet, baut und veröffentlicht die App automatisch
(`.github/workflows/deploy.yml`) unter **https://dionahmad-wq.github.io/gym-tracker-app/**.

Einmalig nötig: im Repo unter **Settings → Pages → Source** „GitHub Actions“ auswählen.
Auf dem Handy die Adresse öffnen und „Zum Home-Bildschirm hinzufügen“ – danach läuft die App auch offline.
Die Daten bleiben auf dem jeweiligen Gerät (Backup über Profil → Daten & Sync).

## Funktionen

| Bereich | Inhalt |
|---|---|
| **Heute** | Nächstes geplantes Training, Kalorien/Makros/Wasser, Tagesgewicht, Fortschritts-Grafiken (Gewicht, Kalorien-Adherence, Volumen, e1RM, Frequenz), Wochen-Check-in mit Kalorien-Anpassungsvorschlag |
| **Training** | Live-Workout (Satz · Vorher · kg · Wdh · RIR · Check), Pausen-Timer, PR-Erkennung, Progressionsvorschlag, Verlauf, Übungsdatenbank (50 Übungen + eigene), Stärken-/Schwächen-Analyse mit Radar, Volumen-Balken, Ratios, Benchmarks und manueller Einschätzung |
| **Pläne** | Anfänger-Fokus-Modus, Plan-Generator (Split + Schwächen/Stärken + Tage + Zeitbudget), 6 Split-Vorlagen, eigener Split-Editor, voll editierbare Pläne |
| **Ernährung** | Mahlzeiten, Lebensmittelsuche, Favoriten, eigene Lebensmittel, Rezepte, Tag/Mahlzeit duplizieren, Wasser, Tagesnotiz |
| **Profil** | Körperdaten, BMR (Mifflin-St Jeor bzw. Katch-McArdle), TDEE, Ziel-kcal, Makros mit Rechenweg, Ziel-Roadmap, Backup/Import, Cloud-Sync |

## Architektur

Siehe [ARCHITECTURE.md](./ARCHITECTURE.md). Kurz:

- **React 19 + Vite + TypeScript**, Tailwind CSS v4, Lucide Icons, Recharts
- **Zustand**-Store → `AppRepository` → `StorageAdapter` (IndexedDB, Fallback LocalStorage/Memory)
- Reine Berechnungslogik in `src/lib/calc/*`, getestet in `src/test/*`
- Cloud-Sync vorbereitet über `SyncProvider` (generischer REST-Endpunkt oder Supabase/PostgREST)

### Supabase-Sync einrichten (optional)

```sql
create table app_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);
```

Dann unter **Profil → Daten & Sync** Projekt-URL und Anon-Key eintragen. Der Key bleibt lokal und wird nicht exportiert.
Für den produktiven Einsatz sollten Row-Level-Security und eine Anmeldung ergänzt werden.

## Berechnungsgrundlagen

- **BMR:** Mifflin-St Jeor; bei angegebenem Körperfett Katch-McArdle
- **TDEE:** BMR × NEAT-Faktor (1,2–1,6) + Training ((5 − 1) MET × kg × h × Tage ÷ 7)
- **Ziel:** Muskelaufbau +10 %, Rekomposition −5 %, Abnehmen −20 % (max. 1 % KG/Woche), Kraft +5 %
- **Makros:** Protein 1,6–2,2 g/kg, Fett ≥ 0,8 g/kg bzw. 25 % der kcal, Rest Kohlenhydrate
- **e1RM:** Epley, Wiederholungen + RIR, gedeckelt bei 15
- **Stärken/Schwächen:** gewichteter Score aus Volumen vs. Richtwert, e1RM-Entwicklung (8 Wochen) und Kraftstandards, korrigiert um Antagonisten-Verhältnisse; manuelle Einschätzung hat wahlweise Vorrang oder wird kombiniert
