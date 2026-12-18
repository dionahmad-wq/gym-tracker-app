import type {
  BenchmarkLift,
  BenchmarkResult,
  Exercise,
  ISODate,
  ManualAssessment,
  MuscleAssessment,
  MuscleGroup,
  RatioCheck,
  StrengthWeaknessReport,
  UserProfile,
  WorkoutSession,
} from '../../types';
import { diffDays } from '../date';
import { clamp, fmt, round, safeDiv } from '../format';
import { INDIRECT_ONLY, MUSCLES, MUSCLE_LABEL, MUSCLE_REGION, REGIONS, REGION_LABEL, WEEKLY_SET_TARGET } from '../muscles';
import { e1rm, isWorkingSet, setsPerMuscle } from './strength';

export const CLASSIFY_THRESHOLD = 0.3;
export const MANUAL_WEIGHT = 0.8;

/** Kraftstandards (e1RM ÷ Körpergewicht) für trainierte Fortgeschrittene */
export const BENCHMARK_STANDARD: Record<'m' | 'w', Record<BenchmarkLift, number>> = {
  m: { bench: 1.0, squat: 1.35, deadlift: 1.6, ohp: 0.65, row: 0.85 },
  w: { bench: 0.6, squat: 1.0, deadlift: 1.2, ohp: 0.4, row: 0.55 },
};
const EXPERIENCE_FACTOR = { anfaenger: 0.7, wiedereinsteiger: 0.85, fortgeschritten: 1 } as const;

export const BENCHMARK_LABEL: Record<BenchmarkLift, string> = {
  bench: 'Bankdrücken', squat: 'Kniebeuge', deadlift: 'Kreuzheben', ohp: 'Schulterdrücken', row: 'Rudern',
};

const BENCHMARK_MUSCLES: Record<BenchmarkLift, MuscleGroup[]> = {
  bench: ['brust', 'trizeps'],
  squat: ['quadrizeps', 'gesaess'],
  deadlift: ['hamstrings', 'gesaess'],
  ohp: ['schultern_seite'],
  row: ['oberer_ruecken', 'lat'],
};

/** Volumen-Score: 0 Sätze → −1, Minimum → 0, Obergrenze → +0,5 */
export function volumeScore(weeklySets: number, [min, max]: [number, number]): number {
  if (min <= 0) return weeklySets > max ? 0.5 : 0.5 * safeDiv(weeklySets, max);
  if (weeklySets < min) return -1 + weeklySets / min;
  if (weeklySets <= max) return 0.5 * safeDiv(weeklySets - min, max - min);
  return 0.5;
}

/** Progression: +10 % e1RM zwischen den Fensterhälften ≙ +1, Stagnation ≙ −0,3 */
export function progressionScore(pct: number): number {
  return clamp((pct - 1.5) / 8.5, -1, 1);
}

export function benchmarkScore(ratioBW: number, standard: number): number {
  return clamp((safeDiv(ratioBW, standard, 1) - 1) * 2.5, -1, 1);
}

export function classify(score: number): 'staerke' | 'schwaeche' | 'neutral' {
  if (score >= CLASSIFY_THRESHOLD) return 'staerke';
  if (score <= -CLASSIFY_THRESHOLD) return 'schwaeche';
  return 'neutral';
}

interface AnalysisInput {
  sessions: WorkoutSession[];
  exercises: Exercise[];
  profile: UserProfile | null;
  manual: ManualAssessment[];
  manualPriority: boolean;
  ref: ISODate;
  volumeWindowDays?: number;
  progressionWindowDays?: number;
}

function bestE1rmIn(sessions: WorkoutSession[], exerciseId: string): number {
  let best = 0;
  for (const s of sessions)
    for (const ex of s.exercises)
      if (ex.exerciseId === exerciseId)
        for (const set of ex.sets) if (isWorkingSet(set)) best = Math.max(best, e1rm(set.weightKg, set.reps, set.rir));
  return best;
}

export function analyzeStrengths(input: AnalysisInput): StrengthWeaknessReport {
  const { profile, manual, manualPriority, ref } = input;
  const volDays = input.volumeWindowDays ?? 28;
  const progDays = input.progressionWindowDays ?? 56;
  const byId = new Map(input.exercises.map((e) => [e.id, e]));
  const finished = input.sessions.filter((s) => diffDays(ref, s.date) >= 0);
  const volSessions = finished.filter((s) => diffDays(ref, s.date) < volDays);
  const progSessions = finished.filter((s) => diffDays(ref, s.date) < progDays);
  const hasEnoughData = volSessions.length >= 3;

  // Wochen im Fenster: tatsächliche Spanne, mind. 1, max. volDays/7
  const firstVol = volSessions.reduce<ISODate | null>((a, s) => (!a || s.date < a ? s.date : a), null);
  const spanDays = firstVol ? diffDays(ref, firstVol) + 1 : 7;
  const weeks = clamp(Math.ceil(spanDays / 7), 1, volDays / 7);

  const sets = setsPerMuscle(volSessions, byId);

  // Progression pro Übung: erste vs. zweite Hälfte des Fensters
  const half = progDays / 2;
  const older = progSessions.filter((s) => diffDays(ref, s.date) >= half);
  const newer = progSessions.filter((s) => diffDays(ref, s.date) < half);
  const progressionByMuscle: Partial<Record<MuscleGroup, { pct: number[]; names: string[] }>> = {};
  const usedIds = new Set(progSessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)));
  for (const id of usedIds) {
    const def = byId.get(id);
    if (!def) continue;
    const a = bestE1rmIn(older, id);
    const b = bestE1rmIn(newer, id);
    if (a <= 0 || b <= 0) continue;
    const pct = ((b - a) / a) * 100;
    for (const m of def.primary) {
      const entry = (progressionByMuscle[m] ??= { pct: [], names: [] });
      entry.pct.push(pct);
      entry.names.push(`${def.name} ${pct >= 0 ? '+' : ''}${fmt(pct, 1)} %`);
    }
  }

  // Benchmarks
  const benchmarks: BenchmarkResult[] = [];
  if (profile && profile.weightKg > 0) {
    const std = BENCHMARK_STANDARD[profile.sex];
    const f = EXPERIENCE_FACTOR[profile.experience];
    for (const lift of Object.keys(std) as BenchmarkLift[]) {
      let best = 0;
      let name = '';
      for (const ex of input.exercises.filter((e) => e.benchmark === lift)) {
        const v = bestE1rmIn(progSessions, ex.id);
        if (v > best) {
          best = v;
          name = ex.name;
        }
      }
      if (best > 0) {
        const ratio = best / profile.weightKg;
        const standard = round(std[lift] * f, 0.01);
        benchmarks.push({ lift, exerciseName: name, e1rm: best, ratioBW: round(ratio, 0.01), standard, score: benchmarkScore(ratio, standard) });
      }
    }
  }

  // Ratios
  let pushSets = 0;
  let pullSets = 0;
  for (const s of volSessions)
    for (const ex of s.exercises) {
      const def = byId.get(ex.exerciseId);
      const n = ex.sets.filter(isWorkingSet).length;
      if (def?.pattern === 'push') pushSets += n;
      if (def?.pattern === 'pull') pullSets += n;
    }
  const bm = (l: BenchmarkLift) => benchmarks.find((b) => b.lift === l)?.e1rm ?? 0;
  const ratios: RatioCheck[] = [
    makeRatio('push_pull', 'Push : Pull (Sätze)', pushSets, pullSets, [0.7, 1.2],
      'Mehr Druck- als Zugvolumen – Rücken/hintere Schulter ausgleichen.',
      'Deutlich mehr Zug- als Druckvolumen.', true),
    makeRatio('quad_ham', 'Quadrizeps : Beinbeuger (Sätze)', sets.quadrizeps ?? 0, sets.hamstrings ?? 0, [0.8, 1.6],
      'Beinbeuger im Verhältnis zum Quadrizeps untertrainiert.',
      'Beinbeuger-Volumen höher als Quadrizeps.', true),
    makeRatio('bench_row', 'Bankdrücken : Rudern (e1RM)', bm('bench'), bm('row'), [0.9, 1.35],
      'Rudern im Verhältnis zum Bankdrücken schwach.',
      'Bankdrücken im Verhältnis zum Rudern schwach.'),
    makeRatio('squat_dl', 'Kniebeuge : Kreuzheben (e1RM)', bm('squat'), bm('deadlift'), [0.75, 0.95],
      'Kniebeuge relativ stark – hintere Kette (Kreuzheben) hinkt hinterher.',
      'Kniebeuge im Verhältnis zum Kreuzheben schwach.'),
  ];
  const ratioPenalty: Partial<Record<MuscleGroup, { v: number; reason: string }[]>> = {};
  const penal = (m: MuscleGroup, v: number, reason: string) => (ratioPenalty[m] ??= []).push({ v, reason });
  const r = Object.fromEntries(ratios.map((x) => [x.id, x]));
  if (r.push_pull.status === 'hoch') ['lat', 'oberer_ruecken', 'schultern_hinten'].forEach((m) => penal(m as MuscleGroup, -0.2, r.push_pull.text));
  if (r.push_pull.status === 'niedrig') ['brust', 'trizeps'].forEach((m) => penal(m as MuscleGroup, -0.2, r.push_pull.text));
  if (r.quad_ham.status === 'hoch') penal('hamstrings', -0.25, r.quad_ham.text);
  if (r.quad_ham.status === 'niedrig') penal('quadrizeps', -0.25, r.quad_ham.text);
  if (r.bench_row.status === 'hoch') penal('oberer_ruecken', -0.15, r.bench_row.text);
  if (r.bench_row.status === 'niedrig') penal('brust', -0.15, r.bench_row.text);
  if (r.squat_dl.status === 'hoch') penal('hamstrings', -0.15, r.squat_dl.text);
  if (r.squat_dl.status === 'niedrig') penal('quadrizeps', -0.15, r.squat_dl.text);

  const manualMap = new Map(manual.map((m) => [m.muscle, m.kind]));

  const muscles: MuscleAssessment[] = MUSCLES.map((m) => {
    const weekly = round(safeDiv(sets[m] ?? 0, weeks), 0.1);
    const target = WEEKLY_SET_TARGET[m];
    const reasons: string[] = [];
    const parts: { v: number; w: number }[] = [];

    if (hasEnoughData && !INDIRECT_ONLY.includes(m)) {
      const vs = volumeScore(weekly, target);
      parts.push({ v: vs, w: 0.4 });
      if (weekly < target[0]) reasons.push(`Volumen ${fmt(weekly)} Sätze/Woche – unter Richtwert ${target[0]}–${target[1]}.`);
      else if (weekly > target[1]) reasons.push(`Volumen ${fmt(weekly)} Sätze/Woche – über Richtwert, Regeneration prüfen.`);
      else reasons.push(`Volumen ${fmt(weekly)} Sätze/Woche – im Richtwert ${target[0]}–${target[1]}.`);
    }
    const prog = progressionByMuscle[m];
    let progressionPct: number | null = null;
    if (prog && prog.pct.length) {
      progressionPct = round(prog.pct.reduce((a, b) => a + b, 0) / prog.pct.length, 0.1);
      parts.push({ v: progressionScore(progressionPct), w: 0.35 });
      reasons.push(`Kraftentwicklung (${progDays / 7} Wo.): ${prog.names.slice(0, 2).join(', ')}.`);
    }
    for (const b of benchmarks) {
      if (!BENCHMARK_MUSCLES[b.lift].includes(m)) continue;
      parts.push({ v: b.score, w: 0.25 / BENCHMARK_MUSCLES[b.lift].length * 2 });
      reasons.push(`${BENCHMARK_LABEL[b.lift]}: ${fmt(b.ratioBW, 2)}× KG (Richtwert ${fmt(b.standard, 2)}×).`);
    }
    let dataScore: number | null = null;
    if (parts.length) {
      const wsum = parts.reduce((a, p) => a + p.w, 0);
      dataScore = parts.reduce((a, p) => a + p.v * p.w, 0) / wsum;
      for (const p of ratioPenalty[m] ?? []) {
        dataScore += p.v;
        reasons.push(p.reason);
      }
      dataScore = round(clamp(dataScore, -1, 1), 0.01);
    }

    const manualKind = manualMap.get(m);
    let finalScore = dataScore ?? 0;
    let source: MuscleAssessment['source'] = 'daten';
    if (manualKind) {
      const mv = manualKind === 'staerke' ? MANUAL_WEIGHT : -MANUAL_WEIGHT;
      const agrees = dataScore !== null && classify(dataScore) === manualKind;
      if (manualPriority || dataScore === null) {
        finalScore = mv;
        source = agrees ? 'kombiniert' : 'manuell';
      } else {
        finalScore = round((dataScore + mv) / 2, 0.01);
        source = 'kombiniert';
      }
      reasons.unshift(
        `Eigene Einschätzung: ${manualKind === 'staerke' ? 'Stärke' : 'Schwäche'}${
          dataScore !== null && !agrees ? ' (Daten zeigen etwas anderes)' : ''
        }.`,
      );
    }
    return {
      muscle: m,
      kind: manualKind && (manualPriority || dataScore === null) ? manualKind : classify(finalScore),
      source,
      dataScore,
      finalScore,
      weeklySets: weekly,
      targetSets: target,
      progressionPct,
      reasons,
    };
  });

  const regions = REGIONS.map((region) => {
    const ms = muscles.filter((x) => MUSCLE_REGION[x.muscle] === region && !INDIRECT_ONLY.includes(x.muscle));
    const avg = safeDiv(ms.reduce((a, x) => a + x.finalScore, 0), ms.length);
    return { region, label: REGION_LABEL[region], index: Math.round(50 + 50 * avg) };
  });

  return {
    generatedAt: new Date().toISOString(),
    hasEnoughData,
    sessionsAnalyzed: volSessions.length,
    weeks,
    muscles,
    regions,
    ratios,
    benchmarks,
  };
}

function makeRatio(
  id: string,
  label: string,
  a: number,
  b: number,
  target: [number, number],
  highText: string,
  lowText: string,
  allowZero = false,
): RatioCheck {
  if (allowZero && a > 0 && b <= 0) return { id, label, value: null, target, status: 'hoch', text: `${highText} (keine Sätze)` };
  if (allowZero && b > 0 && a <= 0) return { id, label, value: 0, target, status: 'niedrig', text: `${lowText} (keine Sätze)` };
  if (a <= 0 || b <= 0) return { id, label, value: null, target, status: 'keine_daten', text: 'Zu wenig Daten für dieses Verhältnis.' };
  const value = round(a / b, 0.01);
  if (value > target[1]) return { id, label, value, target, status: 'hoch', text: highText };
  if (value < target[0]) return { id, label, value, target, status: 'niedrig', text: lowText };
  return { id, label, value, target, status: 'ok', text: 'Im ausgewogenen Bereich.' };
}

export function strengthsAndWeaknesses(report: StrengthWeaknessReport) {
  const sorted = [...report.muscles]
    .filter((m) => !INDIRECT_ONLY.includes(m.muscle) || m.source !== 'daten')
    .sort((a, b) => a.finalScore - b.finalScore);
  return {
    weaknesses: sorted.filter((m) => m.kind === 'schwaeche'),
    strengths: sorted.filter((m) => m.kind === 'staerke').reverse(),
  };
}

export { MUSCLE_LABEL };
