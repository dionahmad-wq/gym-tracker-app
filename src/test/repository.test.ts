import { describe, expect, it } from 'vitest';
import { AppRepository, migrate } from '../storage/repository';
import { MemoryAdapter } from '../storage/adapters';
import { createDemoData, createEmptyData } from '../data/demo';

describe('Repository', () => {
  it('speichert und lädt über den Adapter', async () => {
    const repo = new AppRepository(new MemoryAdapter());
    expect(await repo.load()).toBeNull();
    const data = createDemoData('2026-03-01');
    await repo.save(data);
    const loaded = await repo.load();
    expect(loaded!.sessions.length).toBe(data.sessions.length);
  });

  it('Export entfernt Zugangsdaten, Import stellt Daten wieder her', () => {
    const data = createEmptyData();
    data.settings.sync.apiKey = 'geheim';
    const file = AppRepository.toExport(data);
    expect(file.data.settings.sync.apiKey).toBe('');
    const back = AppRepository.parseImport(JSON.stringify(file));
    expect(back.exercises.length).toBe(data.exercises.length);
  });

  it('lehnt ungültige Dateien ab', () => {
    expect(() => AppRepository.parseImport('kein json')).toThrow(/JSON/);
    expect(() => AppRepository.parseImport('{"sessions": 5}')).toThrow();
  });

  it('Migration füllt fehlende Felder auf', () => {
    const m = migrate({ exercises: [], sessions: [] });
    expect(m.settings.defaultRestSec).toBe(120);
    expect(m.foodLog).toEqual([]);
  });

  it('Demo-Daten sind realistisch', () => {
    const d = createDemoData('2026-03-01');
    expect(d.sessions.length).toBeGreaterThan(20);
    const bench = d.sessions.flatMap((s) => s.exercises).filter((e) => e.exerciseId === 'bankdruecken').flatMap((e) => e.sets.map((s) => s.weightKg));
    expect(Math.max(...bench)).toBeLessThanOrEqual(90);
    expect(Math.min(...bench)).toBeGreaterThanOrEqual(75);
    expect(d.plans).toHaveLength(1);
    expect(d.activePlanId).toBe(d.plans[0].id);
  });
});
