import { Play, Plus } from 'lucide-react';
import { useStore } from '../../store/useStore';
import { useData } from '../../store/selectors';
import { navigate } from '../../lib/router';
import { WEEKDAYS_SHORT, today, weekdayOf } from '../../lib/date';
import { estimateDayMinutes } from '../../lib/calc/planner';
import type { PlanDay, TrainingPlan } from '../../types';
import { Badge, Button, cx } from '../../components/ui';

/** Nächster geplanter Trainingstag ab heute (inkl. heute). */
export function nextPlanDay(plan: TrainingPlan | undefined, ref = today()): { day: PlanDay; inDays: number } | null {
  if (!plan || plan.days.length === 0) return null;
  const wd = weekdayOf(ref);
  let best: { day: PlanDay; inDays: number } | null = null;
  for (const d of plan.days) {
    if (d.weekday === null) continue;
    const inDays = (d.weekday - wd + 7) % 7;
    if (!best || inDays < best.inDays) best = { day: d, inDays };
  }
  return best ?? { day: plan.days[0], inDays: 0 };
}

export function StartWorkoutPanel() {
  const start = useStore((s) => s.startWorkout);
  const active = useData((d) => d.activeSession);
  const plan = useData((d) => d.plans.find((p) => p.id === d.activePlanId));
  const next = nextPlanDay(plan);

  const go = (dayId?: string) => {
    if (!active) start(plan && dayId ? { planId: plan.id, dayId } : undefined);
    navigate('workout');
  };

  return (
    <div className="space-y-3">
      {plan ? (
        <div className="overflow-hidden rounded-[10px] border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="text-sm font-medium">{plan.name}</span>
            <a href={`#/plaene/plan/${plan.id}`} className="text-xs text-muted hover:text-fg">Plan ansehen</a>
          </div>
          <ul className="divide-y divide-line">
            {plan.days.map((d) => {
              const isNext = next?.day.id === d.id;
              return (
                <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className={cx('w-7 text-xs', isNext ? 'text-accent' : 'text-muted')}>{d.weekday !== null ? WEEKDAYS_SHORT[d.weekday] : '–'}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="truncate">{d.name}</span>
                      {isNext && <Badge tone="accent">{next!.inDays === 0 ? 'Heute' : next!.inDays === 1 ? 'Morgen' : 'Als Nächstes'}</Badge>}
                    </div>
                    <div className="text-xs text-muted">
                      {d.exercises.length} Übungen · ca. {estimateDayMinutes(d.exercises)} min
                    </div>
                  </div>
                  <Button size="sm" variant={isNext ? 'primary' : 'secondary'} icon={Play} onClick={() => go(d.id)} disabled={Boolean(active)}>
                    Starten
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="rounded-[10px] border border-line bg-surface p-4 text-sm text-muted">
          Kein aktiver Plan.{' '}
          <a className="text-fg underline underline-offset-2" href="#/plaene">
            Plan erstellen
          </a>{' '}
          oder frei trainieren.
        </div>
      )}
      <Button icon={Plus} block onClick={() => go()} disabled={Boolean(active)}>
        Freies Training starten
      </Button>
    </div>
  );
}
