import { useMemo } from 'react';
import type { AppData, Exercise, FoodLogEntry, ISODate, Nutrients } from '../types';
import { useStore } from './useStore';
import { calculateTargets, sumNutrients } from '../lib/calc/nutrition';
import { analyzeStrengths } from '../lib/calc/analysis';
import { today } from '../lib/date';

export function useData<T>(sel: (d: AppData) => T): T {
  return useStore((s) => sel(s.data));
}

export function useExerciseMap(): Map<string, Exercise> {
  const exercises = useData((d) => d.exercises);
  return useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
}

export function useTargets() {
  const profile = useData((d) => d.profile);
  return useMemo(() => (profile ? calculateTargets(profile) : null), [profile]);
}

export function useReport() {
  const sessions = useData((d) => d.sessions);
  const exercises = useData((d) => d.exercises);
  const profile = useData((d) => d.profile);
  const manual = useData((d) => d.manualAssessments);
  const manualPriority = useData((d) => d.settings.manualPriority);
  return useMemo(
    () => analyzeStrengths({ sessions, exercises, profile, manual, manualPriority, ref: today() }),
    [sessions, exercises, profile, manual, manualPriority],
  );
}

export function dayEntries(log: FoodLogEntry[], date: ISODate) {
  return log.filter((e) => e.date === date);
}

export function dayTotals(log: FoodLogEntry[], date: ISODate): Nutrients {
  return sumNutrients(dayEntries(log, date).map((e) => e.nutrients));
}

export function exerciseName(map: Map<string, Exercise>, id: string) {
  return map.get(id)?.name ?? 'Gelöschte Übung';
}
