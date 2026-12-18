import { useMemo, useState } from 'react';
import { Check, ChevronLeft } from 'lucide-react';
import type { Experience, FocusArea, Goal, Weekday } from '../../types';
import { useStore } from '../../store/useStore';
import { useData } from '../../store/selectors';
import { goBack, navigate } from '../../lib/router';
import { FOCUS_AREAS, FOCUS_LABEL } from '../../lib/muscles';
import { generateBeginnerPlan, recommendSplit, BUILTIN_SPLITS } from '../../lib/calc/planner';
import { Button, Chip, Field, IconButton, PageHeader, Panel, Segmented } from '../../components/ui';
import { WeekdayPicker } from '../../components/WeekdayPicker';
import { PlanDaysSummary } from './PlansView';

const GOALS: { value: Goal; label: string }[] = [
  { value: 'muskelaufbau', label: 'Muskelaufbau' },
  { value: 'abnehmen', label: 'Abnehmen' },
  { value: 'fitness', label: 'Allgemeine Fitness' },
];

export function BeginnerWizard() {
  const profile = useData((d) => d.profile);
  const exercises = useData((d) => d.exercises);
  const savePlan = useStore((s) => s.savePlan);
  const [experience, setExperience] = useState<Experience>(profile?.experience === 'wiedereinsteiger' ? 'wiedereinsteiger' : 'anfaenger');
  const [goal, setGoal] = useState<Goal>(profile && GOALS.some((g) => g.value === profile.goal) ? profile.goal : 'muskelaufbau');
  const [focus, setFocus] = useState<FocusArea[]>([]);
  const [days, setDays] = useState<Weekday[]>(profile?.availableDays.length ? profile.availableDays : [0, 2, 4]);
  const [minutes, setMinutes] = useState<number>(profile?.sessionMinutes && [45, 60, 75, 90].includes(profile.sessionMinutes) ? profile.sessionMinutes : 60);

  const plan = useMemo(
    () => (days.length ? generateBeginnerPlan({ experience, goal, focusAreas: focus, availableDays: days, sessionMinutes: minutes, exercises }) : null),
    [experience, goal, focus, days, minutes, exercises],
  );
  const rec = recommendSplit(days.length, experience);
  const split = BUILTIN_SPLITS.find((s) => s.id === rec.splitId)!;

  const toggleFocus = (a: FocusArea) => setFocus(focus.includes(a) ? focus.filter((x) => x !== a) : [...focus, a]);

  return (
    <div>
      <PageHeader
        title="Anfänger-Fokus-Modus"
        subtitle="Ohne Vorwissen zum fertigen Plan. Alles lässt sich später anpassen."
        back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => goBack('plaene')} />}
      />
      <div className="space-y-5">
        <Field label="1. Erfahrung">
          <Segmented value={experience} onChange={setExperience} items={[{ value: 'anfaenger', label: 'Anfänger' }, { value: 'wiedereinsteiger', label: 'Wiedereinsteiger' }]} />
        </Field>
        <Field label="2. Ziel">
          <Segmented value={goal} onChange={setGoal} items={GOALS} />
        </Field>
        <Field label="3. Was willst du am meisten stärken?" hint={focus.length > 3 ? 'Mehr als 3 Bereiche verwässern die Priorisierung.' : 'Optional, bis zu 3 Bereiche empfohlen.'}>
          <div className="flex flex-wrap gap-1.5">
            {FOCUS_AREAS.map((a) => (
              <Chip key={a} active={focus.includes(a)} onClick={() => toggleFocus(a)}>
                {FOCUS_LABEL[a]}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="4. An welchen Tagen kannst du trainieren?" error={days.length === 0 ? 'Mindestens einen Tag wählen.' : null}>
          <WeekdayPicker value={days} onChange={setDays} />
        </Field>
        <Field label="5. Zeit pro Einheit">
          <Segmented value={minutes} onChange={setMinutes} items={[45, 60, 75, 90].map((v) => ({ value: v, label: `${v} min` }))} />
        </Field>
      </div>

      {plan && (
        <>
          <Panel title="Dein Plan" className="mt-6" pad={false}>
            <div className="border-b border-line px-4 py-3 text-sm text-muted">
              <span className="text-fg">{split.name}</span> – {rec.reason}
            </div>
            <PlanDaysSummary plan={plan} />
            <ul className="list-disc space-y-1 border-t border-line px-8 py-3 text-xs text-muted">
              {plan.rationale.slice(-3).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </Panel>
          <Button
            className="mt-4"
            variant="primary"
            size="lg"
            block
            icon={Check}
            onClick={() => {
              savePlan(plan, true);
              navigate(`plaene/plan/${plan.id}`);
            }}
          >
            Plan speichern & aktivieren
          </Button>
        </>
      )}
    </div>
  );
}
