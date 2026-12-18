import type { ActivityLevel, DailyCheckIn, Goal, ISODate, Nutrients, UserProfile } from '../../types';
import { addDays, diffDays } from '../date';
import { clamp, round, safeDiv } from '../format';

export const KCAL_PER_KG = 7700;

/** NEAT-Faktoren (Alltagsaktivität ohne Training) */
export const NEAT_FACTOR: Record<ActivityLevel, number> = {
  sitzend: 1.2,
  leicht: 1.3,
  moderat: 1.4,
  aktiv: 1.5,
  sehr_aktiv: 1.6,
};

export const ACTIVITY_LABEL: Record<ActivityLevel, string> = {
  sitzend: 'Sitzend (Büro, < 5.000 Schritte)',
  leicht: 'Leicht aktiv (5–7.500 Schritte)',
  moderat: 'Moderat aktiv (7.500–10.000 Schritte)',
  aktiv: 'Aktiv (10–12.500 Schritte, stehender Job)',
  sehr_aktiv: 'Sehr aktiv (körperliche Arbeit)',
};

export const GOAL_LABEL: Record<Goal, string> = {
  muskelaufbau: 'Muskelaufbau',
  rekomposition: 'Rekomposition',
  abnehmen: 'Abnehmen (Defizit)',
  kraft: 'Kraft / Peaking',
  fitness: 'Allgemeine Fitness',
};

/** Kalorienanpassung relativ zum TDEE */
export const GOAL_CALORIE_DELTA: Record<Goal, number> = {
  muskelaufbau: 0.1,
  rekomposition: -0.05,
  abnehmen: -0.2,
  kraft: 0.05,
  fitness: 0,
};

/** Protein g/kg Körpergewicht */
export const PROTEIN_PER_KG: Record<Goal, number> = {
  muskelaufbau: 2.0,
  rekomposition: 2.2,
  abnehmen: 2.2,
  kraft: 1.8,
  fitness: 1.6,
};

export const TRAINING_MET = 5; // Krafttraining, moderat

export interface CalcStep {
  label: string;
  formula: string;
  value: string;
}

export interface NutritionTargets {
  bmr: number;
  bmrMethod: 'mifflin' | 'katch';
  neat: number;
  trainingPerDay: number;
  tdee: number;
  goalDelta: number;
  targetKcal: number;
  macros: Nutrients;
  weeklyChangeKg: number;
  steps: CalcStep[];
  warnings: string[];
}

export function validateProfile(p: Partial<UserProfile> | null | undefined): string[] {
  const errors: string[] = [];
  if (!p) return ['Kein Profil vorhanden.'];
  if (!p.age || p.age < 14 || p.age > 100) errors.push('Alter muss zwischen 14 und 100 liegen.');
  if (!p.heightCm || p.heightCm < 120 || p.heightCm > 230) errors.push('Größe muss zwischen 120 und 230 cm liegen.');
  if (!p.weightKg || p.weightKg < 35 || p.weightKg > 300) errors.push('Gewicht muss zwischen 35 und 300 kg liegen.');
  if (p.bodyFatPct !== undefined && p.bodyFatPct !== null && (p.bodyFatPct < 3 || p.bodyFatPct > 60))
    errors.push('Körperfett muss zwischen 3 und 60 % liegen.');
  if (!p.sessionMinutes || p.sessionMinutes < 15 || p.sessionMinutes > 240)
    errors.push('Trainingsdauer muss zwischen 15 und 240 Minuten liegen.');
  return errors;
}

export function bmrMifflin(sex: 'm' | 'w', weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'm' ? 5 : -161);
}

export function bmrKatch(weightKg: number, bodyFatPct: number): number {
  const lbm = weightKg * (1 - bodyFatPct / 100);
  return 370 + 21.6 * lbm;
}

/** Netto-Mehrverbrauch einer Einheit Krafttraining (MET-Methode, ohne Grundumsatz). */
export function trainingKcalPerSession(weightKg: number, minutes: number): number {
  return (TRAINING_MET - 1) * weightKg * (minutes / 60);
}

export function calculateTargets(p: UserProfile): NutritionTargets | null {
  if (validateProfile(p).length > 0) return null;
  const steps: CalcStep[] = [];
  const warnings: string[] = [];

  const useKatch = typeof p.bodyFatPct === 'number' && p.bodyFatPct > 0;
  const bmr = useKatch ? bmrKatch(p.weightKg, p.bodyFatPct!) : bmrMifflin(p.sex, p.weightKg, p.heightCm, p.age);
  if (useKatch) {
    const lbm = p.weightKg * (1 - p.bodyFatPct! / 100);
    steps.push({
      label: 'Magermasse',
      formula: `${p.weightKg} kg × (1 − ${p.bodyFatPct} %)`,
      value: `${round(lbm, 0.1).toFixed(1)} kg`,
    });
    steps.push({
      label: 'Grundumsatz (Katch-McArdle)',
      formula: `370 + 21,6 × ${round(lbm, 0.1).toFixed(1)}`,
      value: `${Math.round(bmr)} kcal`,
    });
  } else {
    steps.push({
      label: 'Grundumsatz (Mifflin-St Jeor)',
      formula: `10 × ${p.weightKg} + 6,25 × ${p.heightCm} − 5 × ${p.age} ${p.sex === 'm' ? '+ 5' : '− 161'}`,
      value: `${Math.round(bmr)} kcal`,
    });
  }

  const factor = NEAT_FACTOR[p.activity];
  const neat = bmr * factor;
  steps.push({ label: 'Alltagsumsatz (NEAT)', formula: `${Math.round(bmr)} × ${factor}`, value: `${Math.round(neat)} kcal` });

  const days = p.availableDays.length;
  const perSession = trainingKcalPerSession(p.weightKg, p.sessionMinutes);
  const trainingPerDay = (perSession * days) / 7;
  steps.push({
    label: 'Training (Ø pro Tag)',
    formula: `(${TRAINING_MET} − 1) MET × ${p.weightKg} kg × ${p.sessionMinutes}/60 h × ${days} Tage ÷ 7`,
    value: `${Math.round(trainingPerDay)} kcal`,
  });

  const tdee = neat + trainingPerDay;
  steps.push({ label: 'Gesamtumsatz (TDEE)', formula: 'NEAT + Training', value: `${Math.round(tdee)} kcal` });

  let goalDelta = tdee * GOAL_CALORIE_DELTA[p.goal];
  // Defizit begrenzen: max. ~1 % Körpergewicht pro Woche
  const maxDeficit = (p.weightKg * 0.01 * KCAL_PER_KG) / 7;
  if (goalDelta < -maxDeficit) {
    goalDelta = -maxDeficit;
    warnings.push('Defizit auf max. 1 % Körpergewicht pro Woche begrenzt.');
  }
  const adj = p.calorieAdjustmentKcal || 0;
  let targetKcal = round(tdee + goalDelta + adj, 10);
  const minKcal = p.sex === 'm' ? 1500 : 1200;
  if (targetKcal < minKcal) {
    targetKcal = minKcal;
    warnings.push(`Zielkalorien auf Untergrenze ${minKcal} kcal angehoben.`);
  }
  const pct = Math.round(GOAL_CALORIE_DELTA[p.goal] * 100);
  steps.push({
    label: `Ziel: ${GOAL_LABEL[p.goal]}`,
    formula: `TDEE ${pct >= 0 ? '+' : '−'} ${Math.abs(pct)} %${adj ? ` ${adj > 0 ? '+' : '−'} ${Math.abs(adj)} kcal Check-in-Korrektur` : ''}`,
    value: `${targetKcal} kcal`,
  });

  const macros = calculateMacros(p, targetKcal);
  steps.push({
    label: 'Protein',
    formula: macros.proteinBasis,
    value: `${macros.protein} g`,
  });
  steps.push({
    label: 'Fett',
    formula: `max(0,8 g × ${p.weightKg} kg, 25 % der kcal ÷ 9)`,
    value: `${macros.fat} g`,
  });
  steps.push({
    label: 'Kohlenhydrate',
    formula: `(${targetKcal} − ${macros.protein} × 4 − ${macros.fat} × 9) ÷ 4`,
    value: `${macros.carbs} g`,
  });
  if (macros.warning) warnings.push(macros.warning);

  const weeklyChangeKg = ((targetKcal - tdee) * 7) / KCAL_PER_KG;

  return {
    bmr: Math.round(bmr),
    bmrMethod: useKatch ? 'katch' : 'mifflin',
    neat: Math.round(neat),
    trainingPerDay: Math.round(trainingPerDay),
    tdee: Math.round(tdee),
    goalDelta: Math.round(goalDelta),
    targetKcal,
    macros: { kcal: targetKcal, protein: macros.protein, carbs: macros.carbs, fat: macros.fat },
    weeklyChangeKg: round(weeklyChangeKg, 0.01),
    steps,
    warnings,
  };
}

export function calculateMacros(p: Pick<UserProfile, 'weightKg' | 'bodyFatPct' | 'goal'>, kcal: number) {
  let protein: number;
  let proteinBasis: string;
  const perKg = PROTEIN_PER_KG[p.goal];
  if (typeof p.bodyFatPct === 'number' && p.bodyFatPct >= 25) {
    // Bei höherem KFA auf Magermasse beziehen, sonst wird Protein überschätzt
    const lbm = p.weightKg * (1 - p.bodyFatPct / 100);
    protein = Math.round(lbm * (perKg + 0.4));
    proteinBasis = `${(perKg + 0.4).toFixed(1).replace('.', ',')} g × ${Math.round(lbm)} kg Magermasse`;
  } else {
    protein = Math.round(p.weightKg * perKg);
    proteinBasis = `${perKg.toFixed(1).replace('.', ',')} g × ${p.weightKg} kg`;
  }
  let fat = Math.round(Math.max(0.8 * p.weightKg, (0.25 * kcal) / 9));
  let carbs = Math.round((kcal - protein * 4 - fat * 9) / 4);
  let warning: string | undefined;
  if (carbs < 50) {
    // Fett auf Minimum reduzieren, um KH-Untergrenze zu sichern
    fat = Math.round(Math.max(0.6 * p.weightKg, (kcal - protein * 4 - 50 * 4) / 9));
    carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
    warning = 'Sehr niedrige Kalorien: Fett auf Minimum reduziert.';
  }
  return { protein, fat, carbs, proteinBasis, warning };
}

export function nutrientsFor(per100: Nutrients, amount: number): Nutrients {
  const f = safeDiv(amount, 100);
  return {
    kcal: Math.round(per100.kcal * f),
    protein: round(per100.protein * f, 0.1),
    carbs: round(per100.carbs * f, 0.1),
    fat: round(per100.fat * f, 0.1),
  };
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  return list.reduce(
    (a, n) => ({
      kcal: a.kcal + n.kcal,
      protein: round(a.protein + n.protein, 0.1),
      carbs: round(a.carbs + n.carbs, 0.1),
      fat: round(a.fat + n.fat, 0.1),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

// ---------- Roadmap / Prognose ----------

export interface Milestone {
  date: ISODate;
  week: number;
  weightKg: number;
  label: string;
}

export interface Roadmap {
  weeklyChangeKg: number;
  weeklyChangePct: number;
  weeksToTarget: number | null;
  targetDate: ISODate | null;
  milestones: Milestone[];
  projection: { week: number; weightKg: number }[];
  notes: string[];
}

export function buildRoadmap(p: UserProfile, targets: NutritionTargets, start: ISODate): Roadmap {
  const rate = targets.weeklyChangeKg;
  const notes: string[] = [];
  const projection = Array.from({ length: 13 }, (_, w) => ({ week: w, weightKg: round(p.weightKg + rate * w, 0.1) }));
  let weeksToTarget: number | null = null;
  let targetDate: ISODate | null = null;
  const milestones: Milestone[] = [];

  if (p.targetWeightKg && Math.abs(p.targetWeightKg - p.weightKg) >= 0.5) {
    const diff = p.targetWeightKg - p.weightKg;
    if (rate !== 0 && Math.sign(diff) === Math.sign(rate)) {
      weeksToTarget = Math.ceil(Math.abs(diff / rate));
      targetDate = addDays(start, weeksToTarget * 7);
      for (const frac of [0.25, 0.5, 0.75, 1]) {
        const w = Math.max(1, Math.round(weeksToTarget * frac));
        milestones.push({
          week: w,
          date: addDays(start, w * 7),
          weightKg: round(p.weightKg + diff * frac, 0.1),
          label: frac === 1 ? 'Zielgewicht' : `${Math.round(frac * 100)} % der Strecke`,
        });
      }
    } else {
      notes.push('Zielgewicht passt nicht zur Richtung des Ziels – Ziel oder Zielgewicht anpassen.');
    }
  } else {
    for (const w of [4, 8, 12]) {
      milestones.push({ week: w, date: addDays(start, w * 7), weightKg: round(p.weightKg + rate * w, 0.1), label: `Woche ${w}` });
    }
  }

  if (p.goal === 'muskelaufbau') notes.push('Erwartet: langsame Zunahme, Kraftwerte sollten in den Grundübungen steigen.');
  if (p.goal === 'rekomposition') notes.push('Gewicht bleibt annähernd stabil, Umfang/Kraft sind die besseren Indikatoren.');
  if (p.goal === 'abnehmen') notes.push('Kraft halten ist das Ziel; sinkende Leistung über 2+ Wochen deutet auf zu großes Defizit.');
  if (p.goal === 'kraft') notes.push('Leichter Überschuss unterstützt die Leistung; Fokus auf e1RM der Hauptübungen.');
  notes.push('Anpassung: Weicht der 2–3-Wochen-Trend deutlich von der Prognose ab, wird das Kalorienziel um 100–200 kcal korrigiert.');

  return {
    weeklyChangeKg: rate,
    weeklyChangePct: round(safeDiv(rate, p.weightKg) * 100, 0.01),
    weeksToTarget,
    targetDate,
    milestones,
    projection,
    notes,
  };
}

// ---------- Gewichtstrend & Check-in-Logik ----------

/** Lineare Regression: Steigung in kg pro Woche. null bei < 2 Punkten oder < 7 Tagen Spanne. */
export function weightTrendPerWeek(entries: Pick<DailyCheckIn, 'date' | 'weightKg'>[], ref: ISODate, windowDays = 21): number | null {
  const pts = entries
    .filter((e) => diffDays(ref, e.date) >= 0 && diffDays(ref, e.date) < windowDays)
    .map((e) => ({ x: -diffDays(ref, e.date), y: e.weightKg }));
  if (pts.length < 2) return null;
  const xs = pts.map((p) => p.x);
  if (Math.max(...xs) - Math.min(...xs) < 7) return null;
  const n = pts.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = pts.reduce((a, p) => a + p.y, 0) / n;
  const num = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0);
  const den = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  if (den === 0) return null;
  return round((num / den) * 7, 0.01);
}

export interface CheckInAdvice {
  status: 'zu_wenig_daten' | 'im_plan' | 'zu_langsam' | 'zu_schnell';
  actualPerWeek: number | null;
  expectedPerWeek: number;
  suggestedAdjustmentKcal: number;
  message: string;
}

export function checkInAdvice(
  entries: Pick<DailyCheckIn, 'date' | 'weightKg'>[],
  goal: Goal,
  expectedPerWeek: number,
  ref: ISODate,
): CheckInAdvice {
  const actual = weightTrendPerWeek(entries, ref);
  if (actual === null) {
    return {
      status: 'zu_wenig_daten',
      actualPerWeek: null,
      expectedPerWeek,
      suggestedAdjustmentKcal: 0,
      message: 'Mindestens zwei Messungen über 7+ Tage nötig, um einen Trend zu berechnen.',
    };
  }
  const tolerance = goal === 'rekomposition' || goal === 'fitness' ? 0.2 : 0.15;
  const diff = actual - expectedPerWeek;
  // kcal-Korrektur: Abweichung in kg/Woche × 7700 / 7, gerundet und begrenzt
  const raw = clamp(round((-diff * KCAL_PER_KG) / 7, 50), -250, 250);

  if (Math.abs(diff) <= tolerance) {
    return {
      status: 'im_plan',
      actualPerWeek: actual,
      expectedPerWeek,
      suggestedAdjustmentKcal: 0,
      message: 'Trend liegt im erwarteten Bereich. Kalorienziel beibehalten.',
    };
  }
  const losing = expectedPerWeek < 0;
  const tooSlow = losing ? diff > 0 : diff < 0;
  const adj = Math.abs(raw) < 100 ? Math.sign(raw) * 100 : raw;
  return {
    status: tooSlow ? 'zu_langsam' : 'zu_schnell',
    actualPerWeek: actual,
    expectedPerWeek,
    suggestedAdjustmentKcal: adj,
    message: tooSlow
      ? `Veränderung langsamer als geplant. Vorschlag: ${adj > 0 ? '+' : '−'}${Math.abs(adj)} kcal pro Tag.`
      : `Veränderung schneller als geplant. Vorschlag: ${adj > 0 ? '+' : '−'}${Math.abs(adj)} kcal pro Tag.`,
  };
}

/** gleitender Durchschnitt über n Tage (nach Datum) */
export function movingAverage(entries: { date: ISODate; weightKg: number }[], days = 7) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((e) => {
    const win = sorted.filter((o) => diffDays(e.date, o.date) >= 0 && diffDays(e.date, o.date) < days);
    return { date: e.date, weightKg: e.weightKg, avg: round(win.reduce((a, o) => a + o.weightKg, 0) / win.length, 0.1) };
  });
}
