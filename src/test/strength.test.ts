import { describe, expect, it } from 'vitest';
import { detectPR, e1rm, exerciseBests, lastPerformance, sessionVolume, setsPerMuscle, suggestProgression } from '../lib/calc/strength';
import { SEED_EXERCISES } from '../data/exercises';
import type { WorkoutSession } from '../types';

const set = (weightKg: number, reps: number, extra: Partial<{ rir: number; done: boolean; warmup: boolean }> = {}) => ({
  id: Math.random().toString(), weightKg, reps, done: true, ...extra,
});

const session = (id: string, date: string, sets: ReturnType<typeof set>[], exerciseId = 'bankdruecken'): WorkoutSession => ({
  id, name: 'Test', date, startedAt: `${date}T18:00:00Z`, finishedAt: `${date}T19:00:00Z`,
  exercises: [{ id: 'we' + id, exerciseId, restSec: 120, sets }],
});

describe('e1RM', () => {
  it('Epley', () => {
    expect(e1rm(100, 5)).toBe(116.7);
    expect(e1rm(100, 1)).toBe(100);
  });
  it('RIR erhöht die Schätzung', () => {
    expect(e1rm(100, 5, 2)).toBeGreaterThan(e1rm(100, 5));
  });
  it('ungültige Eingaben → 0', () => {
    expect(e1rm(0, 5)).toBe(0);
    expect(e1rm(100, 0)).toBe(0);
    expect(e1rm(Number.NaN, 5)).toBe(0);
  });
  it('deckelt hohe Wiederholungen', () => {
    expect(e1rm(50, 40)).toBe(e1rm(50, 15));
  });
});

describe('PR-Erkennung', () => {
  const history = [session('a', '2026-01-01', [set(80, 8), set(80, 7)]), session('b', '2026-01-04', [set(82.5, 6)])];
  const best = exerciseBests(history, 'bankdruecken');

  it('Bestwerte', () => {
    expect(best.weightKg).toBe(82.5);
    expect(best.repsAtWeight['80']).toBe(8);
  });
  it('erkennt Gewichts- und e1RM-PR', () => {
    expect(detectPR(set(87.5, 5), best)).toEqual(expect.arrayContaining(['gewicht', 'e1rm']));
  });
  it('erkennt Wiederholungs-PR', () => {
    expect(detectPR(set(80, 9), best)).toContain('wdh');
  });
  it('kein PR bei schwächerem Satz, Warm-up oder unerledigt', () => {
    expect(detectPR(set(70, 5), best)).toEqual([]);
    expect(detectPR(set(100, 5, { warmup: true }), best)).toEqual([]);
    expect(detectPR(set(100, 5, { done: false }), best)).toEqual([]);
  });
  it('leere Historie → kein PR (Baseline)', () => {
    expect(detectPR(set(100, 5), exerciseBests([], 'bankdruecken'))).toEqual([]);
  });
  it('letzte Leistung', () => {
    expect(lastPerformance(history, 'bankdruecken')!.sets[0].weightKg).toBe(82.5);
    expect(lastPerformance([], 'bankdruecken')).toBeNull();
  });
});

describe('Volumen', () => {
  it('ignoriert Warm-up und unerledigte Sätze', () => {
    const s = session('x', '2026-01-01', [set(60, 10, { warmup: true }), set(80, 8), set(80, 8, { done: false })]);
    expect(sessionVolume(s)).toBe(640);
  });
  it('Sätze pro Muskel: primär 1, sekundär 0,5', () => {
    const map = new Map(SEED_EXERCISES.map((e) => [e.id, e]));
    const r = setsPerMuscle([session('x', '2026-01-01', [set(80, 8), set(80, 8)])], map);
    expect(r.brust).toBe(2);
    expect(r.trizeps).toBe(1);
  });
  it('Progressionsvorschlag', () => {
    expect(suggestProgression([set(80, 10), set(80, 10)], 10)).toEqual({ weightKg: 82.5, reps: 6 });
    expect(suggestProgression([set(80, 8)], 10)).toEqual({ weightKg: 80, reps: 9 });
    expect(suggestProgression([], 10)).toBeNull();
  });
});
