// Zentrale Domain-Typen der App.

export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string;

export type Sex = 'm' | 'w';
export type Goal = 'muskelaufbau' | 'rekomposition' | 'abnehmen' | 'kraft' | 'fitness';
export type ActivityLevel = 'sitzend' | 'leicht' | 'moderat' | 'aktiv' | 'sehr_aktiv';
export type Experience = 'anfaenger' | 'wiedereinsteiger' | 'fortgeschritten';
/** 0 = Montag … 6 = Sonntag */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type MuscleGroup =
  | 'brust'
  | 'brust_oben'
  | 'lat'
  | 'oberer_ruecken'
  | 'unterer_ruecken'
  | 'schultern_vorne'
  | 'schultern_seite'
  | 'schultern_hinten'
  | 'bizeps'
  | 'trizeps'
  | 'unterarme'
  | 'quadrizeps'
  | 'hamstrings'
  | 'gesaess'
  | 'waden'
  | 'core';

export type Region = 'brust' | 'ruecken' | 'schultern' | 'arme' | 'beine' | 'core';
/** Fokus-Bereiche im Anfänger-Modus */
export type FocusArea = 'brust' | 'ruecken' | 'schultern' | 'arme' | 'beine_po' | 'core';

export type Equipment = 'langhantel' | 'kurzhantel' | 'maschine' | 'kabel' | 'koerpergewicht' | 'sonstiges';
export type MovementPattern = 'push' | 'pull' | 'legs' | 'core';
export type Mechanic = 'compound' | 'isolation';
export type BenchmarkLift = 'bench' | 'squat' | 'deadlift' | 'ohp' | 'row';

export interface UserProfile {
  name?: string;
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  bodyFatPct?: number;
  activity: ActivityLevel;
  goal: Goal;
  experience: Experience;
  /** verfügbare Trainingstage */
  availableDays: Weekday[];
  sessionMinutes: number;
  targetWeightKg?: number;
  waterTargetMl: number;
  /** manuelle Korrektur aus Check-ins (kcal) */
  calorieAdjustmentKcal: number;
  updatedAt: ISODateTime;
}

export interface Exercise {
  id: string;
  name: string;
  primary: MuscleGroup[];
  secondary: MuscleGroup[];
  equipment: Equipment;
  pattern: MovementPattern;
  mechanic: Mechanic;
  beginnerFriendly: boolean;
  cue?: string;
  benchmark?: BenchmarkLift;
  custom?: boolean;
}

export interface SetEntry {
  id: string;
  weightKg: number;
  reps: number;
  rir?: number;
  rpe?: number;
  done: boolean;
  warmup?: boolean;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  sets: SetEntry[];
  restSec: number;
  note?: string;
  /** Zielvorgabe aus dem Plan */
  target?: { sets: number; repMin: number; repMax: number; rir: number };
}

export interface WorkoutSession {
  id: string;
  name: string;
  date: ISODate;
  startedAt: ISODateTime;
  finishedAt?: ISODateTime;
  planId?: string;
  planDayId?: string;
  exercises: WorkoutExercise[];
  note?: string;
}

export interface PlanExercise {
  id: string;
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  rir: number;
  restSec: number;
  note?: string;
  priority?: 'fokus' | 'normal' | 'erhalt';
}

export interface SplitDay {
  id: string;
  name: string;
  muscles: MuscleGroup[];
  /** optional feste Übungen (eigener Split) */
  exercises: PlanExercise[];
}

export interface SplitTemplate {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  days: SplitDay[];
}

export interface PlanDay {
  id: string;
  name: string;
  weekday: Weekday | null;
  muscles: MuscleGroup[];
  exercises: PlanExercise[];
}

export interface TrainingPlan {
  id: string;
  name: string;
  createdAt: ISODateTime;
  splitId?: string;
  goal: Goal;
  days: PlanDay[];
  rationale: string[];
}

export type AssessmentKind = 'staerke' | 'schwaeche';

export interface ManualAssessment {
  muscle: MuscleGroup;
  kind: AssessmentKind;
}

export interface MuscleAssessment {
  muscle: MuscleGroup;
  kind: AssessmentKind | 'neutral';
  source: 'daten' | 'manuell' | 'kombiniert';
  dataScore: number | null; // -1 … 1
  finalScore: number; // -1 … 1
  weeklySets: number;
  targetSets: [number, number];
  progressionPct: number | null;
  reasons: string[];
}

export interface RatioCheck {
  id: string;
  label: string;
  value: number | null;
  target: [number, number];
  status: 'ok' | 'niedrig' | 'hoch' | 'keine_daten';
  text: string;
}

export interface BenchmarkResult {
  lift: BenchmarkLift;
  exerciseName: string;
  e1rm: number;
  ratioBW: number;
  standard: number;
  score: number;
}

export interface StrengthWeaknessReport {
  generatedAt: ISODateTime;
  hasEnoughData: boolean;
  sessionsAnalyzed: number;
  weeks: number;
  muscles: MuscleAssessment[];
  regions: { region: Region; label: string; index: number }[];
  ratios: RatioCheck[];
  benchmarks: BenchmarkResult[];
}

export interface Nutrients {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  per100: Nutrients;
  unit: 'g' | 'ml';
  defaultServing: number;
  favorite: boolean;
  custom: boolean;
}

export interface Recipe {
  id: string;
  name: string;
  items: { foodId: string; amount: number }[];
  favorite: boolean;
}

export type MealSlot = 'fruehstueck' | 'mittag' | 'abend' | 'snacks';

export interface FoodLogEntry {
  id: string;
  date: ISODate;
  meal: MealSlot;
  foodId: string;
  name: string;
  amount: number;
  unit: 'g' | 'ml';
  /** Momentaufnahme der Nährwerte für diese Menge */
  nutrients: Nutrients;
  recipeId?: string;
  createdAt: ISODateTime;
}

export interface DayLog {
  date: ISODate;
  waterMl: number;
  note: string;
}

export interface DailyCheckIn {
  id: string;
  date: ISODate;
  weightKg: number;
  note?: string;
  weekly: boolean;
}

export interface SyncSettings {
  provider: 'none' | 'rest' | 'supabase';
  url: string;
  apiKey: string;
  table: string;
  lastSyncAt?: ISODateTime;
}

export interface AppSettings {
  defaultRestSec: number;
  manualPriority: boolean;
  isDemo: boolean;
  sync: SyncSettings;
}

export interface AppData {
  schemaVersion: number;
  profile: UserProfile | null;
  exercises: Exercise[];
  sessions: WorkoutSession[];
  activeSession: WorkoutSession | null;
  splits: SplitTemplate[];
  plans: TrainingPlan[];
  activePlanId: string | null;
  manualAssessments: ManualAssessment[];
  foods: FoodItem[];
  recipes: Recipe[];
  foodLog: FoodLogEntry[];
  dayLogs: Record<ISODate, DayLog>;
  checkIns: DailyCheckIn[];
  settings: AppSettings;
}
