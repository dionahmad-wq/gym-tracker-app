import type {
  AppData,
  DailyCheckIn,
  DayLog,
  FoodLogEntry,
  MealSlot,
  SplitTemplate,
  UserProfile,
  WorkoutSession,
} from '../types';
import { addDays, today, weekdayOf } from '../lib/date';
import { round } from '../lib/format';
import { nutrientsFor } from '../lib/calc/nutrition';
import { BUILTIN_SPLITS, generatePlan } from '../lib/calc/planner';
import { SEED_EXERCISES } from './exercises';
import { SEED_FOODS, SEED_RECIPES } from './foods';

export const SCHEMA_VERSION = 1;

export function createEmptyData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    profile: null,
    exercises: structuredClone(SEED_EXERCISES),
    sessions: [],
    activeSession: null,
    splits: [],
    plans: [],
    activePlanId: null,
    manualAssessments: [],
    foods: structuredClone(SEED_FOODS),
    recipes: structuredClone(SEED_RECIPES),
    foodLog: [],
    dayLogs: {},
    checkIns: [],
    settings: {
      defaultRestSec: 120,
      manualPriority: false,
      isDemo: false,
      sync: { provider: 'none', url: '', apiKey: '', table: 'app_state' },
    },
  };
}

/** Deterministischer Zufallsgenerator (mulberry32) */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Lift = [exerciseId: string, sets: number, startKg: number, endKg: number, repLow: number, repHigh: number, step: number];

const ROUTINE: Record<number, { name: string; lifts: Lift[] }> = {
  0: {
    name: 'Oberkörper A',
    lifts: [
      ['bankdruecken', 4, 77.5, 85, 6, 8, 2.5],
      ['kabelrudern', 3, 65, 75, 8, 10, 2.5],
      ['schulterdruecken_kh', 3, 22, 26, 8, 10, 2],
      ['latzug', 3, 60, 72.5, 8, 10, 2.5],
      ['seitheben', 3, 10, 12, 12, 15, 1],
      ['trizepsdruecken', 3, 25, 30, 10, 12, 2.5],
      ['lh_curls', 2, 30, 35, 8, 10, 2.5],
    ],
  },
  2: {
    name: 'Unterkörper A',
    lifts: [
      ['kniebeuge', 4, 100, 112.5, 5, 6, 2.5],
      ['beinpresse', 3, 160, 190, 8, 10, 10],
      ['beinstrecker', 3, 50, 60, 10, 12, 5],
      ['beinbeuger_sitzend', 2, 45, 47.5, 10, 12, 2.5],
      ['wadenheben_stehend', 3, 80, 90, 10, 12, 5],
      ['kabel_crunch', 3, 40, 50, 10, 12, 5],
    ],
  },
  4: {
    name: 'Oberkörper B',
    lifts: [
      ['kh_bankdruecken', 3, 30, 34, 8, 10, 2],
      ['latzug_eng', 3, 65, 77.5, 8, 10, 2.5],
      ['lh_rudern', 3, 70, 80, 8, 10, 2.5],
      ['seitheben_kabel', 3, 7.5, 10, 12, 15, 1.25],
      ['ueberkopf_trizeps', 3, 20, 25, 10, 12, 2.5],
      ['hammer_curls', 3, 14, 18, 8, 10, 2],
    ],
  },
  5: {
    name: 'Unterkörper B',
    lifts: [
      ['kreuzheben', 3, 140, 150, 4, 5, 5],
      ['hackenschmidt', 3, 80, 100, 8, 10, 5],
      ['beinstrecker', 2, 50, 60, 12, 15, 5],
      ['wadenheben_sitzend', 3, 40, 50, 12, 15, 5],
    ],
  },
};

const NOTES = [
  'Gut geschlafen, Gewichte liefen leicht.',
  'Etwas müde, Pausen länger gehalten.',
  'Technik bei der letzten Wiederholung sauber gehalten.',
  '',
  '',
  '',
];

function buildSessions(ref: string, r: () => number): WorkoutSession[] {
  const sessions: WorkoutSession[] = [];
  const start = addDays(ref, -56);
  const totalDays = 56;
  let n = 0;
  for (let i = 0; i < totalDays; i++) {
    const date = addDays(start, i);
    const wd = weekdayOf(date);
    const routine = ROUTINE[wd];
    if (!routine) continue;
    if (r() < 0.07) continue; // gelegentlich ausgefallen
    const progress = i / totalDays;
    const hour = 17 + Math.floor(r() * 3);
    const startedAt = new Date(`${date}T${String(hour).padStart(2, '0')}:${r() < 0.5 ? '00' : '30'}:00`);
    const duration = 58 + Math.floor(r() * 20);
    const finishedAt = new Date(startedAt.getTime() + duration * 60000);
    n++;
    sessions.push({
      id: `demo_s${n}`,
      name: routine.name,
      date,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      note: NOTES[Math.floor(r() * NOTES.length)] || undefined,
      exercises: routine.lifts.map(([exerciseId, sets, s0, s1, lo, hi, step], j) => {
        const w = round(s0 + (s1 - s0) * progress, step);
        return {
          id: `demo_s${n}_e${j}`,
          exerciseId,
          restSec: lo <= 6 ? 180 : lo <= 10 ? 120 : 90,
          sets: Array.from({ length: sets }, (_, k) => {
            const reps = Math.max(lo - 1, Math.min(hi, hi - k - (r() < 0.3 ? 1 : 0)));
            return { id: `demo_s${n}_e${j}_${k}`, weightKg: w, reps, rir: k === sets - 1 ? 1 : 2, done: true };
          }),
        };
      }),
    });
  }
  return sessions;
}

function buildWeights(ref: string, r: () => number): DailyCheckIn[] {
  const out: DailyCheckIn[] = [];
  for (let i = 56; i >= 0; i--) {
    const date = addDays(ref, -i);
    const isSunday = weekdayOf(date) === 6;
    if (!isSunday && r() < 0.25) continue;
    const trend = 82.1 + ((56 - i) / 7) * 0.22;
    const noise = (r() - 0.5) * 0.8;
    out.push({
      id: `demo_w${i}`,
      date,
      weightKg: round(trend + noise, 0.1),
      weekly: isSunday,
      note: isSunday ? ['Woche lief nach Plan.', 'Zwei Tage auswärts gegessen.', 'Mehr Schritte als sonst.', 'Gut regeneriert.'][Math.floor(r() * 4)] : undefined,
    });
  }
  return out;
}

const DAY_TEMPLATES: { meal: MealSlot; items: [string, number][] }[][] = [
  [
    { meal: 'fruehstueck', items: [['haferflocken', 80], ['milch_15', 250], ['whey', 30], ['banane', 120]] },
    { meal: 'mittag', items: [['haehnchen', 200], ['reis', 90], ['brokkoli', 200], ['olivenoel', 10]] },
    { meal: 'snacks', items: [['magerquark', 250], ['heidelbeeren', 100], ['honig', 10]] },
    { meal: 'abend', items: [['vollkornbrot', 150], ['pute', 60], ['kaese_light', 40], ['gurke', 150], ['tomaten', 150]] },
  ],
  [
    { meal: 'fruehstueck', items: [['ei', 180], ['vollkornbrot', 100], ['kaese_light', 30], ['apfel', 150]] },
    { meal: 'mittag', items: [['nudeln', 120], ['rinderhack', 150], ['tomaten', 200], ['paprika', 100]] },
    { meal: 'snacks', items: [['skyr', 200], ['reiswaffeln', 40], ['erdnussbutter', 20]] },
    { meal: 'abend', items: [['lachs', 125], ['kartoffeln', 350], ['brokkoli', 200]] },
  ],
  [
    { meal: 'fruehstueck', items: [['haferflocken', 70], ['joghurt_15', 200], ['heidelbeeren', 100], ['mandeln', 20]] },
    { meal: 'mittag', items: [['haehnchen', 180], ['suesskartoffel', 300], ['paprika', 150], ['olivenoel', 10]] },
    { meal: 'snacks', items: [['whey', 30], ['milch_15', 300], ['banane', 120]] },
    { meal: 'abend', items: [['wraps', 120], ['thunfisch', 130], ['mozzarella_light', 60], ['tomaten', 100]] },
  ],
];

function buildFoodLog(ref: string, r: () => number) {
  const log: FoodLogEntry[] = [];
  const dayLogs: Record<string, DayLog> = {};
  const foodMap = new Map(SEED_FOODS.map((f) => [f.id, f]));
  for (let i = 13; i >= 0; i--) {
    const date = addDays(ref, -i);
    const tpl = DAY_TEMPLATES[Math.floor(r() * DAY_TEMPLATES.length)];
    const meals = i === 0 ? tpl.filter((m) => m.meal === 'fruehstueck' || m.meal === 'mittag') : tpl;
    meals.forEach((m, mi) => {
      m.items.forEach(([foodId, amt], k) => {
        const food = foodMap.get(foodId)!;
        const amount = round(amt * (0.9 + r() * 0.2), 5);
        log.push({
          id: `demo_f${i}_${mi}_${k}`,
          date,
          meal: m.meal,
          foodId,
          name: food.name,
          amount,
          unit: food.unit,
          nutrients: nutrientsFor(food.per100, amount),
          createdAt: `${date}T${String(8 + mi * 4).padStart(2, '0')}:00:00`,
        });
      });
    });
    // gelegentlicher Snack zusätzlich
    if (i > 0 && r() < 0.4) {
      const food = foodMap.get('dunkle_schoko')!;
      log.push({
        id: `demo_f${i}_x`, date, meal: 'snacks', foodId: food.id, name: food.name, amount: 25, unit: 'g',
        nutrients: nutrientsFor(food.per100, 25), createdAt: `${date}T21:00:00`,
      });
    }
    dayLogs[date] = {
      date,
      waterMl: i === 0 ? 1250 : round(2000 + r() * 1500, 250),
      note: i === 1 ? 'Abends Essen beim Italiener, geschätzt.' : '',
    };
  }
  return { log, dayLogs };
}

export function createDemoData(ref: string = today()): AppData {
  const r = rng(42);
  const data = createEmptyData();
  const sessions = buildSessions(ref, r);
  const checkIns = buildWeights(ref, r);
  const latestWeight = checkIns.at(-1)?.weightKg ?? 84;
  const profile: UserProfile = {
    name: 'Alex',
    age: 28,
    sex: 'm',
    heightCm: 182,
    weightKg: latestWeight,
    bodyFatPct: 17,
    activity: 'moderat',
    goal: 'muskelaufbau',
    experience: 'fortgeschritten',
    availableDays: [0, 2, 4, 5],
    sessionMinutes: 75,
    targetWeightKg: 86,
    waterTargetMl: 3000,
    calorieAdjustmentKcal: 0,
    updatedAt: new Date().toISOString(),
  };
  const { log, dayLogs } = buildFoodLog(ref, r);

  const customSplit: SplitTemplate = {
    id: 'demo_split_custom',
    name: 'OK/UK + Schultern & Arme',
    description: 'Eigener Split: 5 Tage mit separatem Schultern-/Arm-Tag.',
    builtIn: false,
    days: [
      { id: 'cs1', name: 'Oberkörper schwer', muscles: ['brust', 'lat', 'oberer_ruecken'], exercises: [
        { id: 'cs1e1', exerciseId: 'bankdruecken', sets: 4, repMin: 5, repMax: 7, rir: 2, restSec: 180 },
      ] },
      { id: 'cs2', name: 'Unterkörper schwer', muscles: ['quadrizeps', 'hamstrings', 'gesaess'], exercises: [] },
      { id: 'cs3', name: 'Schultern & Arme', muscles: ['schultern_seite', 'schultern_hinten', 'bizeps', 'trizeps'], exercises: [] },
      { id: 'cs4', name: 'Oberkörper Volumen', muscles: ['brust_oben', 'lat', 'oberer_ruecken', 'schultern_seite'], exercises: [] },
      { id: 'cs5', name: 'Unterkörper Volumen', muscles: ['hamstrings', 'gesaess', 'quadrizeps', 'waden', 'core'], exercises: [] },
    ],
  };

  const plan = generatePlan({
    name: 'OK/UK – Fokus obere Brust & Beinbeuger',
    split: BUILTIN_SPLITS.find((s) => s.id === 'split_okuk')!,
    weekdays: profile.availableDays,
    goal: profile.goal,
    experience: profile.experience,
    sessionMinutes: profile.sessionMinutes,
    focus: ['brust_oben', 'hamstrings'],
    maintain: ['lat'],
    exercises: data.exercises,
  });

  return {
    ...data,
    profile,
    sessions,
    checkIns,
    foodLog: log,
    dayLogs,
    splits: [customSplit],
    plans: [plan],
    activePlanId: plan.id,
    manualAssessments: [
      { muscle: 'brust_oben', kind: 'schwaeche' },
      { muscle: 'lat', kind: 'staerke' },
    ],
    settings: { ...data.settings, isDemo: true },
  };
}
