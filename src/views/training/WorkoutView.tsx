import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronLeft, Dumbbell, MessageSquare, Pencil, Plus, Timer, Trash2, X } from 'lucide-react';
import type { SetEntry, WorkoutExercise, WorkoutSession } from '../../types';
import { useStore } from '../../store/useStore';
import { exerciseName, useData, useExerciseMap } from '../../store/selectors';
import { navigate } from '../../lib/router';
import { uid } from '../../lib/id';
import { fmt, fmtDuration } from '../../lib/format';
import { formatDateShort } from '../../lib/date';
import { MUSCLE_LABEL } from '../../lib/muscles';
import { detectPR, e1rm, exerciseBests, lastPerformance, suggestProgression, isWorkingSet, sessionVolume, type ExerciseBest } from '../../lib/calc/strength';
import { Badge, Button, ConfirmButton, Empty, IconButton, NumInput, Segmented, TextArea, TextInput, cx } from '../../components/ui';
import { ExercisePicker } from '../../components/ExercisePicker';
import { useNow } from '../../components/AppShell';
import { StartWorkoutPanel } from './StartWorkoutPanel';

export function WorkoutView() {
  const active = useData((d) => d.activeSession);
  if (!active) {
    return (
      <div>
        <div className="mb-4 flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Zurück" onClick={() => navigate('training')} />
          <h1 className="text-xl font-semibold">Training starten</h1>
        </div>
        <StartWorkoutPanel />
      </div>
    );
  }
  return <ActiveWorkout session={active} />;
}

function ActiveWorkout({ session }: { session: WorkoutSession }) {
  const mutate = useStore((s) => s.mutate);
  const finish = useStore((s) => s.finishWorkout);
  const discard = useStore((s) => s.discardWorkout);
  const sessions = useData((d) => d.sessions);
  const defaultRest = useData((d) => d.settings.defaultRestSec);
  const now = useNow();
  const [picker, setPicker] = useState(false);
  const [editName, setEditName] = useState(false);

  const update = (fn: (s: WorkoutSession) => void, undo?: string) =>
    mutate((d) => {
      if (d.activeSession) fn(d.activeSession);
    }, undo);

  const doneSets = session.exercises.reduce((a, e) => a + e.sets.filter(isWorkingSet).length, 0);
  const volume = sessionVolume(session);
  const elapsed = (now - Date.parse(session.startedAt)) / 1000;

  const onFinish = () => {
    const done = finish();
    if (done && done.exercises.length) navigate(`training/session/${done.id}`);
    else navigate('training');
  };

  const addExercise = (exerciseId: string) => {
    const last = lastPerformance(sessions, exerciseId);
    update((s) => {
      s.exercises.push({
        id: uid('we_'),
        exerciseId,
        restSec: defaultRest,
        sets: (last?.sets ?? [{ weightKg: 0, reps: 8 } as SetEntry]).slice(0, 3).map((p) => ({
          id: uid('set_'),
          weightKg: p.weightKg,
          reps: p.reps,
          done: false,
        })),
      });
    });
  };

  return (
    <div>
      <div className="sticky top-0 z-20 -mx-4 mb-4 border-b border-line bg-bg/95 px-4 pb-3 pt-1">
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Zurück (Training läuft weiter)" onClick={() => navigate('training')} />
          <div className="min-w-0 flex-1">
            {editName ? (
              <TextInput
                autoFocus
                value={session.name}
                onChange={(e) => update((s) => void (s.name = e.target.value))}
                onBlur={() => {
                  if (!session.name.trim()) update((s) => void (s.name = 'Training'));
                  setEditName(false);
                }}
                className="h-9"
              />
            ) : (
              <button type="button" onClick={() => setEditName(true)} className="flex max-w-full items-center gap-1.5 truncate text-left text-base font-semibold">
                <span className="truncate">{session.name}</span>
                <Pencil size={13} className="shrink-0 text-faint" />
              </button>
            )}
            <div className="text-xs text-muted">
              {fmtDuration(elapsed)} · {doneSets} Sätze · {fmt(volume, 0)} kg Volumen
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={onFinish} disabled={doneSets === 0} title={doneSets === 0 ? 'Mindestens einen Satz abhaken' : undefined}>
            Beenden
          </Button>
        </div>
      </div>

      {session.exercises.length === 0 && (
        <Empty icon={Dumbbell} title="Noch keine Übung" text="Füge die erste Übung hinzu, um Sätze zu loggen." />
      )}

      <div className="space-y-4">
        {session.exercises.map((we, idx) => (
          <ExerciseCard
            key={we.id}
            we={we}
            index={idx}
            count={session.exercises.length}
            sessions={sessions}
            update={update}
          />
        ))}
      </div>

      <Button className="mt-4" icon={Plus} block size="lg" onClick={() => setPicker(true)}>
        Übung hinzufügen
      </Button>

      <div className="mt-6">
        <label className="mb-1.5 block text-xs font-medium text-muted">Notiz zum Training</label>
        <TextArea value={session.note ?? ''} onChange={(e) => update((s) => void (s.note = e.target.value))} placeholder="Schlaf, Energie, Auffälligkeiten" />
      </div>

      <div className="mt-6 flex justify-between gap-2 border-t border-line pt-4">
        <ConfirmButton
          icon={X}
          confirmLabel="Training wirklich verwerfen?"
          onConfirm={() => {
            discard();
            navigate('training');
          }}
        >
          Verwerfen
        </ConfirmButton>
        <Button variant="primary" onClick={onFinish} disabled={doneSets === 0}>
          Training beenden
        </Button>
      </div>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={addExercise} />
    </div>
  );
}

function ExerciseCard({
  we,
  index,
  count,
  sessions,
  update,
}: {
  we: WorkoutExercise;
  index: number;
  count: number;
  sessions: WorkoutSession[];
  update: (fn: (s: WorkoutSession) => void, undo?: string) => void;
}) {
  const exMap = useExerciseMap();
  const startRest = useStore((s) => s.startRest);
  const def = exMap.get(we.exerciseId);
  const [editing, setEditing] = useState(false);
  const [showNote, setShowNote] = useState(Boolean(we.note));
  const [showRest, setShowRest] = useState(false);

  const last = useMemo(() => lastPerformance(sessions, we.exerciseId), [sessions, we.exerciseId]);
  const bests = useMemo(() => exerciseBests(sessions, we.exerciseId), [sessions, we.exerciseId]);
  const suggestion = we.target ? suggestProgression(last?.sets, we.target.repMax) : null;

  // PRs innerhalb der Einheit fortlaufend bewerten
  const prBySet = useMemo(() => {
    const running: ExerciseBest = { ...bests, repsAtWeight: { ...bests.repsAtWeight } };
    const out: Record<string, string[]> = {};
    for (const s of we.sets) {
      const kinds = detectPR(s, running);
      if (kinds.length) out[s.id] = kinds;
      if (isWorkingSet(s) && running.e1rm > 0) {
        running.e1rm = Math.max(running.e1rm, e1rm(s.weightKg, s.reps, s.rir));
        running.weightKg = Math.max(running.weightKg, s.weightKg);
        running.repsAtWeight[String(s.weightKg)] = Math.max(running.repsAtWeight[String(s.weightKg)] ?? 0, s.reps);
      }
    }
    return out;
  }, [we.sets, bests]);

  const patch = (fn: (e: WorkoutExercise) => void, undo?: string) =>
    update((s) => {
      const e = s.exercises.find((x) => x.id === we.id);
      if (e) fn(e);
    }, undo);

  const toggleDone = (setId: string) => {
    const set = we.sets.find((s) => s.id === setId);
    if (!set) return;
    const willBeDone = !set.done;
    patch((e) => {
      const s = e.sets.find((x) => x.id === setId)!;
      s.done = willBeDone;
    });
    if (willBeDone && !set.warmup) startRest(we.restSec);
  };

  const addSet = () =>
    patch((e) => {
      const prev = e.sets.at(-1);
      e.sets.push({ id: uid('set_'), weightKg: prev?.weightKg ?? 0, reps: prev?.reps ?? 8, rir: prev?.rir, done: false });
    });

  return (
    <section className="overflow-hidden rounded-[10px] border border-line bg-surface">
      <div className="flex items-start gap-2 px-3 pb-2 pt-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{exerciseName(exMap, we.exerciseId)}</h2>
          <p className="truncate text-xs text-muted">
            {def?.primary.map((m) => MUSCLE_LABEL[m]).join(', ')}
            {we.target && ` · Ziel ${we.target.sets} × ${we.target.repMin}–${we.target.repMax}, RIR ${we.target.rir}`}
          </p>
        </div>
        <IconButton icon={Timer} label="Pausenzeit" active={showRest} onClick={() => setShowRest(!showRest)} className="h-9 w-9" />
        <IconButton icon={MessageSquare} label="Notiz" active={showNote} onClick={() => setShowNote(!showNote)} className="h-9 w-9" />
        <IconButton icon={Pencil} label="Bearbeiten" active={editing} onClick={() => setEditing(!editing)} className="h-9 w-9" />
      </div>

      {(last || suggestion) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pb-2 text-xs text-muted">
          {last && (
            <span>
              Letztes Mal ({formatDateShort(last.date)}): {last.sets.map((s) => `${fmt(s.weightKg, 2)}×${s.reps}`).join(', ')}
            </span>
          )}
          {suggestion && (
            <button
              type="button"
              onClick={() =>
                patch((e) => {
                  for (const s of e.sets) if (!s.done && !s.warmup) {
                    s.weightKg = suggestion.weightKg;
                    s.reps = suggestion.reps;
                  }
                })
              }
              className="rounded-[4px] bg-accent-soft px-1.5 py-0.5 text-accent"
            >
              Vorschlag {fmt(suggestion.weightKg, 2)} kg × {suggestion.reps} übernehmen
            </button>
          )}
        </div>
      )}

      {showRest && (
        <div className="flex items-center gap-2 border-t border-line px-3 py-2">
          <span className="text-xs text-muted">Pause</span>
          <Segmented
            size="sm"
            value={we.restSec}
            onChange={(v) => patch((e) => void (e.restSec = v))}
            items={[60, 90, 120, 150, 180, 240].map((v) => ({ value: v, label: fmtDuration(v) }))}
          />
        </div>
      )}
      {showNote && (
        <div className="border-t border-line px-3 py-2">
          <TextInput value={we.note ?? ''} onChange={(e) => patch((x) => void (x.note = e.target.value))} placeholder="Notiz zur Übung (Sitzposition, Griff …)" className="h-10" />
        </div>
      )}

      <table className="w-full border-t border-line text-sm">
        <thead>
          <tr className="text-[11px] uppercase tracking-wide text-faint">
            <th className="w-12 py-1.5 pl-3 text-left font-medium">Satz</th>
            <th className="py-1.5 pl-1 text-left font-medium">Vorher</th>
            <th className="w-[72px] py-1.5 text-center font-medium">kg</th>
            <th className="w-[56px] py-1.5 text-center font-medium">Wdh</th>
            <th className="w-[48px] py-1.5 text-center font-medium">RIR</th>
            <th className="w-[52px] py-1.5 pr-2 text-center font-medium">{editing ? '' : <Check size={13} className="mx-auto" />}</th>
          </tr>
        </thead>
        <tbody>
          {we.sets.map((s, i) => {
            const prev = last?.sets[i];
            const pr = prBySet[s.id];
            const workingIndex = we.sets.slice(0, i + 1).filter((x) => !x.warmup).length;
            return (
              <tr key={s.id} className={cx('border-t border-line/60', s.done && 'bg-accent-soft/40')}>
                <td className="py-1 pl-3">
                  <button
                    type="button"
                    title="Tippen: Aufwärmsatz umschalten"
                    onClick={() => patch((e) => void (e.sets[i].warmup = !e.sets[i].warmup))}
                    className={cx('h-9 w-7 text-left text-sm font-medium', s.warmup ? 'text-muted' : 'text-fg')}
                  >
                    {s.warmup ? 'W' : workingIndex}
                  </button>
                </td>
                <td className="py-1 pl-1 text-xs text-muted">
                  {prev ? (
                    <button
                      type="button"
                      className="h-9 text-left hover:text-fg"
                      onClick={() =>
                        patch((e) => {
                          e.sets[i].weightKg = prev.weightKg;
                          e.sets[i].reps = prev.reps;
                        })
                      }
                    >
                      {fmt(prev.weightKg, 2)}×{prev.reps}
                    </button>
                  ) : (
                    <span>–</span>
                  )}
                  {pr && (
                    <span className="ml-1 align-middle">
                      <Badge tone="accent">PR</Badge>
                    </span>
                  )}
                </td>
                <td className="px-1 py-1">
                  <NumInput
                    ariaLabel={`Satz ${i + 1} Gewicht`}
                    value={s.weightKg}
                    min={0}
                    max={1000}
                    decimals={2}
                    onChange={(v) => patch((e) => void (e.sets[i].weightKg = v ?? 0))}
                    inputClassName="h-10 px-1 text-center"
                  />
                </td>
                <td className="px-1 py-1">
                  <NumInput
                    ariaLabel={`Satz ${i + 1} Wiederholungen`}
                    value={s.reps}
                    min={0}
                    max={100}
                    decimals={0}
                    onChange={(v) => patch((e) => void (e.sets[i].reps = Math.round(v ?? 0)))}
                    inputClassName="h-10 px-1 text-center"
                  />
                </td>
                <td className="px-1 py-1">
                  <NumInput
                    ariaLabel={`Satz ${i + 1} RIR`}
                    value={s.rir}
                    min={0}
                    max={10}
                    decimals={0}
                    allowEmpty
                    placeholder="–"
                    onChange={(v) => patch((e) => void (e.sets[i].rir = v === undefined ? undefined : Math.round(v)))}
                    inputClassName="h-10 px-1 text-center"
                  />
                </td>
                <td className="py-1 pr-2 text-center">
                  {editing ? (
                    <button
                      type="button"
                      aria-label="Satz löschen"
                      onClick={() => patch((e) => void e.sets.splice(i, 1), 'Satz gelöscht')}
                      className="mx-auto flex h-11 w-11 items-center justify-center rounded-[6px] text-danger hover:bg-danger-soft"
                    >
                      <Trash2 size={16} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={s.done ? 'Satz offen' : 'Satz abhaken'}
                      aria-pressed={s.done}
                      onClick={() => toggleDone(s.id)}
                      className={cx(
                        'mx-auto flex h-11 w-11 items-center justify-center rounded-[6px] border transition-colors',
                        s.done ? 'border-accent bg-accent text-bg' : 'border-line bg-bg text-faint hover:text-fg',
                      )}
                    >
                      <Check size={18} strokeWidth={2.25} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="flex items-center gap-1 border-t border-line p-2">
        <Button variant="ghost" size="sm" icon={Plus} onClick={addSet}>
          Satz hinzufügen
        </Button>
        {editing && (
          <div className="ml-auto flex items-center gap-1">
            <IconButton icon={ArrowUp} label="Nach oben" disabled={index === 0} onClick={() => update((s) => void s.exercises.splice(index - 1, 0, s.exercises.splice(index, 1)[0]))} />
            <IconButton icon={ArrowDown} label="Nach unten" disabled={index === count - 1} onClick={() => update((s) => void s.exercises.splice(index + 1, 0, s.exercises.splice(index, 1)[0]))} />
            <Button variant="danger" size="sm" icon={Trash2} onClick={() => update((s) => void s.exercises.splice(index, 1), 'Übung entfernt')}>
              Übung
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
