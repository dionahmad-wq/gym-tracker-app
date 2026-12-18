import { useMemo, useState } from 'react';
import { Check, ChevronLeft, Save } from 'lucide-react';
import type { Experience, Goal, MuscleGroup, Weekday } from '../../types';
import { useStore } from '../../store/useStore';
import { useData, useReport } from '../../store/selectors';
import { goBack, navigate, useQueryParam } from '../../lib/router';
import { INDIRECT_ONLY, MUSCLES, MUSCLE_LABEL } from '../../lib/muscles';
import { BUILTIN_SPLITS, generatePlan } from '../../lib/calc/planner';
import { strengthsAndWeaknesses } from '../../lib/calc/analysis';
import { GOAL_LABEL } from '../../lib/calc/nutrition';
import { Button, Chip, Field, IconButton, PageHeader, Panel, Select, cx } from '../../components/ui';
import { WeekdayPicker } from '../../components/WeekdayPicker';
import { PlanDaysSummary, WeeklyVolumeSummary } from './PlansView';

export function GeneratorView() {
  const profile = useData((d) => d.profile);
  const customSplits = useData((d) => d.splits);
  const exercises = useData((d) => d.exercises);
  const savePlan = useStore((s) => s.savePlan);
  const report = useReport();
  const splitParam = useQueryParam('split');
  const allSplits = useMemo(() => [...customSplits, ...BUILTIN_SPLITS], [customSplits]);

  const { weaknesses, strengths } = useMemo(() => strengthsAndWeaknesses(report), [report]);
  const [splitId, setSplitId] = useState<string>(splitParam && allSplits.some((s) => s.id === splitParam) ? splitParam : 'split_okuk');
  const [days, setDays] = useState<Weekday[]>(profile?.availableDays.length ? profile.availableDays : [0, 2, 4, 5]);
  const [goal, setGoal] = useState<Goal>(profile?.goal ?? 'muskelaufbau');
  const [experience, setExperience] = useState<Experience>(profile?.experience ?? 'fortgeschritten');
  const [minutes, setMinutes] = useState(profile?.sessionMinutes ?? 75);
  const [focus, setFocus] = useState<MuscleGroup[]>(weaknesses.map((w) => w.muscle).filter((m) => !INDIRECT_ONLY.includes(m)).slice(0, 4));
  const [maintain, setMaintain] = useState<MuscleGroup[]>(strengths.map((s) => s.muscle).filter((m) => !INDIRECT_ONLY.includes(m)).slice(0, 4));

  const split = allSplits.find((s) => s.id === splitId) ?? BUILTIN_SPLITS[0];
  const plan = useMemo(
    () =>
      days.length
        ? generatePlan({ split, weekdays: days, goal, experience, sessionMinutes: minutes, focus, maintain, exercises })
        : null,
    [split, days, goal, experience, minutes, focus, maintain, exercises],
  );

  const toggle = (m: MuscleGroup, list: MuscleGroup[], set: (v: MuscleGroup[]) => void, other: MuscleGroup[], setOther: (v: MuscleGroup[]) => void) => {
    if (list.includes(m)) set(list.filter((x) => x !== m));
    else {
      set([...list, m]);
      setOther(other.filter((x) => x !== m));
    }
  };

  const save = (activate: boolean) => {
    if (!plan) return;
    savePlan(plan, activate);
    navigate(`plaene/plan/${plan.id}`);
  };

  return (
    <div>
      <PageHeader title="Plan-Generator" back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => goBack('plaene')} />} />

      <div className="space-y-5">
        <Field label="Split">
          <div className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
            {allSplits.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSplitId(s.id)}
                className={cx('flex w-full items-start gap-3 px-4 py-2.5 text-left', s.id === splitId ? 'bg-elevated' : 'hover:bg-elevated')}
              >
                <span className={cx('mt-1 h-3.5 w-3.5 shrink-0 rounded-full border', s.id === splitId ? 'border-accent bg-accent' : 'border-faint')} />
                <span className="min-w-0">
                  <span className="block text-sm">
                    {s.name}
                    {!s.builtIn && <span className="ml-2 text-xs text-muted">eigener</span>}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {s.days.length} Tagestypen: {s.days.map((d) => d.name).join(', ')}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </Field>

        <Field label="Trainingstage" error={days.length === 0 ? 'Mindestens einen Tag wählen.' : null} hint={`${split.days.length} Tagestypen werden reihum auf ${days.length} Tage verteilt.`}>
          <WeekdayPicker value={days} onChange={setDays} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Ziel">
            <Select value={goal} onChange={setGoal} options={(Object.keys(GOAL_LABEL) as Goal[]).map((g) => ({ value: g, label: GOAL_LABEL[g] }))} />
          </Field>
          <Field label="Erfahrung">
            <Select
              value={experience}
              onChange={setExperience}
              options={[
                { value: 'anfaenger', label: 'Anfänger' },
                { value: 'wiedereinsteiger', label: 'Wiedereinsteiger' },
                { value: 'fortgeschritten', label: 'Fortgeschritten' },
              ]}
            />
          </Field>
          <Field label="Zeit pro Einheit">
            <Select value={minutes} onChange={setMinutes} options={[45, 60, 75, 90, 105, 120].map((v) => ({ value: v, label: `${v} min` }))} />
          </Field>
        </div>

        <Field label="Priorisieren (Schwächen / Fokus)" hint="Vorausgewählt aus der Stärken-/Schwächen-Analyse.">
          <div className="flex flex-wrap gap-1.5">
            {MUSCLES.map((m) => (
              <Chip key={m} active={focus.includes(m)} onClick={() => toggle(m, focus, setFocus, maintain, setMaintain)}>
                {MUSCLE_LABEL[m]}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Erhalten (Stärken – weniger Volumen)">
          <div className="flex flex-wrap gap-1.5">
            {MUSCLES.map((m) => (
              <Chip key={m} active={maintain.includes(m)} onClick={() => toggle(m, maintain, setMaintain, focus, setFocus)}>
                {MUSCLE_LABEL[m]}
              </Chip>
            ))}
          </div>
        </Field>
      </div>

      {plan && (
        <>
          <Panel title="Vorschau" className="mt-6" pad={false}>
            <PlanDaysSummary plan={plan} />
          </Panel>
          <Panel title="Wöchentliche Sätze" className="mt-4">
            <WeeklyVolumeSummary plan={plan} />
          </Panel>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button icon={Save} onClick={() => save(false)}>
              Speichern
            </Button>
            <Button variant="primary" icon={Check} onClick={() => save(true)}>
              Speichern & aktivieren
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
