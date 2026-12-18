import { useEffect, useState, type ReactNode } from 'react';
import { CalendarCheck, ChevronRight, Dumbbell, ListChecks, Pause, Plus, Minus, User, Utensils, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useStore } from '../store/useStore';
import { navigate, useRoute } from '../lib/router';
import { fmtDuration } from '../lib/format';
import { cx } from './ui';

const NAV: { id: string; label: string; icon: LucideIcon }[] = [
  { id: 'heute', label: 'Heute', icon: CalendarCheck },
  { id: 'training', label: 'Training', icon: Dumbbell },
  { id: 'plaene', label: 'Pläne', icon: ListChecks },
  { id: 'ernaehrung', label: 'Ernährung', icon: Utensils },
  { id: 'profil', label: 'Profil', icon: User },
];

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [section] = useRoute();
  const inWorkout = section === 'workout';
  const active = useStore((s) => s.data.activeSession);
  const isDemo = useStore((s) => s.data.settings.isDemo);
  const saveError = useStore((s) => s.saveError);

  return (
    <div className="min-h-dvh md:pl-56">
      {/* Sidebar Desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-line bg-surface md:flex">
        <div className="flex h-14 items-center gap-2 border-b border-line px-4">
          <Dumbbell size={18} strokeWidth={1.75} className="text-accent" />
          <span className="text-sm font-semibold tracking-tight">Trainingslog</span>
        </div>
        <nav className="flex flex-col gap-0.5 p-2">
          {NAV.map((n) => (
            <a
              key={n.id}
              href={`#/${n.id}`}
              className={cx(
                'flex h-10 items-center gap-3 rounded-[6px] px-3 text-sm transition-colors',
                section === n.id ? 'bg-elevated text-fg' : 'text-muted hover:bg-elevated hover:text-fg',
              )}
            >
              <n.icon size={17} strokeWidth={1.75} className={section === n.id ? 'text-accent' : ''} />
              {n.label}
            </a>
          ))}
        </nav>
        {active && !inWorkout && (
          <div className="mt-auto p-2">
            <ActiveWorkoutBar compact />
          </div>
        )}
      </aside>

      {(isDemo || saveError) && !inWorkout && (
        <div className={cx('border-b px-4 py-2 text-xs', saveError ? 'border-danger/40 bg-danger-soft text-fg' : 'border-line bg-surface text-muted')}>
          {saveError ? (
            <>Speichern fehlgeschlagen: {saveError}</>
          ) : (
            <>
              Demo-Daten aktiv.{' '}
              <a href="#/profil/daten" className="text-fg underline underline-offset-2">
                Zurücksetzen oder leeren
              </a>
            </>
          )}
        </div>
      )}

      <main className={cx('mx-auto w-full max-w-3xl px-4 pt-5', inWorkout ? 'pb-40' : 'pb-40 md:pb-16')}>{children}</main>

      {/* Fixierte Leisten unten */}
      <div className="fixed inset-x-0 bottom-0 z-40 md:left-56">
        <RestTimerBar />
        {active && !inWorkout && (
          <div className="border-t border-line bg-surface px-3 py-2 md:hidden">
            <ActiveWorkoutBar />
          </div>
        )}
        {!inWorkout && (
          <nav className="pb-safe flex border-t border-line bg-surface md:hidden">
            {NAV.map((n) => (
              <a
                key={n.id}
                href={`#/${n.id}`}
                className={cx('flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px]', section === n.id ? 'text-fg' : 'text-muted')}
              >
                <n.icon size={20} strokeWidth={1.75} className={section === n.id ? 'text-accent' : ''} />
                {n.label}
              </a>
            ))}
          </nav>
        )}
      </div>
      <UndoToast />
    </div>
  );
}

function ActiveWorkoutBar({ compact }: { compact?: boolean }) {
  const active = useStore((s) => s.data.activeSession);
  const now = useNow();
  if (!active) return null;
  const elapsed = (now - Date.parse(active.startedAt)) / 1000;
  return (
    <button
      type="button"
      onClick={() => navigate('workout')}
      className={cx('flex w-full items-center justify-between gap-3 rounded-[8px] border border-accent/40 bg-accent-soft px-3 text-left', compact ? 'h-12' : 'h-11')}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{active.name}</span>
        {compact && <span className="block text-xs text-muted">{fmtDuration(elapsed)}</span>}
      </span>
      <span className="flex items-center gap-2 text-sm text-accent">
        {!compact && <span className="text-muted">{fmtDuration(elapsed)}</span>}
        Fortsetzen <ChevronRight size={16} />
      </span>
    </button>
  );
}

function RestTimerBar() {
  const rest = useStore((s) => s.rest);
  const adjust = useStore((s) => s.adjustRest);
  const stop = useStore((s) => s.stopRest);
  const now = useNow(250);
  const remaining = rest ? Math.ceil((rest.endsAt - now) / 1000) : 0;

  useEffect(() => {
    if (rest && remaining <= 0) {
      if ('vibrate' in navigator) navigator.vibrate?.([200, 100, 200]);
      const t = setTimeout(stop, 1500);
      return () => clearTimeout(t);
    }
  }, [rest, remaining, stop]);

  if (!rest) return null;
  const pct = Math.max(0, Math.min(100, (remaining / rest.total) * 100));
  const done = remaining <= 0;
  return (
    <div className="border-t border-line bg-elevated">
      <div className="h-0.5 bg-line">
        <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
      <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-3">
        <Pause size={16} strokeWidth={1.75} className="text-muted" />
        <span className={cx('text-sm', done ? 'text-accent' : 'text-muted')}>{done ? 'Pause vorbei' : 'Pause'}</span>
        <span className="text-lg font-semibold tabular-nums">{fmtDuration(Math.max(0, remaining))}</span>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={() => adjust(-15)} className="flex h-11 items-center gap-1 rounded-[6px] px-3 text-sm text-muted hover:bg-hover hover:text-fg">
            <Minus size={14} />15 s
          </button>
          <button type="button" onClick={() => adjust(15)} className="flex h-11 items-center gap-1 rounded-[6px] px-3 text-sm text-muted hover:bg-hover hover:text-fg">
            <Plus size={14} />15 s
          </button>
          <button type="button" onClick={stop} aria-label="Pause beenden" className="flex h-11 w-11 items-center justify-center rounded-[6px] text-muted hover:bg-hover hover:text-fg">
            <X size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

function UndoToast() {
  const undo = useStore((s) => s.undo);
  const perform = useStore((s) => s.performUndo);
  const dismiss = useStore((s) => s.dismissUndo);
  const notice = useStore((s) => s.notice);
  const notify = useStore((s) => s.notify);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(dismiss, 7000);
    return () => clearTimeout(t);
  }, [undo, dismiss]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => notify(null), 3500);
    return () => clearTimeout(t);
  }, [notice, notify]);
  if (!undo && !notice) return null;
  return (
    <div className="fixed inset-x-0 bottom-36 z-50 flex justify-center px-4 md:bottom-6 md:left-56">
      <div className="flex min-h-12 w-full max-w-md items-center justify-between gap-3 rounded-[8px] border border-line bg-elevated px-4 py-2 text-sm">
        <span>{undo ? undo.label : notice}</span>
        {undo ? (
          <button type="button" onClick={perform} className="h-9 shrink-0 rounded-[6px] px-2 font-medium text-accent hover:bg-hover">
            Rückgängig
          </button>
        ) : (
          <button type="button" onClick={() => notify(null)} aria-label="Schließen" className="text-muted">
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
