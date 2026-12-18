import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Droplet, Minus, Pencil, Plus, Star, Trash2, Utensils } from 'lucide-react';
import type { FoodItem, FoodLogEntry, MealSlot, Recipe } from '../../types';
import { useStore } from '../../store/useStore';
import { dayEntries, useData, useTargets } from '../../store/selectors';
import { goBack, navigate } from '../../lib/router';
import { addDays, formatDateLong, relativeDayLabel, today } from '../../lib/date';
import { fmt, fmtInt } from '../../lib/format';
import { nutrientsFor, sumNutrients } from '../../lib/calc/nutrition';
import { Button, ConfirmButton, Empty, Field, IconButton, NumInput, PageHeader, Panel, ProgressBar, SectionLabel, Segmented, Sheet, Tabs, TextArea, cx } from '../../components/ui';
import { AddFoodSheet, FoodForm, MEALS, MEAL_LABEL, MacroLine, RecipeForm } from './FoodSheets';

export function NutritionView({ path }: { path: string[] }) {
  if (path[0] === 'lebensmittel') return <FoodLibrary />;
  const date = path[0] && /^\d{4}-\d{2}-\d{2}$/.test(path[0]) ? path[0] : today();
  return <DayView date={date} />;
}

function DayView({ date }: { date: string }) {
  const log = useData((d) => d.foodLog);
  const dayLog = useData((d) => d.dayLogs[date]);
  const profile = useData((d) => d.profile);
  const targets = useTargets();
  const mutate = useStore((s) => s.mutate);
  const copyDay = useStore((s) => s.copyDay);
  const notify = useStore((s) => s.notify);
  const [adding, setAdding] = useState<MealSlot | null>(null);
  const [editing, setEditing] = useState<FoodLogEntry | null>(null);
  const [copyFrom, setCopyFrom] = useState(addDays(date, -1));
  const [copyMeal, setCopyMeal] = useState<MealSlot | 'alle'>('alle');

  const entries = useMemo(() => dayEntries(log, date), [log, date]);
  const totals = useMemo(() => sumNutrients(entries.map((e) => e.nutrients)), [entries]);
  const water = dayLog?.waterMl ?? 0;
  const waterTarget = profile?.waterTargetMl ?? 2500;
  const go = (d: string) => navigate(d === today() ? 'ernaehrung' : `ernaehrung/${d}`);

  const setWater = (ml: number) =>
    mutate((d) => {
      const cur = d.dayLogs[date] ?? { date, waterMl: 0, note: '' };
      d.dayLogs[date] = { ...cur, waterMl: Math.max(0, Math.min(10000, ml)) };
    });
  const setNote = (note: string) =>
    mutate((d) => {
      const cur = d.dayLogs[date] ?? { date, waterMl: 0, note: '' };
      d.dayLogs[date] = { ...cur, note };
    });

  const remaining = targets ? targets.targetKcal - totals.kcal : null;

  return (
    <div>
      <PageHeader
        title="Ernährung"
        actions={
          <a href="#/ernaehrung/lebensmittel" className="text-sm text-muted hover:text-fg">
            Lebensmittel & Rezepte
          </a>
        }
      />
      <div className="mb-4 flex items-center justify-between rounded-[10px] border border-line bg-surface p-1">
        <IconButton icon={ChevronLeft} label="Vortag" onClick={() => go(addDays(date, -1))} />
        <div className="text-center">
          <div className="text-sm font-medium">{relativeDayLabel(date)}</div>
          <div className="text-xs text-muted">{formatDateLong(date)}</div>
        </div>
        <IconButton icon={ChevronRight} label="Folgetag" onClick={() => go(addDays(date, 1))} disabled={date >= today()} />
      </div>

      <Panel>
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-xs text-muted">Kalorien</div>
            <div className="text-2xl font-semibold">
              {fmtInt(totals.kcal)}
              <span className="ml-1 text-sm font-normal text-muted">/ {targets ? fmtInt(targets.targetKcal) : '–'} kcal</span>
            </div>
          </div>
          {remaining !== null && (
            <div className="text-right">
              <div className="text-xs text-muted">{remaining >= 0 ? 'Übrig' : 'Über Ziel'}</div>
              <div className={cx('text-lg font-semibold', remaining < 0 && 'text-danger')}>{fmtInt(Math.abs(remaining))}</div>
            </div>
          )}
        </div>
        <ProgressBar className="mt-3 h-2" value={totals.kcal} max={targets?.targetKcal ?? 0} />
        <div className="mt-4 grid grid-cols-3 gap-4">
          {(
            [
              ['Protein', totals.protein, targets?.macros.protein],
              ['Kohlenhydrate', totals.carbs, targets?.macros.carbs],
              ['Fett', totals.fat, targets?.macros.fat],
            ] as const
          ).map(([l, v, t]) => (
            <div key={l}>
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-muted">{l}</span>
              </div>
              <div className="mt-0.5 text-sm font-medium">
                {fmt(v, 0)}
                <span className="text-xs font-normal text-muted"> / {t ?? '–'} g</span>
              </div>
              <ProgressBar className="mt-1.5" value={v} max={t ?? 0} tone="fg" />
            </div>
          ))}
        </div>
        {!targets && (
          <p className="mt-3 text-xs text-muted">
            Für Zielwerte <a href="#/profil" className="text-fg underline underline-offset-2">Körperprofil ausfüllen</a>.
          </p>
        )}
      </Panel>

      <Panel className="mt-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <Droplet size={17} strokeWidth={1.75} className="text-muted" />
            Wasser
          </div>
          <span className="text-sm">
            {fmt(water / 1000, 2)} <span className="text-muted">/ {fmt(waterTarget / 1000, 1)} l</span>
          </span>
        </div>
        <ProgressBar className="mt-2" value={water} max={waterTarget} tone="fg" />
        <div className="mt-3 flex items-center gap-2">
          <IconButton icon={Minus} label="250 ml weniger" onClick={() => setWater(water - 250)} disabled={water <= 0} />
          <Button size="sm" className="flex-1" onClick={() => setWater(water + 250)}>+250 ml</Button>
          <Button size="sm" className="flex-1" onClick={() => setWater(water + 500)}>+500 ml</Button>
        </div>
      </Panel>

      {MEALS.map((meal) => {
        const items = entries.filter((e) => e.meal === meal);
        const sum = sumNutrients(items.map((e) => e.nutrients));
        return (
          <div key={meal}>
            <SectionLabel
              action={
                <span className="text-xs text-muted">
                  {sum.kcal} kcal
                </span>
              }
            >
              {MEAL_LABEL[meal]}
            </SectionLabel>
            <div className="overflow-hidden rounded-[10px] border border-line bg-surface">
              {items.length > 0 && (
                <ul className="divide-y divide-line">
                  {items.map((e) => (
                    <li key={e.id}>
                      <button type="button" onClick={() => setEditing(e)} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-elevated">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm">{e.name}</div>
                          <div className="text-xs text-muted">
                            {fmt(e.amount, 0)} {e.unit}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm">{e.nutrients.kcal} kcal</div>
                          <MacroLine n={e.nutrients} />
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" onClick={() => setAdding(meal)} className={cx('flex h-11 w-full items-center gap-2 px-4 text-sm text-muted hover:bg-elevated hover:text-fg', items.length > 0 && 'border-t border-line')}>
                <Plus size={16} /> Hinzufügen
              </button>
            </div>
          </div>
        );
      })}

      <SectionLabel>Tag duplizieren</SectionLabel>
      <Panel>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Von Tag">
            <input
              type="date"
              value={copyFrom}
              max={today()}
              onChange={(e) => e.target.value && setCopyFrom(e.target.value)}
              className="h-11 w-full rounded-[6px] border border-line bg-bg px-3 text-sm text-fg [color-scheme:dark]"
            />
          </Field>
          <Field label="Mahlzeit">
            <select
              value={copyMeal}
              onChange={(e) => setCopyMeal(e.target.value as MealSlot | 'alle')}
              className="h-11 w-full rounded-[6px] border border-line bg-bg px-3 text-sm text-fg"
            >
              <option value="alle">Alle Mahlzeiten</option>
              {MEALS.map((m) => (
                <option key={m} value={m}>
                  {MEAL_LABEL[m]}
                </option>
              ))}
            </select>
          </Field>
          <Button
            icon={Copy}
            disabled={copyFrom === date}
            onClick={() => {
              const n = copyDay(copyFrom, date, copyMeal === 'alle' ? undefined : copyMeal);
              if (!n) notify('Am gewählten Tag gibt es keine Einträge.');
            }}
          >
            Übernehmen
          </Button>
        </div>
      </Panel>

      <SectionLabel>Tagesnotiz</SectionLabel>
      <TextArea value={dayLog?.note ?? ''} onChange={(e) => setNote(e.target.value)} placeholder="Hunger, Verdauung, auswärts gegessen …" />

      {adding && <AddFoodSheet open onClose={() => setAdding(null)} date={date} meal={adding} />}
      {editing && <EditEntrySheet entry={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function EditEntrySheet({ entry, onClose }: { entry: FoodLogEntry; onClose: () => void }) {
  const food = useData((d) => d.foods.find((f) => f.id === entry.foodId));
  const mutate = useStore((s) => s.mutate);
  const [amount, setAmount] = useState<number | undefined>(entry.amount);
  const [meal, setMeal] = useState<MealSlot>(entry.meal);
  // Nährwerte je 100 aus Snapshot ableiten, falls das Lebensmittel gelöscht wurde
  const per100 = food?.per100 ?? {
    kcal: (entry.nutrients.kcal / entry.amount) * 100,
    protein: (entry.nutrients.protein / entry.amount) * 100,
    carbs: (entry.nutrients.carbs / entry.amount) * 100,
    fat: (entry.nutrients.fat / entry.amount) * 100,
  };
  const n = nutrientsFor(per100, amount ?? 0);
  return (
    <Sheet
      open
      onClose={onClose}
      title={entry.name}
      footer={
        <div className="flex justify-between gap-2">
          <ConfirmButton
            icon={Trash2}
            confirmLabel="Wirklich löschen?"
            onConfirm={() => {
              mutate((d) => void (d.foodLog = d.foodLog.filter((e) => e.id !== entry.id)), `${entry.name} gelöscht`);
              onClose();
            }}
          >
            Löschen
          </ConfirmButton>
          <Button
            variant="primary"
            disabled={!amount || amount <= 0}
            onClick={() => {
              mutate((d) => {
                const e = d.foodLog.find((x) => x.id === entry.id);
                if (e && amount) {
                  e.amount = amount;
                  e.meal = meal;
                  e.nutrients = n;
                }
              });
              onClose();
            }}
          >
            Speichern
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label={`Menge (${entry.unit})`}>
          <NumInput value={amount} onChange={setAmount} min={1} max={5000} decimals={0} suffix={entry.unit} inputClassName="h-12 text-lg" />
        </Field>
        <p className="text-sm">
          {n.kcal} kcal · <MacroLine n={n} />
        </p>
        <Field label="Mahlzeit">
          <Segmented size="sm" value={meal} onChange={setMeal} items={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} />
        </Field>
      </div>
    </Sheet>
  );
}

// ---------------- Lebensmittel & Rezepte verwalten ----------------

function FoodLibrary() {
  const foods = useData((d) => d.foods);
  const recipes = useData((d) => d.recipes);
  const mutate = useStore((s) => s.mutate);
  const [tab, setTab] = useState<'lebensmittel' | 'rezepte'>('lebensmittel');
  const [editFood, setEditFood] = useState<FoodItem | 'new' | null>(null);
  const [editRecipe, setEditRecipe] = useState<Recipe | 'new' | null>(null);
  const sorted = [...foods].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, 'de'));

  return (
    <div>
      <PageHeader
        title="Lebensmittel & Rezepte"
        back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => goBack('ernaehrung')} />}
        actions={
          <Button size="sm" variant="primary" icon={Plus} onClick={() => (tab === 'lebensmittel' ? setEditFood('new') : setEditRecipe('new'))}>
            Neu
          </Button>
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'lebensmittel', label: `Lebensmittel (${foods.length})` },
          { value: 'rezepte', label: `Rezepte (${recipes.length})` },
        ]}
      />
      {tab === 'lebensmittel' ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
          {sorted.map((f) => (
            <li key={f.id} className="flex items-center gap-1 pl-4 pr-1">
              <div className="min-w-0 flex-1 py-2">
                <div className="truncate text-sm">
                  {f.name}
                  {f.custom && <span className="ml-2 text-xs text-muted">eigen</span>}
                </div>
                <div className="text-xs text-muted">
                  {f.per100.kcal} kcal · P {fmt(f.per100.protein)} · K {fmt(f.per100.carbs)} · F {fmt(f.per100.fat)} je 100 {f.unit}
                </div>
              </div>
              <IconButton icon={Star} label="Favorit" active={f.favorite} onClick={() => mutate((d) => { const x = d.foods.find((y) => y.id === f.id); if (x) x.favorite = !x.favorite; })} />
              <IconButton icon={Pencil} label="Bearbeiten" onClick={() => setEditFood(f)} />
              <IconButton icon={Trash2} label="Löschen" onClick={() => mutate((d) => void (d.foods = d.foods.filter((x) => x.id !== f.id)), `${f.name} gelöscht`)} />
            </li>
          ))}
        </ul>
      ) : recipes.length === 0 ? (
        <Empty icon={Utensils} title="Noch keine Rezepte" text="Rezepte fassen mehrere Lebensmittel zu einem Eintrag zusammen." />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
          {recipes.map((r) => {
            const n = sumNutrients(r.items.map((it) => { const f = foods.find((x) => x.id === it.foodId); return f ? nutrientsFor(f.per100, it.amount) : { kcal: 0, protein: 0, carbs: 0, fat: 0 }; }));
            return (
              <li key={r.id} className="flex items-center gap-1 pl-4 pr-1">
                <div className="min-w-0 flex-1 py-2">
                  <div className="truncate text-sm">{r.name}</div>
                  <div className="text-xs text-muted">{r.items.length} Zutaten · {n.kcal} kcal · <MacroLine n={n} /></div>
                </div>
                <IconButton icon={Pencil} label="Bearbeiten" onClick={() => setEditRecipe(r)} />
                <IconButton icon={Trash2} label="Löschen" onClick={() => mutate((d) => void (d.recipes = d.recipes.filter((x) => x.id !== r.id)), `${r.name} gelöscht`)} />
              </li>
            );
          })}
        </ul>
      )}
      {editFood && <FoodForm onClose={() => setEditFood(null)} initial={editFood === 'new' ? undefined : editFood} />}
      {editRecipe && <RecipeForm onClose={() => setEditRecipe(null)} initial={editRecipe === 'new' ? undefined : editRecipe} />}
    </div>
  );
}
