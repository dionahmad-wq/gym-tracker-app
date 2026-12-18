import { describe, expect, it } from 'vitest';
import {
  bmrKatch,
  bmrMifflin,
  buildRoadmap,
  calculateMacros,
  calculateTargets,
  checkInAdvice,
  nutrientsFor,
  validateProfile,
  weightTrendPerWeek,
} from '../lib/calc/nutrition';
import type { UserProfile } from '../types';

const base: UserProfile = {
  age: 28, sex: 'm', heightCm: 182, weightKg: 84, activity: 'moderat', goal: 'muskelaufbau',
  experience: 'fortgeschritten', availableDays: [0, 2, 4, 5], sessionMinutes: 75, waterTargetMl: 3000,
  calorieAdjustmentKcal: 0, updatedAt: '2026-01-01T00:00:00Z',
};

describe('Grundumsatz', () => {
  it('Mifflin-St Jeor Mann', () => {
    // 10*84 + 6.25*182 - 5*28 + 5 = 1842.5
    expect(bmrMifflin('m', 84, 182, 28)).toBeCloseTo(1842.5, 1);
  });
  it('Mifflin-St Jeor Frau', () => {
    // 10*62 + 6.25*168 - 5*30 - 161 = 1359
    expect(bmrMifflin('w', 62, 168, 30)).toBeCloseTo(1359, 1);
  });
  it('Katch-McArdle', () => {
    // LBM = 80*0.8 = 64 -> 370 + 21.6*64 = 1752.4
    expect(bmrKatch(80, 20)).toBeCloseTo(1752.4, 1);
  });
});

describe('Zielkalorien & Makros', () => {
  it('berechnet plausible Werte und Rechenweg', () => {
    const t = calculateTargets(base)!;
    expect(t).not.toBeNull();
    expect(t.bmr).toBe(1843);
    expect(t.tdee).toBeGreaterThan(2700);
    expect(t.tdee).toBeLessThan(3100);
    expect(t.targetKcal).toBeGreaterThan(t.tdee);
    expect(t.macros.protein).toBe(168);
    const kcalFromMacros = t.macros.protein * 4 + t.macros.carbs * 4 + t.macros.fat * 9;
    expect(Math.abs(kcalFromMacros - t.targetKcal)).toBeLessThan(15);
    expect(t.steps.length).toBeGreaterThanOrEqual(6);
    expect(t.weeklyChangeKg).toBeGreaterThan(0);
  });

  it('nutzt Katch-McArdle wenn KFA bekannt', () => {
    const t = calculateTargets({ ...base, bodyFatPct: 15 })!;
    expect(t.bmrMethod).toBe('katch');
  });

  it('begrenzt Defizit und Untergrenze', () => {
    const t = calculateTargets({ ...base, sex: 'w', weightKg: 50, heightCm: 155, age: 60, activity: 'sitzend', goal: 'abnehmen', availableDays: [] })!;
    expect(t.targetKcal).toBeGreaterThanOrEqual(1200);
    expect(t.weeklyChangeKg).toBeLessThanOrEqual(0);
  });

  it('wendet Check-in-Korrektur an', () => {
    const a = calculateTargets(base)!;
    const b = calculateTargets({ ...base, calorieAdjustmentKcal: 150 })!;
    expect(b.targetKcal - a.targetKcal).toBe(150);
  });

  it('gibt null bei fehlenden/ungültigen Körperdaten', () => {
    expect(calculateTargets({ ...base, weightKg: 0 })).toBeNull();
    expect(calculateTargets({ ...base, heightCm: Number.NaN })).toBeNull();
    expect(validateProfile(null)).toHaveLength(1);
    expect(validateProfile({ ...base, bodyFatPct: 80 })).toContain('Körperfett muss zwischen 3 und 60 % liegen.');
  });

  it('Makros werden nie negativ', () => {
    const m = calculateMacros({ weightKg: 120, goal: 'abnehmen' }, 1500);
    expect(m.carbs).toBeGreaterThanOrEqual(0);
    expect(m.fat).toBeGreaterThan(0);
  });

  it('Nährwerte für Menge', () => {
    expect(nutrientsFor({ kcal: 372, protein: 13.5, carbs: 58.7, fat: 7 }, 80)).toEqual({ kcal: 298, protein: 10.8, carbs: 47, fat: 5.6 });
    expect(nutrientsFor({ kcal: 100, protein: 1, carbs: 1, fat: 1 }, 0).kcal).toBe(0);
  });
});

describe('Roadmap & Check-in', () => {
  it('Roadmap mit Zielgewicht erzeugt Meilensteine', () => {
    const p = { ...base, goal: 'abnehmen' as const, targetWeightKg: 78 };
    const t = calculateTargets(p)!;
    const r = buildRoadmap(p, t, '2026-01-05');
    expect(r.weeksToTarget).toBeGreaterThan(0);
    expect(r.milestones).toHaveLength(4);
    expect(r.milestones.at(-1)!.weightKg).toBe(78);
  });

  it('Zielgewicht in falscher Richtung wird erkannt', () => {
    const p = { ...base, goal: 'muskelaufbau' as const, targetWeightKg: 75 };
    const r = buildRoadmap(p, calculateTargets(p)!, '2026-01-05');
    expect(r.weeksToTarget).toBeNull();
    expect(r.notes[0]).toMatch(/Richtung/);
  });

  it('Trend: zu wenig Daten', () => {
    expect(weightTrendPerWeek([], '2026-01-20')).toBeNull();
    expect(weightTrendPerWeek([{ date: '2026-01-20', weightKg: 80 }], '2026-01-20')).toBeNull();
  });

  it('Trend: lineare Steigung pro Woche', () => {
    const entries = Array.from({ length: 15 }, (_, i) => ({
      date: `2026-01-${String(6 + i).padStart(2, '0')}`,
      weightKg: 80 + i * (0.5 / 7),
    }));
    expect(weightTrendPerWeek(entries, '2026-01-20')).toBeCloseTo(0.5, 2);
  });

  it('Check-in: Stagnation im Defizit → Kalorien senken', () => {
    const entries = Array.from({ length: 15 }, (_, i) => ({ date: `2026-01-${String(6 + i).padStart(2, '0')}`, weightKg: 84 }));
    const a = checkInAdvice(entries, 'abnehmen', -0.5, '2026-01-20');
    expect(a.status).toBe('zu_langsam');
    expect(a.suggestedAdjustmentKcal).toBeLessThan(0);
  });

  it('Check-in: im Plan → keine Änderung', () => {
    const entries = Array.from({ length: 15 }, (_, i) => ({ date: `2026-01-${String(6 + i).padStart(2, '0')}`, weightKg: 84 + i * (0.25 / 7) }));
    const a = checkInAdvice(entries, 'muskelaufbau', 0.25, '2026-01-20');
    expect(a.status).toBe('im_plan');
    expect(a.suggestedAdjustmentKcal).toBe(0);
  });
});
