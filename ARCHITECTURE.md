# Architektur & Dateiplan

## Ziele
- Offline-first im Gym: alle Daten liegen lokal (IndexedDB, Fallback LocalStorage).
- Reine, getestete Berechnungslogik getrennt von UI und Persistenz.
- Austauschbare Persistenz- und Sync-Schicht (Repository + Adapter + SyncProvider).

## Schichten

```
UI (views/, components/)
   │  liest/schreibt nur über den Store
Store (store/useStore.ts – Zustand)
   │  Aktionen verändern AppData, speichern debounced
Repository (storage/repository.ts)
   │  Laden, Speichern, Migration, Validierung, Export/Import
StorageAdapter (storage/adapters.ts)        SyncProvider (storage/sync.ts)
   IndexedDB │ LocalStorage │ Memory          REST │ Supabase (PostgREST)
```

Berechnungen (`lib/calc/*`) sind reine Funktionen ohne Seiteneffekte und werden mit Vitest getestet.

## Dateiplan

```
src/
  types/index.ts            Alle Domain-Typen (UserProfile, Exercise, WorkoutSession, …)
  lib/
    calc/nutrition.ts       BMR (Mifflin-St Jeor / Katch-McArdle), TDEE, Ziel-kcal, Makros, Roadmap, Check-in-Logik
    calc/strength.ts        e1RM, PR-Erkennung, Volumen, Satz-Historie
    calc/analysis.ts        Stärken-/Schwächen-Engine (Volumen, Progression, Ratios, Benchmarks, manuelle Overrides)
    calc/planner.ts         Split-Vorlagen, Tagesverteilung, Plan-Generator, Anfänger-Fokus-Modus
    date.ts, format.ts, id.ts, muscles.ts
  data/
    exercises.ts            Übungsdatenbank (Seed)
    foods.ts                Deutsche Lebensmittel (Seed, Nährwerte je 100 g)
    demo.ts                 Deterministische Demo-Daten (8 Wochen Training, 14 Tage Ernährung)
  storage/
    adapters.ts             StorageAdapter-Interface + IndexedDB/LocalStorage/Memory
    repository.ts           AppRepository (load/save/export/import/migrate)
    sync.ts                 SyncProvider-Interface + REST- und Supabase-Implementierung
  store/useStore.ts         Zentraler Zustand + Aktionen + Undo
  components/               UI-Bausteine (Sheet, Button, Field, ProgressBar, Charts, Nav)
  views/
    today/                  Heute: Übersicht, Fortschritts-Dashboard, Wochen-Check-in
    training/               Verlauf, Live-Workout, Übungsdatenbank, Analyse
    plans/                  Aktiver Plan, Plan-Editor, Generator, Anfänger-Modus, Split-Editor
    nutrition/              Tagesansicht, Lebensmittel, Rezepte, Wasser, Notizen
    profile/                Profil, Rechner + Rechenweg, Roadmap, Daten & Sync
  test/                     Unit-Tests der Berechnungslogik
```

## Datenhaltung
Ein versioniertes `AppData`-Dokument (Schema-Version, Migrationen in `repository.ts`).
Gespeichert wird debounced (300 ms) nach jeder Aktion. Export/Import als JSON mit Validierung.

## Routing
Kleiner Hash-Router (`#/training/analyse`), damit Reload und Zurück-Taste funktionieren – ohne Server-Konfiguration.
