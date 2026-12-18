import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, Layers, ListChecks, Play, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react';
import type { MuscleGroup, PlanDay, SplitTemplate, TrainingPlan, Weekday } from '../../types';
import { useStore } from '../../store/useStore';
import { useData, useExerciseMap } from '../../store/selectors';
import { goBack, navigate } from '../../lib/router';
import { uid } from '../../lib/id';
import { fmt } from '../../lib/format';
import { WEEKDAYS_SHORT } from '../../lib/date';
import { MUSCLES, MUSCLE_LABEL, WEEKLY_SET_TARGET } from '../../lib/muscles';
import { BUILTIN_SPLITS, estimateDayMinutes, planWeeklySets } from '../../lib/calc/planner';
import { GOAL_LABEL } from '../../lib/calc/nutrition';
import { Badge, Button, Chip, ConfirmButton, Empty, IconButton, PageHeader, Panel, SectionLabel, Select, TextInput, cx } from '../../components/ui';
import { PlanExerciseList } from './PlanExerciseList';
import { BeginnerWizard } from './BeginnerWizard';
import { GeneratorView } from './GeneratorView';

export function PlansView({ path }: { path: string[] }) {
  const [a, b] = path;
  if (a === 'plan' && b) return <PlanEditor id={b} />;
  if (a === 'neu' && b === 'anfaenger') return <BeginnerWizard />;
  if (a === 'neu' && b === 'generator') return <GeneratorView />;
  if (a === 'splits' && b) return <SplitEditor id={b} />;
  if (a === 'splits') return <SplitList />;
  return <PlansOverview />;
}

function PlansOverview() {
  const plans = useData((d) => d.plans);
  const activeId = useData((d) => d.activePlanId);
  const splits = useData((d) => d.splits);
  const mutate = useStore((s) => s.mutate);
  const active = plans.find((p) => p.id === activeId);
  const others = plans.filter((p) => p.id !== activeId);

  return (
    <div>
      <PageHeader title="Pläne" />

      {active ? (
        <Panel
          title={
            <span className="flex items-center gap-2">
              {active.name} <Badge tone="accent">Aktiv</Badge>
            </span>
          }
          action={
            <a href={`#/plaene/plan/${active.id}`} className="text-sm text-muted hover:text-fg">
              Bearbeiten
            </a>
          }
          pad={false}
        >
          <PlanDaysSummary plan={active} />
        </Panel>
      ) : (
        <Empty icon={ListChecks} title="Kein aktiver Plan" text="Erstelle einen Plan mit dem Anfänger-Modus oder dem Generator." />
      )}

      <SectionLabel>Neuer Plan</SectionLabel>
      <div className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
        <NewOption
          href="#/plaene/neu/anfaenger"
          icon={Sparkles}
          title="Anfänger-Fokus-Modus"
          text="Ohne Split-Vorwissen: Erfahrung, Ziel und Fokus-Bereiche wählen – fertiger Plan."
        />
        <NewOption
          href="#/plaene/neu/generator"
          icon={Wand2}
          title="Plan-Generator"
          text="Split wählen, Stärken/Schwächen priorisieren, auf Trainingstage verteilen."
        />
        <NewOption href="#/plaene/splits" icon={Layers} title="Splits & eigener Split-Editor" text={`${BUILTIN_SPLITS.length} Vorlagen · ${splits.length} eigene`} />
      </div>

      {others.length > 0 && (
        <>
          <SectionLabel>Weitere Pläne</SectionLabel>
          <ul className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
            {others.map((p) => (
              <li key={p.id} className="flex items-center gap-2 px-4 py-2.5">
                <a href={`#/plaene/plan/${p.id}`} className="min-w-0 flex-1">
                  <div className="truncate text-sm">{p.name}</div>
                  <div className="text-xs text-muted">
                    {p.days.length} Tage · {GOAL_LABEL[p.goal]}
                  </div>
                </a>
                <Button size="sm" icon={Check} onClick={() => mutate((d) => void (d.activePlanId = p.id))}>
                  Aktivieren
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function NewOption({ href, icon: Icon, title, text }: { href: string; icon: typeof Sparkles; title: string; text: string }) {
  return (
    <a href={href} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-elevated">
      <Icon size={18} strokeWidth={1.75} className="shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-xs text-muted">{text}</div>
      </div>
      <ChevronRight size={16} className="text-faint" />
    </a>
  );
}

export function PlanDaysSummary({ plan }: { plan: TrainingPlan }) {
  const exMap = useExerciseMap();
  return (
    <ul className="divide-y divide-line">
      {plan.days.map((d) => (
        <li key={d.id} className="flex gap-3 px-4 py-2.5">
          <span className="w-7 shrink-0 pt-0.5 text-xs text-muted">{d.weekday !== null ? WEEKDAYS_SHORT[d.weekday] : '–'}</span>
          <div className="min-w-0 flex-1">
            <div className="flex justify-between gap-2 text-sm">
              <span className="truncate">{d.name}</span>
              <span className="shrink-0 text-xs text-muted">ca. {estimateDayMinutes(d.exercises)} min</span>
            </div>
            <div className="mt-0.5 text-xs leading-relaxed text-muted">
              {d.exercises.map((e) => `${exMap.get(e.exerciseId)?.name ?? '?'} ${e.sets}×${e.repMin}–${e.repMax}`).join(' · ') || 'Keine Übungen'}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function WeeklyVolumeSummary({ plan }: { plan: TrainingPlan }) {
  const exercises = useData((d) => d.exercises);
  const sets = useMemo(() => planWeeklySets(plan, exercises), [plan, exercises]);
  const list = MUSCLES.filter((m) => (sets[m] ?? 0) > 0 || WEEKLY_SET_TARGET[m][0] > 2);
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3">
      {list.map((m) => {
        const v = sets[m] ?? 0;
        const [lo, hi] = WEEKLY_SET_TARGET[m];
        return (
          <div key={m} className="flex justify-between text-xs">
            <span className="text-muted">{MUSCLE_LABEL[m]}</span>
            <span className={cx(v < lo ? 'text-accent' : 'text-fg')} title={`Richtwert ${lo}–${hi}`}>
              {fmt(v)} <span className="text-faint">/ {lo}–{hi}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- Plan-Editor ----------------

function PlanEditor({ id }: { id: string }) {
  const plan = useData((d) => d.plans.find((p) => p.id === id));
  const activeId = useData((d) => d.activePlanId);
  const activeSession = useData((d) => d.activeSession);
  const defaultRest = useData((d) => d.settings.defaultRestSec);
  const mutate = useStore((s) => s.mutate);
  const startWorkout = useStore((s) => s.startWorkout);
  const [showWhy, setShowWhy] = useState(false);

  if (!plan) {
    return (
      <div>
        <PageHeader title="Plan" back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => navigate('plaene')} />} />
        <Empty icon={ListChecks} title="Plan nicht gefunden" />
      </div>
    );
  }

  const edit = (fn: (p: TrainingPlan) => void, undo?: string) =>
    mutate((d) => {
      const p = d.plans.find((x) => x.id === id);
      if (p) fn(p);
    }, undo);
  const editDay = (dayId: string, fn: (day: PlanDay) => void, undo?: string) =>
    edit((p) => {
      const day = p.days.find((x) => x.id === dayId);
      if (day) fn(day);
    }, undo);

  return (
    <div>
      <PageHeader
        title="Plan bearbeiten"
        back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => goBack('plaene')} />}
        actions={
          plan.id === activeId ? (
            <Badge tone="accent">Aktiv</Badge>
          ) : (
            <Button size="sm" variant="primary" icon={Check} onClick={() => mutate((d) => void (d.activePlanId = id))}>
              Aktivieren
            </Button>
          )
        }
      />

      <div className="space-y-3">
        <TextInput value={plan.name} onChange={(e) => edit((p) => void (p.name = e.target.value))} aria-label="Planname" className="text-base font-medium" />

        {plan.rationale.length > 0 && (
          <div className="rounded-[10px] border border-line bg-surface">
            <button type="button" onClick={() => setShowWhy(!showWhy)} className="flex h-11 w-full items-center justify-between px-4 text-sm">
              <span>Warum dieser Plan?</span>
              <ChevronRight size={16} className={cx('text-faint transition-transform', showWhy && 'rotate-90')} />
            </button>
            {showWhy && (
              <ul className="list-disc space-y-1 border-t border-line px-8 py-3 text-sm text-muted">
                {plan.rationale.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <Panel title="Wöchentliche Sätze (Plan)">
          <WeeklyVolumeSummary plan={plan} />
        </Panel>
      </div>

      <div className="mt-4 space-y-4">
        {plan.days.map((day) => (
          <Panel
            key={day.id}
            pad={false}
            title={
              <div className="flex items-center gap-2">
                <Select<number>
                  value={day.weekday ?? -1}
                  onChange={(v) => editDay(day.id, (d) => void (d.weekday = v < 0 ? null : (v as Weekday)))}
                  options={[{ value: -1, label: 'Frei' }, ...WEEKDAYS_SHORT.map((w, i) => ({ value: i, label: w }))]}
                  className="h-9 w-[76px]"
                />
                <TextInput value={day.name} onChange={(e) => editDay(day.id, (d) => void (d.name = e.target.value))} className="h-9 min-w-0" aria-label="Name des Tages" />
              </div>
            }
            action={
              <div className="flex items-center gap-1">
                <span className="hidden text-xs text-muted sm:inline">ca. {estimateDayMinutes(day.exercises)} min</span>
                <IconButton
                  icon={Play}
                  label="Diesen Tag starten"
                  disabled={Boolean(activeSession) || day.exercises.length === 0}
                  onClick={() => {
                    startWorkout({ planId: plan.id, dayId: day.id });
                    navigate('workout');
                  }}
                />
              </div>
            }
          >
            <PlanExerciseList
              items={day.exercises}
              defaultRest={defaultRest}
              edit={(fn, undo) => editDay(day.id, (d) => fn(d.exercises), undo)}
            />
            <div className="flex justify-end border-t border-line p-2">
              <ConfirmButton size="sm" icon={Trash2} confirmLabel="Tag wirklich entfernen?" onConfirm={() => edit((p) => void (p.days = p.days.filter((d) => d.id !== day.id)), 'Trainingstag entfernt')}>
                Tag entfernen
              </ConfirmButton>
            </div>
          </Panel>
        ))}
      </div>

      <Button
        className="mt-4"
        block
        icon={Plus}
        onClick={() =>
          edit((p) =>
            void p.days.push({ id: uid('pd_'), name: `Tag ${p.days.length + 1}`, weekday: null, muscles: [], exercises: [] }),
          )
        }
      >
        Trainingstag hinzufügen
      </Button>

      <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-line pt-4">
        <ConfirmButton
          icon={Trash2}
          confirmLabel="Plan wirklich löschen?"
          onConfirm={() => {
            mutate((d) => {
              d.plans = d.plans.filter((p) => p.id !== id);
              if (d.activePlanId === id) d.activePlanId = d.plans[0]?.id ?? null;
            }, 'Plan gelöscht');
            navigate('plaene');
          }}
        >
          Plan löschen
        </ConfirmButton>
        <Button
          icon={Copy}
          onClick={() => {
            const copy: TrainingPlan = {
              ...structuredClone(plan),
              id: uid('plan_'),
              name: `${plan.name} (Kopie)`,
              createdAt: new Date().toISOString(),
            };
            copy.days = copy.days.map((d) => ({ ...d, id: uid('pd_'), exercises: d.exercises.map((e) => ({ ...e, id: uid('pe_') })) }));
            mutate((d) => void d.plans.push(copy));
            navigate(`plaene/plan/${copy.id}`);
          }}
        >
          Duplizieren
        </Button>
      </div>
    </div>
  );
}

// ---------------- Splits ----------------

function SplitList() {
  const custom = useData((d) => d.splits);
  const mutate = useStore((s) => s.mutate);

  const createFrom = (src?: SplitTemplate) => {
    const id = uid('split_');
    const split: SplitTemplate = src
      ? {
          ...structuredClone(src),
          id,
          name: `${src.name} (eigene)`,
          builtIn: false,
          days: src.days.map((d) => ({ ...structuredClone(d), id: uid('sd_') })),
        }
      : { id, name: 'Mein Split', description: '', builtIn: false, days: [{ id: uid('sd_'), name: 'Tag 1', muscles: [], exercises: [] }] };
    mutate((d) => void d.splits.push(split));
    navigate(`plaene/splits/${id}`);
  };

  return (
    <div>
      <PageHeader
        title="Splits"
        subtitle="Ein Split legt fest, welche Muskelgruppen an welchem Trainingstag dran sind."
        back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => goBack('plaene')} />}
        actions={
          <Button size="sm" variant="primary" icon={Plus} onClick={() => createFrom()}>
            Eigener Split
          </Button>
        }
      />
      {custom.length > 0 && (
        <>
          <SectionLabel>Eigene Splits</SectionLabel>
          <ul className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
            {custom.map((s) => (
              <li key={s.id}>
                <a href={`#/plaene/splits/${s.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-elevated">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm">{s.name}</div>
                    <div className="truncate text-xs text-muted">{s.days.map((d) => d.name).join(' · ')}</div>
                  </div>
                  <ChevronRight size={16} className="text-faint" />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      <SectionLabel>Vorlagen</SectionLabel>
      <ul className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
        {BUILTIN_SPLITS.map((s) => (
          <li key={s.id} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">{s.name}</div>
                <div className="mt-0.5 text-xs text-muted">{s.description}</div>
                <div className="mt-1.5 text-xs text-faint">
                  {s.days.map((d) => `${d.name}: ${d.muscles.map((m) => MUSCLE_LABEL[m]).join(', ')}`).join(' — ')}
                </div>
              </div>
              <Button size="sm" icon={Copy} onClick={() => createFrom(s)}>
                Anpassen
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SplitEditor({ id }: { id: string }) {
  const split = useData((d) => d.splits.find((s) => s.id === id));
  const mutate = useStore((s) => s.mutate);
  if (!split) {
    return (
      <div>
        <PageHeader title="Split" back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => navigate('plaene/splits')} />} />
        <Empty icon={Layers} title="Split nicht gefunden" />
      </div>
    );
  }
  const edit = (fn: (s: SplitTemplate) => void, undo?: string) =>
    mutate((d) => {
      const s = d.splits.find((x) => x.id === id);
      if (s) fn(s);
    }, undo);
  const toggleMuscle = (dayIdx: number, m: MuscleGroup) =>
    edit((s) => {
      const day = s.days[dayIdx];
      day.muscles = day.muscles.includes(m) ? day.muscles.filter((x) => x !== m) : [...day.muscles, m];
    });

  return (
    <div>
      <PageHeader
        title="Split bearbeiten"
        back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => goBack('plaene/splits')} />}
        actions={
          <Button size="sm" variant="primary" icon={Wand2} onClick={() => navigate(`plaene/neu/generator?split=${id}`)}>
            Plan erzeugen
          </Button>
        }
      />
      <div className="space-y-3">
        <TextInput value={split.name} onChange={(e) => edit((s) => void (s.name = e.target.value))} aria-label="Name des Splits" />
        <TextInput value={split.description} onChange={(e) => edit((s) => void (s.description = e.target.value))} placeholder="Beschreibung (optional)" />
      </div>

      <div className="mt-4 space-y-4">
        {split.days.map((day, di) => (
          <Panel
            key={day.id}
            pad={false}
            title={<TextInput value={day.name} onChange={(e) => edit((s) => void (s.days[di].name = e.target.value))} className="h-9" aria-label="Name des Tages" />}
            action={
              <IconButton
                icon={Trash2}
                label="Tag löschen"
                disabled={split.days.length <= 1}
                onClick={() => edit((s) => void s.days.splice(di, 1), 'Tag gelöscht')}
              />
            }
          >
            <div className="p-4">
              <div className="mb-2 text-xs text-muted">Muskelgruppen</div>
              <div className="flex flex-wrap gap-1.5">
                {MUSCLES.map((m) => (
                  <Chip key={m} active={day.muscles.includes(m)} onClick={() => toggleMuscle(di, m)}>
                    {MUSCLE_LABEL[m]}
                  </Chip>
                ))}
              </div>
            </div>
            <div className="border-t border-line px-4 pt-3 text-xs text-muted">Feste Übungen (optional – der Generator ergänzt den Rest)</div>
            <PlanExerciseList items={day.exercises} edit={(fn, undo) => edit((s) => fn(s.days[di].exercises), undo)} />
          </Panel>
        ))}
      </div>
      <Button
        className="mt-4"
        block
        icon={Plus}
        onClick={() => edit((s) => void s.days.push({ id: uid('sd_'), name: `Tag ${s.days.length + 1}`, muscles: [], exercises: [] }))}
      >
        Tag hinzufügen
      </Button>
      <div className="mt-6 border-t border-line pt-4">
        <ConfirmButton
          icon={Trash2}
          confirmLabel="Split wirklich löschen?"
          onConfirm={() => {
            mutate((d) => void (d.splits = d.splits.filter((s) => s.id !== id)), 'Split gelöscht');
            navigate('plaene/splits');
          }}
        >
          Split löschen
        </ConfirmButton>
      </div>
    </div>
  );
}
