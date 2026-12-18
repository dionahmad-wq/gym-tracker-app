import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Repeat, Trash2 } from 'lucide-react';
import type { PlanExercise } from '../../types';
import { exerciseName, useExerciseMap } from '../../store/selectors';
import { uid } from '../../lib/id';
import { MUSCLE_LABEL } from '../../lib/muscles';
import { Badge, Button, IconButton, NumInput } from '../../components/ui';
import { ExercisePicker } from '../../components/ExercisePicker';

const PRIO_LABEL = { fokus: 'Fokus', normal: '', erhalt: 'Erhalt' } as const;

/** Editierbare Übungsliste für Plan- und Split-Tage. `edit` erhält einen Mutator auf die Liste. */
export function PlanExerciseList({
  items,
  edit,
  defaultRest = 120,
}: {
  items: PlanExercise[];
  edit: (fn: (list: PlanExercise[]) => void, undo?: string) => void;
  defaultRest?: number;
}) {
  const exMap = useExerciseMap();
  const [picker, setPicker] = useState<{ mode: 'add' } | { mode: 'swap'; id: string } | null>(null);

  return (
    <div>
      {items.length === 0 && <p className="px-4 py-3 text-sm text-muted">Noch keine Übungen.</p>}
      <ul className="divide-y divide-line">
        {items.map((pe, i) => {
          const def = exMap.get(pe.exerciseId);
          return (
            <li key={pe.id} className="px-4 py-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="truncate font-medium">{exerciseName(exMap, pe.exerciseId)}</span>
                    {pe.priority && pe.priority !== 'normal' && <Badge tone={pe.priority === 'fokus' ? 'accent' : 'neutral'}>{PRIO_LABEL[pe.priority]}</Badge>}
                  </div>
                  <div className="truncate text-xs text-muted">{def?.primary.map((m) => MUSCLE_LABEL[m]).join(', ')}</div>
                </div>
                <div className="flex shrink-0 items-center">
                  <IconButton icon={Repeat} label="Übung tauschen" className="h-8 w-8" onClick={() => setPicker({ mode: 'swap', id: pe.id })} />
                  <IconButton icon={ArrowUp} label="Nach oben" className="h-8 w-8" disabled={i === 0} onClick={() => edit((l) => void l.splice(i - 1, 0, l.splice(i, 1)[0]))} />
                  <IconButton icon={ArrowDown} label="Nach unten" className="h-8 w-8" disabled={i === items.length - 1} onClick={() => edit((l) => void l.splice(i + 1, 0, l.splice(i, 1)[0]))} />
                  <IconButton icon={Trash2} label="Entfernen" className="h-8 w-8 hover:text-danger" onClick={() => edit((l) => void l.splice(i, 1), 'Übung entfernt')} />
                </div>
              </div>
              <div className="mt-2 grid grid-cols-[1fr_1.7fr_1fr_1fr] gap-2">
                <Mini label="Sätze">
                  <NumInput value={pe.sets} min={1} max={10} decimals={0} onChange={(v) => v && edit((l) => void (l[i].sets = Math.round(v)))} inputClassName="h-9 text-center" />
                </Mini>
                <Mini label="Wdh">
                  <div className="flex items-center gap-1">
                    <NumInput value={pe.repMin} min={1} max={50} decimals={0} onChange={(v) => v && edit((l) => void (l[i].repMin = Math.min(Math.round(v), l[i].repMax)))} inputClassName="h-9 px-1 text-center" />
                    <span className="text-faint">–</span>
                    <NumInput value={pe.repMax} min={1} max={50} decimals={0} onChange={(v) => v && edit((l) => void (l[i].repMax = Math.max(Math.round(v), l[i].repMin)))} inputClassName="h-9 px-1 text-center" />
                  </div>
                </Mini>
                <Mini label="RIR">
                  <NumInput value={pe.rir} min={0} max={5} decimals={0} onChange={(v) => v !== undefined && edit((l) => void (l[i].rir = Math.round(v)))} inputClassName="h-9 text-center" />
                </Mini>
                <Mini label="Pause s">
                  <NumInput value={pe.restSec} min={15} max={600} decimals={0} onChange={(v) => v && edit((l) => void (l[i].restSec = Math.round(v)))} inputClassName="h-9 text-center" />
                </Mini>
              </div>
              {pe.note && <p className="mt-2 text-xs text-faint">{pe.note}</p>}
            </li>
          );
        })}
      </ul>
      <div className="border-t border-line p-2">
        <Button variant="ghost" size="sm" icon={Plus} onClick={() => setPicker({ mode: 'add' })}>
          Übung hinzufügen
        </Button>
      </div>
      <ExercisePicker
        open={picker !== null}
        title={picker?.mode === 'swap' ? 'Übung tauschen' : 'Übung hinzufügen'}
        onClose={() => setPicker(null)}
        onPick={(exerciseId) => {
          const p = picker;
          if (!p) return;
          if (p.mode === 'swap') {
            const cue = exMap.get(exerciseId)?.cue;
            edit((l) => {
              const x = l.find((e) => e.id === p.id);
              if (x) {
                x.exerciseId = exerciseId;
                x.note = cue;
              }
            });
          } else {
            const def = exMap.get(exerciseId);
            const compound = def?.mechanic === 'compound';
            edit((l) =>
              void l.push({
                id: uid('pe_'),
                exerciseId,
                sets: 3,
                repMin: compound ? 6 : 10,
                repMax: compound ? 10 : 15,
                rir: 2,
                restSec: compound ? Math.max(defaultRest, 150) : 90,
                note: def?.cue,
                priority: 'normal',
              }),
            );
          }
        }}
      />
    </div>
  );
}

function Mini({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] text-faint">{label}</span>
      {children}
    </label>
  );
}
