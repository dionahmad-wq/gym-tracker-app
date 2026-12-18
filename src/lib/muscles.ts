import type { Equipment, FocusArea, MovementPattern, MuscleGroup, Region } from '../types';

export const MUSCLES: MuscleGroup[] = [
  'brust', 'brust_oben', 'lat', 'oberer_ruecken', 'unterer_ruecken',
  'schultern_vorne', 'schultern_seite', 'schultern_hinten',
  'bizeps', 'trizeps', 'unterarme',
  'quadrizeps', 'hamstrings', 'gesaess', 'waden', 'core',
];

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  brust: 'Brust',
  brust_oben: 'Brust oben',
  lat: 'Rücken/Lat',
  oberer_ruecken: 'Oberer Rücken',
  unterer_ruecken: 'Unterer Rücken',
  schultern_vorne: 'Schulter vorne',
  schultern_seite: 'Schulter seitlich',
  schultern_hinten: 'Schulter hinten',
  bizeps: 'Bizeps',
  trizeps: 'Trizeps',
  unterarme: 'Unterarme',
  quadrizeps: 'Quadrizeps',
  hamstrings: 'Beinbeuger',
  gesaess: 'Gesäß',
  waden: 'Waden',
  core: 'Core',
};

export const MUSCLE_REGION: Record<MuscleGroup, Region> = {
  brust: 'brust', brust_oben: 'brust',
  lat: 'ruecken', oberer_ruecken: 'ruecken', unterer_ruecken: 'ruecken',
  schultern_vorne: 'schultern', schultern_seite: 'schultern', schultern_hinten: 'schultern',
  bizeps: 'arme', trizeps: 'arme', unterarme: 'arme',
  quadrizeps: 'beine', hamstrings: 'beine', gesaess: 'beine', waden: 'beine',
  core: 'core',
};

export const REGIONS: Region[] = ['brust', 'ruecken', 'schultern', 'arme', 'beine', 'core'];
export const REGION_LABEL: Record<Region, string> = {
  brust: 'Brust', ruecken: 'Rücken', schultern: 'Schultern', arme: 'Arme', beine: 'Beine', core: 'Core',
};

/** Wöchentliche harte Sätze: [Minimum, Obergrenze sinnvoller Bereich] */
export const WEEKLY_SET_TARGET: Record<MuscleGroup, [number, number]> = {
  brust: [8, 18], brust_oben: [4, 10], lat: [8, 18], oberer_ruecken: [6, 16], unterer_ruecken: [2, 8],
  schultern_vorne: [0, 8], schultern_seite: [6, 16], schultern_hinten: [4, 12],
  bizeps: [6, 14], trizeps: [6, 14], unterarme: [0, 8],
  quadrizeps: [8, 18], hamstrings: [6, 14], gesaess: [4, 14], waden: [4, 12], core: [4, 12],
};

/** Muskeln, die beim Volumen-Scoring nicht bewertet werden (indirekt ausreichend trainiert). */
export const INDIRECT_ONLY: MuscleGroup[] = ['schultern_vorne', 'unterarme', 'unterer_ruecken'];

export const FOCUS_AREAS: FocusArea[] = ['brust', 'ruecken', 'schultern', 'arme', 'beine_po', 'core'];
export const FOCUS_LABEL: Record<FocusArea, string> = {
  brust: 'Brust', ruecken: 'Rücken', schultern: 'Schultern', arme: 'Arme', beine_po: 'Po & Beine', core: 'Core',
};
export const FOCUS_MUSCLES: Record<FocusArea, MuscleGroup[]> = {
  brust: ['brust', 'brust_oben'],
  ruecken: ['lat', 'oberer_ruecken'],
  schultern: ['schultern_seite', 'schultern_hinten'],
  arme: ['bizeps', 'trizeps'],
  beine_po: ['gesaess', 'quadrizeps', 'hamstrings'],
  core: ['core'],
};

export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  langhantel: 'Langhantel', kurzhantel: 'Kurzhantel', maschine: 'Maschine', kabel: 'Kabelzug',
  koerpergewicht: 'Körpergewicht', sonstiges: 'Sonstiges',
};

export const PATTERN_LABEL: Record<MovementPattern, string> = {
  push: 'Push', pull: 'Pull', legs: 'Beine', core: 'Core',
};
