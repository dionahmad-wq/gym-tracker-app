import type {
  Exercise,
  Experience,
  FocusArea,
  Goal,
  MuscleGroup,
  PlanDay,
  PlanExercise,
  SplitDay,
  SplitTemplate,
  TrainingPlan,
  Weekday,
} from '../../types';
import { WEEKDAYS_SHORT } from '../date';
import { uid } from '../id';
import { FOCUS_LABEL, FOCUS_MUSCLES, MUSCLE_LABEL } from '../muscles';

// ---------------- Split-Vorlagen ----------------

const UPPER: MuscleGroup[] = ['brust', 'lat', 'oberer_ruecken', 'schultern_seite', 'bizeps', 'trizeps'];
const LOWER: MuscleGroup[] = ['quadrizeps', 'hamstrings', 'gesaess', 'waden', 'core'];
const FULL: MuscleGroup[] = ['quadrizeps', 'brust', 'lat', 'hamstrings', 'schultern_seite', 'oberer_ruecken', 'core'];

const day = (id: string, name: string, muscles: MuscleGroup[]): SplitDay => ({ id, name, muscles, exercises: [] });

export const BUILTIN_SPLITS: SplitTemplate[] = [
  {
    id: 'split_gk',
    name: 'Ganzkörper',
    description: 'Jede Einheit trainiert alle großen Muskelgruppen. Ideal für 2–3 Tage pro Woche und Einsteiger.',
    builtIn: true,
    days: [
      day('gk_a', 'Ganzkörper A', FULL),
      day('gk_b', 'Ganzkörper B', ['gesaess', 'brust_oben', 'oberer_ruecken', 'quadrizeps', 'schultern_seite', 'bizeps', 'trizeps']),
      day('gk_c', 'Ganzkörper C', ['hamstrings', 'brust', 'lat', 'quadrizeps', 'schultern_hinten', 'waden', 'core']),
    ],
  },
  {
    id: 'split_okuk',
    name: 'Oberkörper / Unterkörper',
    description: 'Zwei Tagestypen im Wechsel. Gut für 4 Tage pro Woche, jede Muskelgruppe 2× wöchentlich.',
    builtIn: true,
    days: [
      day('ok_a', 'Oberkörper A', UPPER),
      day('uk_a', 'Unterkörper A', LOWER),
      day('ok_b', 'Oberkörper B', ['brust_oben', 'oberer_ruecken', 'lat', 'schultern_seite', 'schultern_hinten', 'trizeps', 'bizeps']),
      day('uk_b', 'Unterkörper B', ['hamstrings', 'gesaess', 'quadrizeps', 'waden', 'core']),
    ],
  },
  {
    id: 'split_ppl',
    name: 'Push / Pull / Legs',
    description: 'Drücken, Ziehen, Beine. 3 Tage (1× pro Woche) oder 6 Tage (2× pro Woche).',
    builtIn: true,
    days: [
      day('push', 'Push', ['brust', 'brust_oben', 'schultern_seite', 'trizeps']),
      day('pull', 'Pull', ['lat', 'oberer_ruecken', 'schultern_hinten', 'bizeps']),
      day('legs', 'Legs', ['quadrizeps', 'hamstrings', 'gesaess', 'waden', 'core']),
    ],
  },
  {
    id: 'split_arnold',
    name: 'Arnold-Split',
    description: 'Brust/Rücken, Schultern/Arme, Beine. Hohe Frequenz für Oberkörper, meist 6 Tage.',
    builtIn: true,
    days: [
      day('arn_br', 'Brust & Rücken', ['brust', 'brust_oben', 'lat', 'oberer_ruecken']),
      day('arn_sa', 'Schultern & Arme', ['schultern_seite', 'schultern_hinten', 'bizeps', 'trizeps']),
      day('arn_b', 'Beine', ['quadrizeps', 'hamstrings', 'gesaess', 'waden', 'core']),
    ],
  },
  {
    id: 'split_bro',
    name: 'Bro-Split',
    description: 'Eine Muskelgruppe pro Tag, 5 Tage. Hohe Tagesvolumina, niedrige Frequenz.',
    builtIn: true,
    days: [
      day('bro_brust', 'Brust', ['brust', 'brust_oben']),
      day('bro_ruecken', 'Rücken', ['lat', 'oberer_ruecken', 'unterer_ruecken']),
      day('bro_schultern', 'Schultern', ['schultern_seite', 'schultern_hinten', 'schultern_vorne']),
      day('bro_arme', 'Arme', ['bizeps', 'trizeps', 'unterarme']),
      day('bro_beine', 'Beine', ['quadrizeps', 'hamstrings', 'gesaess', 'waden']),
    ],
  },
  {
    id: 'split_torso_limbs',
    name: 'Torso / Limbs',
    description: 'Rumpfmuskeln (Brust, Rücken, Schultern) vs. Extremitäten (Arme, Beine). 4 Tage.',
    builtIn: true,
    days: [
      day('torso_a', 'Torso A', ['brust', 'lat', 'oberer_ruecken', 'schultern_seite', 'core']),
      day('limbs_a', 'Limbs A', ['quadrizeps', 'hamstrings', 'bizeps', 'trizeps', 'waden']),
      day('torso_b', 'Torso B', ['brust_oben', 'oberer_ruecken', 'lat', 'schultern_hinten', 'core']),
      day('limbs_b', 'Limbs B', ['gesaess', 'hamstrings', 'quadrizeps', 'trizeps', 'bizeps']),
    ],
  },
];

// ---------------- Tagesverteilung ----------------

function combinations<T>(arr: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  const [first, ...rest] = arr;
  return [...combinations(rest, k - 1).map((c) => [first, ...c]), ...combinations(rest, k)];
}

/**
 * Wählt aus den verfügbaren Wochentagen `count` Tage mit möglichst gleichmäßigen Pausen
 * (maximiert den kleinsten Abstand – auch über das Wochenende hinweg).
 */
export function distributeTrainingDays(available: Weekday[], count: number): Weekday[] {
  const days = [...new Set(available)].sort((a, b) => a - b);
  if (count <= 0 || days.length === 0) return [];
  if (count >= days.length) return days;
  let best: Weekday[] = days.slice(0, count);
  let bestScore = -Infinity;
  for (const combo of combinations(days, count)) {
    const gaps = combo.map((d, i) => (i === combo.length - 1 ? combo[0] + 7 - d : combo[i + 1] - d));
    // primär: kleinster Abstand; sekundär: Gleichmäßigkeit
    const minGap = Math.min(...gaps);
    const spread = Math.max(...gaps) - minGap;
    const score = minGap * 10 - spread;
    if (score > bestScore) {
      bestScore = score;
      best = combo;
    }
  }
  return best;
}

/** Ordnet die Split-Tage reihum den gewählten Wochentagen zu. */
export function assignSplitToWeekdays<T>(splitDays: T[], weekdays: Weekday[]): { item: T; weekday: Weekday }[] {
  if (splitDays.length === 0) return [];
  return weekdays.map((w, i) => ({ item: splitDays[i % splitDays.length], weekday: w }));
}

/** Empfohlener Split für Einsteiger in Abhängigkeit der Tage. */
export function recommendSplit(daysPerWeek: number, experience: Experience): { splitId: string; sessions: number; reason: string } {
  const beginner = experience !== 'fortgeschritten';
  if (daysPerWeek <= 3)
    return { splitId: 'split_gk', sessions: Math.max(1, daysPerWeek), reason: 'Bei bis zu 3 Tagen trainiert Ganzkörper jede Muskelgruppe mehrmals pro Woche.' };
  if (daysPerWeek === 4 || beginner)
    return {
      splitId: 'split_okuk',
      sessions: beginner ? 4 : daysPerWeek,
      reason:
        daysPerWeek > 4
          ? 'Für den Einstieg sind 4 Einheiten optimal. Übrige Tage: Spaziergang oder Mobility.'
          : 'Bei 4 Tagen trainiert Oberkörper/Unterkörper jede Muskelgruppe 2× pro Woche.',
    };
  if (daysPerWeek === 5) return { splitId: 'split_okuk', sessions: 5, reason: 'Oberkörper/Unterkörper im Wechsel über 5 Tage.' };
  return { splitId: 'split_ppl', sessions: 6, reason: 'Bei 6 Tagen: Push/Pull/Legs 2× pro Woche.' };
}

// ---------------- Vorgaben je Ziel ----------------

export interface Prescription {
  repMin: number;
  repMax: number;
  rir: number;
  restSec: number;
  sets: number;
}

export function prescription(goal: Goal, mechanic: 'compound' | 'isolation', experience: Experience): Prescription {
  const beginner = experience !== 'fortgeschritten';
  const rir = beginner ? 3 : 2;
  const c = mechanic === 'compound';
  switch (goal) {
    case 'kraft':
      return c ? { repMin: 3, repMax: 6, rir: beginner ? 3 : 2, restSec: 180, sets: 4 } : { repMin: 8, repMax: 12, rir, restSec: 90, sets: 3 };
    case 'abnehmen':
      return c ? { repMin: 6, repMax: 10, rir, restSec: 150, sets: 3 } : { repMin: 10, repMax: 15, rir, restSec: 75, sets: 2 };
    case 'fitness':
      return c ? { repMin: 8, repMax: 12, rir: 3, restSec: 120, sets: 3 } : { repMin: 12, repMax: 15, rir: 3, restSec: 60, sets: 2 };
    case 'rekomposition':
    case 'muskelaufbau':
    default:
      return c ? { repMin: 6, repMax: 10, rir, restSec: 150, sets: 3 } : { repMin: 10, repMax: 15, rir: beginner ? 2 : 1, restSec: 90, sets: 3 };
  }
}

/** Geschätzte Dauer einer Einheit in Minuten (Satz ~45 s + Pause, + 8 min Aufwärmen). */
export function estimateDayMinutes(exercises: PlanExercise[]): number {
  const sec = exercises.reduce((a, e) => a + e.sets * (45 + e.restSec), 0);
  return Math.round(sec / 60 + 8);
}

// ---------------- Übungsauswahl ----------------

const LARGE: MuscleGroup[] = ['brust', 'brust_oben', 'lat', 'oberer_ruecken', 'quadrizeps', 'hamstrings', 'gesaess'];

export function candidatesFor(muscle: MuscleGroup, db: Exercise[], beginner: boolean): Exercise[] {
  const list = db.filter((e) => e.primary.includes(muscle) && (!beginner || e.beginnerFriendly));
  const preferCompound = LARGE.includes(muscle);
  return list.sort((a, b) => {
    // Hauptmuskel an erster Stelle bevorzugen
    const pa = a.primary[0] === muscle ? 0 : 1;
    const pb = b.primary[0] === muscle ? 0 : 1;
    if (pa !== pb) return pa - pb;
    if (a.mechanic !== b.mechanic) return (a.mechanic === 'compound') === preferCompound ? -1 : 1;
    // Einsteiger: Maschinen/Kurzhanteln zuerst (sicherer)
    if (beginner) {
      const rank = (e: Exercise) => ({ maschine: 0, kabel: 1, kurzhantel: 2, koerpergewicht: 3, langhantel: 4, sonstiges: 5 })[e.equipment];
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
    }
    return 0;
  });
}

export interface GenerateOptions {
  name?: string;
  split: SplitTemplate;
  weekdays: Weekday[];
  goal: Goal;
  experience: Experience;
  sessionMinutes: number;
  focus: MuscleGroup[];
  maintain: MuscleGroup[];
  exercises: Exercise[];
  extraRationale?: string[];
}

/**
 * Plan-Generator: verteilt Split-Tage auf Wochentage, wählt Übungen,
 * priorisiert Fokus-/Schwächen-Muskeln (mehr Sätze, früher im Training, 2. Übung)
 * und reduziert Stärken auf Erhaltungsvolumen. Hält das Zeitbudget ein.
 */
export function generatePlan(opts: GenerateOptions): TrainingPlan {
  const { split, goal, experience, exercises, focus, maintain } = opts;
  const beginner = experience !== 'fortgeschritten';
  const focusSet = new Set(focus);
  const maintainSet = new Set(maintain.filter((m) => !focusSet.has(m)));
  const weekdays = [...opts.weekdays].sort((a, b) => a - b);
  const assigned = assignSplitToWeekdays(split.days, weekdays);
  const usage = new Map<string, number>(); // Variation über die Woche
  const rationale: string[] = [];

  const days: PlanDay[] = assigned.map(({ item: sd, weekday }, idx) => {
    const used = new Set<string>();
    const list: PlanExercise[] = [];
    /** Wichtigkeit je Übung (kleiner = wichtiger) – bestimmt, was bei Platzmangel zuerst entfällt */
    const rank = new Map<string, number>();

    // feste Übungen aus eigenem Split übernehmen
    for (const fx of sd.exercises) {
      const pe = { ...fx, id: uid('pe_') };
      list.push(pe);
      rank.set(pe.id, 0);
      used.add(fx.exerciseId);
    }
    const covered = new Set(
      sd.exercises.flatMap((fx) => exercises.find((e) => e.id === fx.exerciseId)?.primary ?? []),
    );

    // Fokus-Muskeln, die zum Tag passen, nach vorne
    const ordered = [...sd.muscles].sort((a, b) => Number(focusSet.has(b)) - Number(focusSet.has(a)));
    // Fokus-Muskeln, die der Split nicht enthält, an Tagen mit verwandter Region ergänzen
    for (const f of focus) {
      if (!ordered.includes(f) && isRelatedDay(f, sd.muscles)) ordered.splice(1, 0, f);
    }

    for (const m of ordered) {
      if (covered.has(m)) continue;
      const cands = candidatesFor(m, exercises, beginner).filter((e) => !used.has(e.id));
      if (!cands.length) continue;
      const isFocus = focusSet.has(m);
      const isMaintain = maintainSet.has(m);
      const count = isFocus ? 2 : 1;
      for (let i = 0; i < count && i < cands.length; i++) {
        // Variation: Übung, die in dieser Woche noch am wenigsten genutzt wurde
        const pick = [...cands.filter((c) => !used.has(c.id))].sort((a, b) => (usage.get(a.id) ?? 0) - (usage.get(b.id) ?? 0))[0];
        if (!pick) break;
        const pr = prescription(goal, pick.mechanic, experience);
        let sets = pr.sets;
        if (isFocus) sets += 1;
        if (isMaintain) sets = Math.max(2, sets - 1);
        if (i > 0) sets = Math.max(2, sets - 1);
        const id = uid('pe_');
        // Fokus (1. Übung) > große Muskeln > kleine Muskeln > 2. Fokus-Übung > Erhalt
        rank.set(id, isMaintain ? 5 : i > 0 ? 4 : isFocus ? 1 : LARGE.includes(m) ? 2 : 3);
        list.push({
          id,
          exerciseId: pick.id,
          sets,
          repMin: pr.repMin,
          repMax: pr.repMax,
          rir: pr.rir,
          restSec: pr.restSec,
          note: pick.cue,
          priority: isFocus ? 'fokus' : isMaintain ? 'erhalt' : 'normal',
        });
        used.add(pick.id);
        usage.set(pick.id, (usage.get(pick.id) ?? 0) + 1);
      }
    }

    const mech = (pe: PlanExercise) => (exercises.find((e) => e.id === pe.exerciseId)?.mechanic === 'compound' ? 0 : 1);
    fitToTimeBudget(list, opts.sessionMinutes, {
      maxExercises: maxExercisesPerDay(experience, opts.sessionMinutes),
      rank: (pe) => (rank.get(pe.id) ?? 3) + mech(pe) * 0.5,
    });

    // Compounds vor Isolation, Fokus zuerst
    const prio = { fokus: 0, normal: 1, erhalt: 2 } as const;
    list.sort((a, b) => mech(a) - mech(b) || prio[a.priority ?? 'normal'] - prio[b.priority ?? 'normal']);

    const dayName = assigned.filter((x) => x.item.id === sd.id).length > 1 && split.days.length < assigned.length
      ? `${sd.name} (${Math.floor(idx / split.days.length) + 1})`
      : sd.name;
    return { id: uid('pd_'), name: dayName, weekday, muscles: [...new Set([...sd.muscles, ...ordered])], exercises: list };
  });

  rationale.push(`Split: ${split.name} auf ${weekdays.map((w) => WEEKDAYS_SHORT[w]).join(', ')}.`);
  if (focus.length) rationale.push(`Priorität (mehr Sätze, zu Beginn der Einheit): ${focus.map((m) => MUSCLE_LABEL[m]).join(', ')}.`);
  if (maintainSet.size) rationale.push(`Erhaltungsvolumen für Stärken: ${[...maintainSet].map((m) => MUSCLE_LABEL[m]).join(', ')}.`);
  rationale.push(`Höchstens ${maxExercisesPerDay(experience, opts.sessionMinutes)} Übungen pro Einheit – lieber weniger Übungen mit genug Sätzen.`);
  const p = prescription(goal, 'compound', experience);
  rationale.push(`Grundübungen ${p.repMin}–${p.repMax} Wdh. mit ${p.rir} RIR; steigern, sobald alle Sätze die obere Wdh.-Zahl erreichen.`);
  if (opts.extraRationale) rationale.push(...opts.extraRationale);

  return {
    id: uid('plan_'),
    name: opts.name ?? `${split.name} – ${weekdays.length}×/Woche`,
    createdAt: new Date().toISOString(),
    splitId: split.id,
    goal,
    days,
    rationale,
  };
}

function isRelatedDay(muscle: MuscleGroup, dayMuscles: MuscleGroup[]): boolean {
  const upper: MuscleGroup[] = ['brust', 'brust_oben', 'lat', 'oberer_ruecken', 'schultern_seite', 'schultern_hinten', 'schultern_vorne', 'bizeps', 'trizeps'];
  const lower: MuscleGroup[] = ['quadrizeps', 'hamstrings', 'gesaess', 'waden'];
  const group = upper.includes(muscle) ? upper : lower.includes(muscle) ? lower : null;
  if (!group) return muscle === 'core' ? false : false;
  return dayMuscles.filter((m) => group.includes(m)).length >= 2;
}

/** Obergrenze an Übungen pro Einheit – mehr ist für Regeneration und Fokus kontraproduktiv. */
export function maxExercisesPerDay(experience: Experience, minutes: number): number {
  const base = experience === 'fortgeschritten' ? 8 : 6;
  if (minutes <= 45) return Math.min(base, 5);
  if (minutes <= 60) return Math.min(base, experience === 'fortgeschritten' ? 7 : 6);
  return base;
}

export const MIN_EXERCISES_PER_DAY = 3;

/**
 * Hält Übungsanzahl und Zeitbudget ein. Reihenfolge:
 * 1. unwichtigste Übungen entfernen, bis die Obergrenze erreicht ist,
 * 2. bei Zeitüberschreitung weitere unwichtige Übungen entfernen (nicht unter 3),
 * 3. erst dann Sätze kürzen (nicht unter 2).
 * So entstehen wenige Übungen mit ausreichend Sätzen statt vieler Übungen mit je 2 Sätzen.
 */
export function fitToTimeBudget(
  list: PlanExercise[],
  minutes: number,
  opts: { maxExercises?: number; rank?: (pe: PlanExercise) => number } = {},
): void {
  const prioRank = { fokus: 1, normal: 2, erhalt: 3 } as const;
  const rankOf = opts.rank ?? ((pe: PlanExercise) => prioRank[pe.priority ?? 'normal']);
  const removeWorst = () => {
    let worst = 0;
    list.forEach((e, i) => {
      if (rankOf(e) > rankOf(list[worst]) || (rankOf(e) === rankOf(list[worst]) && i > worst)) worst = i;
    });
    list.splice(worst, 1);
  };
  const max = opts.maxExercises ?? Infinity;
  while (list.length > max) removeWorst();

  let guard = 200;
  while (estimateDayMinutes(list) > minutes && guard-- > 0) {
    if (list.length > MIN_EXERCISES_PER_DAY) {
      removeWorst();
      continue;
    }
    const reducible = list.filter((e) => e.sets > 2).sort((a, b) => rankOf(b) - rankOf(a));
    if (!reducible.length) break;
    reducible[0].sets -= 1;
  }
}

// ---------------- Anfänger-Fokus-Modus ----------------

export interface BeginnerOptions {
  experience: Experience;
  goal: Goal;
  focusAreas: FocusArea[];
  availableDays: Weekday[];
  sessionMinutes: number;
  exercises: Exercise[];
}

export function generateBeginnerPlan(o: BeginnerOptions): TrainingPlan {
  const rec = recommendSplit(o.availableDays.length, o.experience);
  const split = BUILTIN_SPLITS.find((s) => s.id === rec.splitId)!;
  const weekdays = distributeTrainingDays(o.availableDays, Math.min(rec.sessions, o.availableDays.length));
  // Bei Ganzkörper mit < 3 Tagen nur A/B rotieren
  const effectiveSplit: SplitTemplate =
    split.id === 'split_gk' && weekdays.length < 3 ? { ...split, days: split.days.slice(0, Math.max(1, weekdays.length)) } : split;
  const focus = [...new Set(o.focusAreas.flatMap((a) => FOCUS_MUSCLES[a]))];
  const extra = [
    rec.reason,
    o.focusAreas.length
      ? `Deine Fokus-Bereiche (${o.focusAreas.map((a) => FOCUS_LABEL[a]).join(', ')}) bekommen je Einheit zusätzliche Sätze.`
      : 'Ohne Fokus-Bereich: ausgewogene Verteilung auf alle Muskelgruppen.',
    'Startgewicht so wählen, dass nach dem letzten Satz noch 3 saubere Wiederholungen möglich wären (3 RIR).',
    'Erste 2 Wochen: Technik vor Gewicht. Danach pro Einheit +1 Wdh. oder +2,5 kg.',
  ];
  return generatePlan({
    name: `Einsteiger-Plan – ${effectiveSplit.name}`,
    split: effectiveSplit,
    weekdays,
    goal: o.goal,
    experience: o.experience === 'fortgeschritten' ? 'wiedereinsteiger' : o.experience,
    sessionMinutes: o.sessionMinutes,
    focus,
    maintain: [],
    exercises: o.exercises,
    extraRationale: extra,
  });
}

/** Wöchentliche Sätze pro Muskelgruppe eines Plans (primär 1, sekundär 0,5). */
export function planWeeklySets(plan: TrainingPlan, db: Exercise[]): Partial<Record<MuscleGroup, number>> {
  const out: Partial<Record<MuscleGroup, number>> = {};
  for (const d of plan.days)
    for (const pe of d.exercises) {
      const e = db.find((x) => x.id === pe.exerciseId);
      if (!e) continue;
      for (const m of e.primary) out[m] = (out[m] ?? 0) + pe.sets;
      for (const m of e.secondary) out[m] = (out[m] ?? 0) + pe.sets * 0.5;
    }
  return out;
}
