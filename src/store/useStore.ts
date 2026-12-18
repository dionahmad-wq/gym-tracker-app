import { create } from 'zustand';
import type { AppData, DailyCheckIn, FoodLogEntry, ISODate, MealSlot, PlanDay, TrainingPlan, WorkoutSession } from '../types';
import { createDemoData, createEmptyData } from '../data/demo';
import { AppRepository } from '../storage/repository';
import { detectAdapter } from '../storage/adapters';
import { uid } from '../lib/id';
import { today } from '../lib/date';
import { lastPerformance } from '../lib/calc/strength';

type Recipe = (draft: AppData) => void;

interface UndoEntry {
  label: string;
  snapshot: AppData;
  at: number;
}

interface RestTimer {
  endsAt: number;
  total: number;
}

interface Store {
  ready: boolean;
  storageName: string;
  saveError: string | null;
  data: AppData;
  undo: UndoEntry | null;
  notice: string | null;
  rest: RestTimer | null;

  init(): Promise<void>;
  /** Verändert die Daten. Mit `undoLabel` wird ein Rückgängig-Snapshot angelegt. */
  mutate(recipe: Recipe, undoLabel?: string): void;
  performUndo(): void;
  dismissUndo(): void;
  notify(msg: string | null): void;

  replaceData(data: AppData, label?: string): void;
  resetDemo(): void;
  clearAll(): void;

  startWorkout(opts?: { planId?: string; dayId?: string }): void;
  finishWorkout(): WorkoutSession | null;
  discardWorkout(): void;

  savePlan(plan: TrainingPlan, activate?: boolean): void;

  addFoodEntries(entries: Omit<FoodLogEntry, 'id' | 'createdAt'>[]): void;
  copyDay(from: ISODate, to: ISODate, meal?: MealSlot): number;

  saveCheckIn(c: Omit<DailyCheckIn, 'id'>): void;

  startRest(sec: number): void;
  adjustRest(deltaSec: number): void;
  stopRest(): void;
}

let repo: AppRepository | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave(get: () => Store, set: (p: Partial<Store>) => void) {
  if (!repo) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await repo!.save(get().data);
      if (get().saveError) set({ saveError: null });
    } catch (e) {
      set({ saveError: e instanceof Error ? e.message : 'Speichern fehlgeschlagen.' });
    }
  }, 300);
}

/** Sofort speichern (z. B. beim Schließen des Tabs). */
export async function flushSave(): Promise<void> {
  if (saveTimer) clearTimeout(saveTimer);
  if (repo) await repo.save(useStore.getState().data);
}

export function planDayToWorkout(plan: TrainingPlan | undefined, day: PlanDay | undefined, sessions: WorkoutSession[], defaultRest: number): WorkoutSession {
  const now = new Date();
  return {
    id: uid('s_'),
    name: day?.name ?? 'Freies Training',
    date: today(),
    startedAt: now.toISOString(),
    planId: plan?.id,
    planDayId: day?.id,
    exercises: (day?.exercises ?? []).map((pe) => {
      const last = lastPerformance(sessions, pe.exerciseId);
      return {
        id: uid('we_'),
        exerciseId: pe.exerciseId,
        restSec: pe.restSec || defaultRest,
        note: undefined,
        target: { sets: pe.sets, repMin: pe.repMin, repMax: pe.repMax, rir: pe.rir },
        sets: Array.from({ length: pe.sets }, (_, i) => {
          const prev = last?.sets[i] ?? last?.sets.at(-1);
          return { id: uid('set_'), weightKg: prev?.weightKg ?? 0, reps: prev?.reps ?? pe.repMin, rir: pe.rir, done: false };
        }),
      };
    }),
  };
}

export const useStore = create<Store>((set, get) => ({
  ready: false,
  storageName: '',
  saveError: null,
  data: createEmptyData(),
  undo: null,
  notice: null,
  rest: null,

  async init() {
    const adapter = await detectAdapter();
    repo = new AppRepository(adapter);
    let data: AppData | null = null;
    try {
      data = await repo.load();
    } catch {
      data = null;
    }
    if (!data) {
      data = createDemoData();
      await repo.save(data);
    }
    set({ data, ready: true, storageName: adapter.name });
  },

  mutate(recipe, undoLabel) {
    const prev = get().data;
    const next = structuredClone(prev);
    recipe(next);
    set({ data: next, ...(undoLabel ? { undo: { label: undoLabel, snapshot: prev, at: Date.now() } } : {}) });
    scheduleSave(get, set);
  },

  performUndo() {
    const u = get().undo;
    if (!u) return;
    set({ data: u.snapshot, undo: null });
    scheduleSave(get, set);
  },
  dismissUndo() {
    set({ undo: null });
  },
  notify(msg) {
    set({ notice: msg });
  },

  replaceData(data, label) {
    const prev = get().data;
    set({ data, undo: label ? { label, snapshot: prev, at: Date.now() } : null, rest: null });
    scheduleSave(get, set);
  },
  resetDemo() {
    get().replaceData(createDemoData(), 'Demo-Daten wiederhergestellt');
  },
  clearAll() {
    get().replaceData(createEmptyData(), 'Alle Daten gelöscht');
  },

  startWorkout(opts) {
    const { data } = get();
    if (data.activeSession) return;
    const plan = data.plans.find((p) => p.id === opts?.planId);
    const day = plan?.days.find((d) => d.id === opts?.dayId);
    const session = planDayToWorkout(plan, day, data.sessions, data.settings.defaultRestSec);
    get().mutate((d) => {
      d.activeSession = session;
    });
  },

  finishWorkout() {
    const active = get().data.activeSession;
    if (!active) return null;
    const finished: WorkoutSession = {
      ...active,
      finishedAt: new Date().toISOString(),
      // leere/unerledigte Sätze verwerfen, leere Übungen entfernen
      exercises: active.exercises
        .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
        .filter((e) => e.sets.length > 0),
    };
    get().mutate((d) => {
      d.activeSession = null;
      if (finished.exercises.length) d.sessions.push(finished);
    });
    set({ rest: null });
    return finished;
  },

  discardWorkout() {
    get().mutate((d) => {
      d.activeSession = null;
    }, 'Training verworfen');
    set({ rest: null });
  },

  savePlan(plan, activate) {
    get().mutate((d) => {
      const i = d.plans.findIndex((p) => p.id === plan.id);
      if (i >= 0) d.plans[i] = plan;
      else d.plans.push(plan);
      if (activate || !d.activePlanId) d.activePlanId = plan.id;
    });
  },

  addFoodEntries(entries) {
    const now = new Date().toISOString();
    get().mutate((d) => {
      for (const e of entries) d.foodLog.push({ ...e, id: uid('fl_'), createdAt: now });
    });
  },

  copyDay(from, to, meal) {
    const src = get().data.foodLog.filter((e) => e.date === from && (!meal || e.meal === meal));
    if (!src.length) return 0;
    const now = new Date().toISOString();
    get().mutate((d) => {
      for (const e of src) d.foodLog.push({ ...e, id: uid('fl_'), date: to, createdAt: now });
    }, `${src.length} Einträge übernommen`);
    return src.length;
  },

  saveCheckIn(c) {
    get().mutate((d) => {
      const existing = d.checkIns.find((x) => x.date === c.date);
      if (existing) Object.assign(existing, { ...c, weekly: existing.weekly || c.weekly, note: c.note || existing.note });
      else d.checkIns.push({ ...c, id: uid('ci_') });
      d.checkIns.sort((a, b) => a.date.localeCompare(b.date));
      const latest = d.checkIns.at(-1);
      if (d.profile && latest && latest.date === c.date) d.profile.weightKg = c.weightKg;
    });
  },

  startRest(sec) {
    if (sec <= 0) return;
    set({ rest: { endsAt: Date.now() + sec * 1000, total: sec } });
  },
  adjustRest(delta) {
    const r = get().rest;
    if (!r) return;
    const endsAt = Math.max(Date.now(), r.endsAt + delta * 1000);
    set({ rest: { endsAt, total: Math.max(1, r.total + delta) } });
  },
  stopRest() {
    set({ rest: null });
  },
}));
