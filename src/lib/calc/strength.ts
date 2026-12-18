import type { Exercise, ISODate, MuscleGroup, SetEntry, WorkoutSession } from '../../types';
import { round } from '../format';

/**
 * Geschätztes 1RM nach Epley. RIR wird zu den Wiederholungen addiert (Wiederholungen bis Versagen).
 * Ab > 15 effektiven Wdh. ist die Schätzung unzuverlässig → gedeckelt.
 */
export function e1rm(weightKg: number, reps: number, rir = 0): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) return 0;
  const effReps = Math.min(15, reps + Math.max(0, rir || 0));
  if (effReps <= 1) return round(weightKg, 0.1);
  return round(weightKg * (1 + effReps / 30), 0.1);
}

export function isWorkingSet(s: SetEntry): boolean {
  return s.done && !s.warmup && s.reps > 0;
}

export function setVolume(s: SetEntry): number {
  return isWorkingSet(s) ? s.weightKg * s.reps : 0;
}

export function sessionVolume(session: WorkoutSession): number {
  return session.exercises.reduce((a, ex) => a + ex.sets.reduce((b, s) => b + setVolume(s), 0), 0);
}

export function sessionSetCount(session: WorkoutSession): number {
  return session.exercises.reduce((a, ex) => a + ex.sets.filter(isWorkingSet).length, 0);
}

export function sessionDurationMin(session: WorkoutSession): number | null {
  if (!session.finishedAt) return null;
  return Math.max(0, Math.round((Date.parse(session.finishedAt) - Date.parse(session.startedAt)) / 60000));
}

export interface ExerciseBest {
  e1rm: number;
  weightKg: number;
  /** beste Wdh. pro Gewicht */
  repsAtWeight: Record<string, number>;
  date: ISODate | null;
}

/** Bestwerte einer Übung aus der Historie (optional nur Sessions vor einem Datum / ohne eine Session). */
export function exerciseBests(sessions: WorkoutSession[], exerciseId: string, excludeSessionId?: string): ExerciseBest {
  const best: ExerciseBest = { e1rm: 0, weightKg: 0, repsAtWeight: {}, date: null };
  for (const s of sessions) {
    if (s.id === excludeSessionId) continue;
    for (const ex of s.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      for (const set of ex.sets) {
        if (!isWorkingSet(set)) continue;
        const est = e1rm(set.weightKg, set.reps, set.rir);
        if (est > best.e1rm) {
          best.e1rm = est;
          best.date = s.date;
        }
        if (set.weightKg > best.weightKg) best.weightKg = set.weightKg;
        const key = String(set.weightKg);
        best.repsAtWeight[key] = Math.max(best.repsAtWeight[key] ?? 0, set.reps);
      }
    }
  }
  return best;
}

export type PRKind = 'e1rm' | 'gewicht' | 'wdh';

/** Prüft, ob ein Satz gegenüber den bisherigen Bestwerten ein PR ist. */
export function detectPR(set: SetEntry, best: ExerciseBest): PRKind[] {
  if (!isWorkingSet(set)) return [];
  // Ohne Historie gilt nichts als PR (erste Einheit = Baseline)
  if (best.e1rm === 0) return [];
  const kinds: PRKind[] = [];
  if (e1rm(set.weightKg, set.reps, set.rir) > best.e1rm) kinds.push('e1rm');
  if (set.weightKg > best.weightKg) kinds.push('gewicht');
  const prev = best.repsAtWeight[String(set.weightKg)];
  if (prev !== undefined && set.reps > prev) kinds.push('wdh');
  return kinds;
}

/** Sätze der letzten Einheit mit dieser Übung (für "Vorher"-Spalte). */
export function lastPerformance(
  sessions: WorkoutSession[],
  exerciseId: string,
  excludeSessionId?: string,
): { date: ISODate; sets: SetEntry[] } | null {
  const sorted = [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const s of sorted) {
    if (s.id === excludeSessionId) continue;
    const ex = s.exercises.find((e) => e.exerciseId === exerciseId);
    if (ex) {
      const sets = ex.sets.filter(isWorkingSet);
      if (sets.length) return { date: s.date, sets };
    }
  }
  return null;
}

/** Bestes e1RM pro Einheit für eine Übung (Verlauf). */
export function e1rmHistory(sessions: WorkoutSession[], exerciseId: string) {
  const out: { date: ISODate; e1rm: number; topSet: string }[] = [];
  const sorted = [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const s of sorted) {
    let best = 0;
    let top = '';
    for (const ex of s.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      for (const set of ex.sets) {
        if (!isWorkingSet(set)) continue;
        const v = e1rm(set.weightKg, set.reps, set.rir);
        if (v > best) {
          best = v;
          top = `${set.weightKg} × ${set.reps}`;
        }
      }
    }
    if (best > 0) out.push({ date: s.date, e1rm: best, topSet: top });
  }
  return out;
}

/**
 * Harte Sätze pro Muskelgruppe: primär = 1, sekundär = 0,5.
 */
export function setsPerMuscle(sessions: WorkoutSession[], exercisesById: Map<string, Exercise>): Record<MuscleGroup, number> {
  const out = {} as Record<MuscleGroup, number>;
  for (const s of sessions) {
    for (const ex of s.exercises) {
      const def = exercisesById.get(ex.exerciseId);
      if (!def) continue;
      const n = ex.sets.filter(isWorkingSet).length;
      if (!n) continue;
      for (const m of def.primary) out[m] = (out[m] ?? 0) + n;
      for (const m of def.secondary) out[m] = (out[m] ?? 0) + n * 0.5;
    }
  }
  return out;
}

/** Vorschlag für den nächsten Satz (doppelte Progression). */
export function suggestProgression(
  last: SetEntry[] | undefined,
  repMax: number,
  increment = 2.5,
): { weightKg: number; reps: number } | null {
  if (!last || last.length === 0) return null;
  const top = last.reduce((a, b) => (b.weightKg > a.weightKg ? b : a));
  const allHitTop = last.every((s) => s.weightKg < top.weightKg || s.reps >= repMax);
  return allHitTop ? { weightKg: top.weightKg + increment, reps: Math.max(1, repMax - 4) } : { weightKg: top.weightKg, reps: top.reps + 1 };
}
