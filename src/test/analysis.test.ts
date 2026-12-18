import { describe, expect, it } from 'vitest';
import { analyzeStrengths, benchmarkScore, classify, progressionScore, volumeScore } from '../lib/calc/analysis';
import { SEED_EXERCISES } from '../data/exercises';
import { addDays } from '../lib/date';
import type { UserProfile, WorkoutSession } from '../types';

const profile: UserProfile = {
  age: 28, sex: 'm', heightCm: 182, weightKg: 84, activity: 'moderat', goal: 'muskelaufbau',
  experience: 'fortgeschritten', availableDays: [0, 2, 4], sessionMinutes: 75, waterTargetMl: 3000,
  calorieAdjustmentKcal: 0, updatedAt: '',
};
const REF = '2026-03-01';

function mk(i: number, daysAgo: number, items: [string, number, number, number][]): WorkoutSession {
  const date = addDays(REF, -daysAgo);
  return {
    id: 's' + i, name: 'T', date, startedAt: `${date}T18:00:00Z`, finishedAt: `${date}T19:00:00Z`,
    exercises: items.map(([exerciseId, sets, w, r], j) => ({
      id: `e${i}${j}`, exerciseId, restSec: 120,
      sets: Array.from({ length: sets }, (_, k) => ({ id: `${i}${j}${k}`, weightKg: w, reps: r, done: true })),
    })),
  };
}

// 8 Wochen, 3×/Woche: viel Brust/Quad, kaum Rücken/Beinbeuger; Bankdrücken steigt, Rudern stagniert
const sessions: WorkoutSession[] = [];
for (let w = 0; w < 8; w++) {
  for (let d = 0; d < 3; d++) {
    const daysAgo = 55 - (w * 7 + d * 2);
    sessions.push(mk(w * 3 + d, daysAgo, [
      ['bankdruecken', 4, 80 + w * 2.5, 6],
      ['kniebeuge', 4, 100 + w * 2.5, 6],
      ['beinstrecker', 3, 50, 12],
      ['kabelrudern', 1, 60, 10],
    ]));
  }
}

describe('Scoring-Bausteine', () => {
  it('Volumen-Score', () => {
    expect(volumeScore(0, [8, 18])).toBe(-1);
    expect(volumeScore(8, [8, 18])).toBe(0);
    expect(volumeScore(18, [8, 18])).toBe(0.5);
    expect(volumeScore(30, [8, 18])).toBe(0.5);
    expect(volumeScore(4, [0, 8])).toBeCloseTo(0.25);
  });
  it('Progression & Benchmark', () => {
    expect(progressionScore(10)).toBe(1);
    expect(progressionScore(-10)).toBe(-1);
    expect(progressionScore(0)).toBeLessThan(0);
    expect(progressionScore(5.75)).toBeCloseTo(0.5);
    expect(benchmarkScore(1.0, 1.0)).toBe(0);
    expect(benchmarkScore(0.5, 1.0)).toBe(-1);
    expect(benchmarkScore(1, 0)).toBe(0);
  });
  it('Klassifizierung', () => {
    expect(classify(0.5)).toBe('staerke');
    expect(classify(-0.5)).toBe('schwaeche');
    expect(classify(0.1)).toBe('neutral');
  });
});

describe('Stärken-/Schwächen-Engine', () => {
  const report = analyzeStrengths({ sessions, exercises: SEED_EXERCISES, profile, manual: [], manualPriority: true, ref: REF });
  const get = (m: string) => report.muscles.find((x) => x.muscle === m)!;

  it('hat genug Daten', () => {
    expect(report.hasEnoughData).toBe(true);
    expect(report.sessionsAnalyzed).toBeGreaterThan(3);
  });
  it('erkennt Brust als Stärke und Beinbeuger/Rücken als Schwäche', () => {
    expect(get('brust').kind).toBe('staerke');
    expect(get('hamstrings').kind).toBe('schwaeche');
    expect(get('lat').kind).toBe('schwaeche');
    expect(get('hamstrings').reasons.join(' ')).toMatch(/Volumen/);
  });
  it('Ratios: Push > Pull, Quad > Ham', () => {
    const r = Object.fromEntries(report.ratios.map((x) => [x.id, x]));
    expect(r.push_pull.status).toBe('hoch');
    expect(r.quad_ham.status).toBe('hoch');
    expect(r.squat_dl.status).toBe('keine_daten');
  });
  it('Radar-Indizes 0–100', () => {
    for (const reg of report.regions) {
      expect(reg.index).toBeGreaterThanOrEqual(0);
      expect(reg.index).toBeLessThanOrEqual(100);
    }
  });
  it('manuelle Einschätzung hat Vorrang', () => {
    const r = analyzeStrengths({ sessions, exercises: SEED_EXERCISES, profile, manual: [{ muscle: 'lat', kind: 'staerke' }], manualPriority: true, ref: REF });
    const lat = r.muscles.find((x) => x.muscle === 'lat')!;
    expect(lat.kind).toBe('staerke');
    expect(lat.source).toBe('manuell');
  });
  it('manuell + Daten kombiniert', () => {
    const r = analyzeStrengths({ sessions, exercises: SEED_EXERCISES, profile, manual: [{ muscle: 'brust_oben', kind: 'schwaeche' }], manualPriority: false, ref: REF });
    const m = r.muscles.find((x) => x.muscle === 'brust_oben')!;
    expect(m.source).toBe('kombiniert');
    expect(m.kind).toBe('schwaeche');
  });
  it('leere Historie: keine Daten, nur manuelle Angaben', () => {
    const r = analyzeStrengths({ sessions: [], exercises: SEED_EXERCISES, profile: null, manual: [{ muscle: 'brust_oben', kind: 'schwaeche' }], manualPriority: false, ref: REF });
    expect(r.hasEnoughData).toBe(false);
    expect(r.muscles.find((x) => x.muscle === 'brust_oben')!.kind).toBe('schwaeche');
    expect(r.muscles.find((x) => x.muscle === 'brust')!.kind).toBe('neutral');
    expect(r.regions.every((x) => Number.isFinite(x.index))).toBe(true);
  });
});
