import { describe, expect, it } from 'vitest';
import {
  BUILTIN_SPLITS,
  assignSplitToWeekdays,
  distributeTrainingDays,
  estimateDayMinutes,
  generateBeginnerPlan,
  generatePlan,
  planWeeklySets,
  recommendSplit,
} from '../lib/calc/planner';
import { SEED_EXERCISES } from '../data/exercises';
import type { Weekday } from '../types';

describe('Tagesverteilung', () => {
  it('verteilt 3 aus Mo–So gleichmäßig', () => {
    expect(distributeTrainingDays([0, 1, 2, 3, 4, 5, 6], 3)).toEqual([0, 2, 4]);
  });
  it('wählt aus Mo, Mi, Fr, Sa sinnvoll 3 Tage', () => {
    const d = distributeTrainingDays([0, 2, 4, 5], 3);
    expect(d).toHaveLength(3);
    expect(d).toEqual([0, 2, 4]);
  });
  it('alle Tage wenn count ≥ verfügbar, leer bei 0', () => {
    expect(distributeTrainingDays([5, 0, 2], 5)).toEqual([0, 2, 5]);
    expect(distributeTrainingDays([], 3)).toEqual([]);
    expect(distributeTrainingDays([0, 1], 0)).toEqual([]);
  });
  it('rotiert Split-Tage über Wochentage', () => {
    const r = assignSplitToWeekdays(['OK', 'UK'], [0, 2, 4, 5] as Weekday[]);
    expect(r.map((x) => x.item)).toEqual(['OK', 'UK', 'OK', 'UK']);
  });
});

describe('Split-Empfehlung', () => {
  it('Ganzkörper bis 3 Tage, OK/UK bei 4, Einsteiger max. 4', () => {
    expect(recommendSplit(2, 'anfaenger').splitId).toBe('split_gk');
    expect(recommendSplit(3, 'anfaenger').splitId).toBe('split_gk');
    expect(recommendSplit(4, 'anfaenger').splitId).toBe('split_okuk');
    expect(recommendSplit(6, 'anfaenger')).toMatchObject({ splitId: 'split_okuk', sessions: 4 });
    expect(recommendSplit(6, 'fortgeschritten').splitId).toBe('split_ppl');
  });
});

describe('Anfänger-Plan-Generator', () => {
  const plan = generateBeginnerPlan({
    experience: 'anfaenger', goal: 'muskelaufbau', focusAreas: ['brust', 'beine_po'],
    availableDays: [0, 2, 4], sessionMinutes: 60, exercises: SEED_EXERCISES,
  });

  it('erstellt Ganzkörper-Plan auf den verfügbaren Tagen', () => {
    expect(plan.splitId).toBe('split_gk');
    expect(plan.days.map((d) => d.weekday)).toEqual([0, 2, 4]);
    expect(plan.days.every((d) => d.exercises.length >= 3)).toBe(true);
  });
  it('nur anfängerfreundliche Übungen mit Hinweis', () => {
    const ids = plan.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
    for (const id of ids) expect(SEED_EXERCISES.find((e) => e.id === id)!.beginnerFriendly).toBe(true);
    expect(plan.days[0].exercises.every((e) => e.note && e.rir >= 2)).toBe(true);
  });
  it('priorisiert Fokus-Bereiche (mehr Volumen als Nicht-Fokus)', () => {
    const sets = planWeeklySets(plan, SEED_EXERCISES);
    expect(sets.brust ?? 0).toBeGreaterThan(sets.lat ?? 0);
    expect(sets.gesaess ?? 0).toBeGreaterThan(sets.schultern_hinten ?? 0);
    expect(plan.days[0].exercises.some((e) => e.priority === 'fokus')).toBe(true);
  });
  it('hält das Zeitbudget ein', () => {
    for (const d of plan.days) expect(estimateDayMinutes(d.exercises)).toBeLessThanOrEqual(60);
  });
  it('keine doppelten Übungen pro Tag', () => {
    for (const d of plan.days) {
      const ids = d.exercises.map((e) => e.exerciseId);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  it('2 Tage → Ganzkörper A/B', () => {
    const p = generateBeginnerPlan({ experience: 'wiedereinsteiger', goal: 'fitness', focusAreas: [], availableDays: [1, 4], sessionMinutes: 45, exercises: SEED_EXERCISES });
    expect(p.days).toHaveLength(2);
    expect(p.days[0].name).not.toBe(p.days[1].name);
  });
});

describe('Plan-Generator mit Stärken/Schwächen', () => {
  const okuk = BUILTIN_SPLITS.find((s) => s.id === 'split_okuk')!;
  const plan = generatePlan({
    split: okuk, weekdays: [0, 2, 4, 5], goal: 'muskelaufbau', experience: 'fortgeschritten', sessionMinutes: 90,
    focus: ['brust_oben', 'hamstrings'], maintain: ['lat'], exercises: SEED_EXERCISES,
  });
  it('4 Tage OK/UK im Wechsel', () => {
    expect(plan.days.map((d) => d.weekday)).toEqual([0, 2, 4, 5]);
    expect(plan.days[0].name).toBe('Oberkörper A');
    expect(plan.days[1].name).toBe('Unterkörper A');
  });
  it('Schwäche erhält Fokus-Übungen, Stärke Erhalt', () => {
    const all = plan.days.flatMap((d) => d.exercises);
    const focusEx = all.filter((e) => e.priority === 'fokus');
    expect(focusEx.length).toBeGreaterThan(0);
    expect(all.some((e) => e.priority === 'erhalt')).toBe(true);
    const sets = planWeeklySets(plan, SEED_EXERCISES);
    expect(sets.brust_oben ?? 0).toBeGreaterThanOrEqual(6);
  });
  it('eigener Split mit festen Übungen bleibt erhalten', () => {
    const custom = {
      id: 'c', name: 'Eigener', description: '', builtIn: false,
      days: [{ id: 'd1', name: 'Tag 1', muscles: ['brust' as const], exercises: [{ id: 'x', exerciseId: 'dips', sets: 3, repMin: 8, repMax: 12, rir: 2, restSec: 120 }] }],
    };
    const p = generatePlan({ split: custom, weekdays: [1], goal: 'kraft', experience: 'fortgeschritten', sessionMinutes: 60, focus: [], maintain: [], exercises: SEED_EXERCISES });
    expect(p.days[0].exercises[0].exerciseId).toBe('dips');
  });
});

describe('Übungsanzahl pro Einheit', () => {
  const dayOptions: Weekday[][] = [[1, 4], [0, 2, 4], [0, 2, 4, 5], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]];
  const minuteOptions = [45, 60, 75, 90, 120];

  it('Anfänger-Modus: nie mehr als 6 Übungen, nie weniger als 3', () => {
    for (const availableDays of dayOptions)
      for (const sessionMinutes of minuteOptions)
        for (const focusAreas of [[], ['brust', 'beine_po'], ['brust', 'ruecken', 'schultern', 'arme', 'beine_po', 'core']] as const)
          for (const experience of ['anfaenger', 'wiedereinsteiger'] as const) {
            const p = generateBeginnerPlan({ experience, goal: 'muskelaufbau', focusAreas: [...focusAreas], availableDays, sessionMinutes, exercises: SEED_EXERCISES });
            for (const d of p.days) {
              expect(d.exercises.length).toBeLessThanOrEqual(sessionMinutes <= 45 ? 5 : 6);
              expect(d.exercises.length).toBeGreaterThanOrEqual(3);
              expect(estimateDayMinutes(d.exercises)).toBeLessThanOrEqual(sessionMinutes);
            }
          }
  });

  it('Generator: alle Splits nie mehr als 8 Übungen, Fokus bleibt drin', () => {
    for (const split of BUILTIN_SPLITS)
      for (const sessionMinutes of minuteOptions) {
        const p = generatePlan({
          split, weekdays: [0, 2, 4, 5], goal: 'muskelaufbau', experience: 'fortgeschritten', sessionMinutes,
          focus: ['brust_oben', 'hamstrings', 'lat', 'schultern_seite'], maintain: ['bizeps'], exercises: SEED_EXERCISES,
        });
        for (const d of p.days) {
          expect(d.exercises.length).toBeLessThanOrEqual(8);
          expect(estimateDayMinutes(d.exercises)).toBeLessThanOrEqual(sessionMinutes);
          // Übungen behalten sinnvolles Volumen statt 2er-Sätzen überall
          const avgSets = d.exercises.reduce((a, e) => a + e.sets, 0) / d.exercises.length;
          expect(avgSets).toBeGreaterThanOrEqual(2.5);
        }
        expect(p.days.some((d) => d.exercises.some((e) => e.priority === 'fokus'))).toBe(true);
      }
  });

  it('Ganzkörper 75 min mit 2 Fokus-Bereichen: höchstens 6 statt vorher 11–12', () => {
    const p = generateBeginnerPlan({ experience: 'anfaenger', goal: 'muskelaufbau', focusAreas: ['brust', 'beine_po'], availableDays: [0, 2, 4], sessionMinutes: 75, exercises: SEED_EXERCISES });
    expect(Math.max(...p.days.map((d) => d.exercises.length))).toBeLessThanOrEqual(6);
  });
});
