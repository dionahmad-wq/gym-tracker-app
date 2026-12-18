import { useMemo, useState } from 'react';
import { ChevronLeft, Plus, Search, Star, Trash2 } from 'lucide-react';
import type { FoodItem, MealSlot, Recipe } from '../../types';
import { useStore } from '../../store/useStore';
import { useData } from '../../store/selectors';
import { uid } from '../../lib/id';
import { fmt } from '../../lib/format';
import { nutrientsFor, sumNutrients } from '../../lib/calc/nutrition';
import { Button, Chip, Field, IconButton, NumInput, Segmented, Sheet, Tabs, TextInput, cx } from '../../components/ui';

export const MEAL_LABEL: Record<MealSlot, string> = {
  fruehstueck: 'Frühstück',
  mittag: 'Mittagessen',
  abend: 'Abendessen',
  snacks: 'Snacks',
};
export const MEALS: MealSlot[] = ['fruehstueck', 'mittag', 'abend', 'snacks'];

export function MacroLine({ n, className }: { n: { protein: number; carbs: number; fat: number }; className?: string }) {
  return (
    <span className={cx('text-xs text-muted', className)}>
      P {fmt(n.protein, 0)} · K {fmt(n.carbs, 0)} · F {fmt(n.fat, 0)}
    </span>
  );
}

type Tab = 'alle' | 'favoriten' | 'rezepte' | 'eigene';

export function AddFoodSheet({ open, onClose, date, meal: initialMeal }: { open: boolean; onClose: () => void; date: string; meal: MealSlot }) {
  if (!open) return null;
  return <AddFoodInner onClose={onClose} date={date} initialMeal={initialMeal} />;
}

function AddFoodInner({ onClose, date, initialMeal }: { onClose: () => void; date: string; initialMeal: MealSlot }) {
  const foods = useData((d) => d.foods);
  const recipes = useData((d) => d.recipes);
  const log = useData((d) => d.foodLog);
  const addEntries = useStore((s) => s.addFoodEntries);
  const mutate = useStore((s) => s.mutate);
  const notify = useStore((s) => s.notify);
  const [tab, setTab] = useState<Tab>('alle');
  const [q, setQ] = useState('');
  const [meal, setMeal] = useState<MealSlot>(initialMeal);
  const [selected, setSelected] = useState<FoodItem | null>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [creating, setCreating] = useState<'food' | 'recipe' | null>(null);

  // zuletzt verwendet → Sortierung
  const recentRank = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of log) m[e.foodId] = Math.max(m[e.foodId] ?? 0, Date.parse(e.createdAt) || 0);
    return m;
  }, [log]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return foods
      .filter((f) => (!t || f.name.toLowerCase().includes(t) || f.brand?.toLowerCase().includes(t)))
      .filter((f) => (tab === 'favoriten' ? f.favorite : tab === 'eigene' ? f.custom : true))
      .sort((a, b) => (recentRank[b.id] ?? 0) - (recentRank[a.id] ?? 0) || a.name.localeCompare(b.name, 'de'));
  }, [foods, q, tab, recentRank]);

  const toggleFav = (id: string) => mutate((d) => {
    const f = d.foods.find((x) => x.id === id);
    if (f) f.favorite = !f.favorite;
  });

  if (creating === 'food') return <FoodForm onClose={() => setCreating(null)} onSaved={(f) => { setCreating(null); setSelected(f); }} prefill={q} />;
  if (creating === 'recipe') return <RecipeForm onClose={() => setCreating(null)} />;
  if (selected) {
    return (
      <AmountStep
        food={selected}
        meal={meal}
        setMeal={setMeal}
        onBack={() => setSelected(null)}
        onAdd={(amount) => {
          addEntries([{ date, meal, foodId: selected.id, name: selected.name, amount, unit: selected.unit, nutrients: nutrientsFor(selected.per100, amount) }]);
          notify(`${selected.name} eingetragen`);
          onClose();
        }}
      />
    );
  }
  if (recipe) {
    return (
      <RecipeStep
        recipe={recipe}
        foods={foods}
        meal={meal}
        setMeal={setMeal}
        onBack={() => setRecipe(null)}
        onAdd={(factor) => {
          const entries = recipe.items.flatMap((it) => {
            const f = foods.find((x) => x.id === it.foodId);
            if (!f) return [];
            const amount = Math.round(it.amount * factor);
            return [{ date, meal, foodId: f.id, name: f.name, amount, unit: f.unit, nutrients: nutrientsFor(f.per100, amount), recipeId: recipe.id }];
          });
          addEntries(entries);
          notify(`${recipe.name} eingetragen`);
          onClose();
        }}
      />
    );
  }

  return (
    <Sheet open onClose={onClose} title={`Hinzufügen · ${MEAL_LABEL[meal]}`} wide>
      <div className="relative mb-3">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Lebensmittel suchen" className="pl-9" autoFocus />
      </div>
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { value: 'alle', label: 'Alle' },
          { value: 'favoriten', label: 'Favoriten' },
          { value: 'rezepte', label: 'Rezepte' },
          { value: 'eigene', label: 'Eigene' },
        ]}
      />
      {tab === 'rezepte' ? (
        <>
          <ul className="divide-y divide-line rounded-[8px] border border-line">
            {recipes
              .filter((r) => !q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()))
              .map((r) => {
                const n = sumNutrients(r.items.map((it) => {
                  const f = foods.find((x) => x.id === it.foodId);
                  return f ? nutrientsFor(f.per100, it.amount) : { kcal: 0, protein: 0, carbs: 0, fat: 0 };
                }));
                return (
                  <li key={r.id}>
                    <button type="button" onClick={() => setRecipe(r)} className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-elevated">
                      <span className="min-w-0">
                        <span className="block truncate text-sm">{r.name}</span>
                        <span className="block text-xs text-muted">{r.items.length} Zutaten</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-sm">{n.kcal} kcal</span>
                        <MacroLine n={n} />
                      </span>
                    </button>
                  </li>
                );
              })}
            {recipes.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Noch keine Rezepte.</li>}
          </ul>
          <Button className="mt-3" block icon={Plus} onClick={() => setCreating('recipe')}>Rezept anlegen</Button>
        </>
      ) : (
        <>
          <ul className="divide-y divide-line rounded-[8px] border border-line">
            {list.map((f) => (
              <li key={f.id} className="flex items-center">
                <button type="button" onClick={() => setSelected(f)} className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 px-3 py-2 text-left hover:bg-elevated">
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{f.name}</span>
                    <span className="block text-xs text-muted">
                      {f.per100.kcal} kcal / 100 {f.unit} · P {fmt(f.per100.protein)}
                    </span>
                  </span>
                </button>
                <IconButton icon={Star} label={f.favorite ? 'Favorit entfernen' : 'Als Favorit'} active={f.favorite} onClick={() => toggleFav(f.id)} />
              </li>
            ))}
            {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nichts gefunden.</li>}
          </ul>
          <Button className="mt-3" block icon={Plus} onClick={() => setCreating('food')}>Eigenes Lebensmittel anlegen</Button>
        </>
      )}
    </Sheet>
  );
}

function MealSelect({ meal, setMeal }: { meal: MealSlot; setMeal: (m: MealSlot) => void }) {
  return <Segmented size="sm" value={meal} onChange={setMeal} items={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} />;
}

function AmountStep({ food, meal, setMeal, onBack, onAdd }: { food: FoodItem; meal: MealSlot; setMeal: (m: MealSlot) => void; onBack: () => void; onAdd: (amount: number) => void }) {
  const [amount, setAmount] = useState<number | undefined>(food.defaultServing);
  const n = nutrientsFor(food.per100, amount ?? 0);
  const quick = [...new Set([food.defaultServing, 50, 100, 150, 200, 250])].sort((a, b) => a - b);
  return (
    <Sheet
      open
      onClose={onBack}
      title={food.name}
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" icon={ChevronLeft} onClick={onBack}>Zurück</Button>
          <Button variant="primary" block disabled={!amount || amount <= 0} onClick={() => amount && onAdd(amount)}>Eintragen</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label={`Menge (${food.unit})`}>
          <NumInput value={amount} onChange={setAmount} min={1} max={5000} decimals={0} suffix={food.unit} inputClassName="h-12 text-lg" />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {quick.map((v) => (
            <Chip key={v} active={amount === v} onClick={() => setAmount(v)}>{v} {food.unit}</Chip>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-3 rounded-[8px] border border-line p-3 text-center">
          {[['kcal', n.kcal, ''], ['Protein', n.protein, 'g'], ['KH', n.carbs, 'g'], ['Fett', n.fat, 'g']].map(([l, v, u]) => (
            <div key={l as string}>
              <div className="text-xs text-muted">{l}</div>
              <div className="text-base font-semibold">{fmt(v as number, l === 'kcal' ? 0 : 1)}{u && <span className="ml-0.5 text-xs font-normal text-muted">{u}</span>}</div>
            </div>
          ))}
        </div>
        <Field label="Mahlzeit"><MealSelect meal={meal} setMeal={setMeal} /></Field>
      </div>
    </Sheet>
  );
}

function RecipeStep({ recipe, foods, meal, setMeal, onBack, onAdd }: { recipe: Recipe; foods: FoodItem[]; meal: MealSlot; setMeal: (m: MealSlot) => void; onBack: () => void; onAdd: (factor: number) => void }) {
  const [factor, setFactor] = useState(1);
  const rows = recipe.items.map((it) => {
    const f = foods.find((x) => x.id === it.foodId);
    const amount = Math.round(it.amount * factor);
    return { f, amount, n: f ? nutrientsFor(f.per100, amount) : null };
  });
  const total = sumNutrients(rows.flatMap((r) => (r.n ? [r.n] : [])));
  return (
    <Sheet
      open
      onClose={onBack}
      title={recipe.name}
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" icon={ChevronLeft} onClick={onBack}>Zurück</Button>
          <Button variant="primary" block onClick={() => onAdd(factor)}>Rezept eintragen · {total.kcal} kcal</Button>
        </div>
      }
    >
      <Field label="Portion">
        <Segmented value={factor} onChange={setFactor} items={[0.5, 1, 1.5, 2].map((v) => ({ value: v, label: `${fmt(v)}×` }))} />
      </Field>
      <ul className="mt-4 divide-y divide-line rounded-[8px] border border-line">
        {rows.map((r, i) => (
          <li key={i} className="flex justify-between px-3 py-2 text-sm">
            <span className={r.f ? '' : 'text-muted'}>{r.f?.name ?? 'Gelöschtes Lebensmittel'}</span>
            <span className="text-muted">{r.amount} {r.f?.unit ?? 'g'} · {r.n?.kcal ?? 0} kcal</span>
          </li>
        ))}
      </ul>
      <div className="mt-3"><MacroLine n={total} /></div>
      <div className="mt-4"><Field label="Mahlzeit"><MealSelect meal={meal} setMeal={setMeal} /></Field></div>
    </Sheet>
  );
}

export function FoodForm({ onClose, onSaved, initial, prefill }: { onClose: () => void; onSaved?: (f: FoodItem) => void; initial?: FoodItem; prefill?: string }) {
  const mutate = useStore((s) => s.mutate);
  const [name, setName] = useState(initial?.name ?? prefill ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [unit, setUnit] = useState<'g' | 'ml'>(initial?.unit ?? 'g');
  const [kcal, setKcal] = useState<number | undefined>(initial?.per100.kcal);
  const [protein, setProtein] = useState<number | undefined>(initial?.per100.protein ?? 0);
  const [carbs, setCarbs] = useState<number | undefined>(initial?.per100.carbs ?? 0);
  const [fat, setFat] = useState<number | undefined>(initial?.per100.fat ?? 0);
  const [serving, setServing] = useState<number | undefined>(initial?.defaultServing ?? 100);
  const [touched, setTouched] = useState(false);

  const errors: string[] = [];
  if (!name.trim()) errors.push('Name fehlt.');
  if (kcal === undefined) errors.push('Kalorien fehlen.');
  if ((protein ?? 0) + (carbs ?? 0) + (fat ?? 0) > 100) errors.push('Makros über 100 g je 100 g.');
  const est = (protein ?? 0) * 4 + (carbs ?? 0) * 4 + (fat ?? 0) * 9;
  const mismatch = kcal !== undefined && kcal > 20 && Math.abs(est - kcal) / kcal > 0.2;

  const save = () => {
    setTouched(true);
    if (errors.length) return;
    const food: FoodItem = {
      id: initial?.id ?? uid('food_'),
      name: name.trim(),
      brand: brand.trim() || undefined,
      unit,
      per100: { kcal: kcal!, protein: protein ?? 0, carbs: carbs ?? 0, fat: fat ?? 0 },
      defaultServing: serving && serving > 0 ? serving : 100,
      favorite: initial?.favorite ?? false,
      custom: initial ? initial.custom : true,
    };
    mutate((d) => {
      const i = d.foods.findIndex((f) => f.id === food.id);
      if (i >= 0) d.foods[i] = food;
      else d.foods.push(food);
    });
    onSaved?.(food);
    if (!onSaved) onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" onClick={save}>Speichern</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Name"><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Körniger Frischkäse" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Marke (optional)"><TextInput value={brand} onChange={(e) => setBrand(e.target.value)} /></Field>
          <Field label="Einheit"><Segmented value={unit} onChange={setUnit} items={[{ value: 'g', label: 'Gramm' }, { value: 'ml', label: 'Milliliter' }]} /></Field>
        </div>
        <div className="text-xs font-medium text-muted">Nährwerte je 100 {unit}</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="kcal"><NumInput value={kcal} onChange={setKcal} min={0} max={900} decimals={0} allowEmpty /></Field>
          <Field label="Protein (g)"><NumInput value={protein} onChange={setProtein} min={0} max={100} allowEmpty /></Field>
          <Field label="Kohlenhydrate (g)"><NumInput value={carbs} onChange={setCarbs} min={0} max={100} allowEmpty /></Field>
          <Field label="Fett (g)"><NumInput value={fat} onChange={setFat} min={0} max={100} allowEmpty /></Field>
        </div>
        {mismatch && <p className="text-xs text-accent">Hinweis: Aus den Makros ergeben sich ca. {Math.round(est)} kcal – bitte Werte prüfen.</p>}
        <Field label={`Standardportion (${unit})`}><NumInput value={serving} onChange={setServing} min={1} max={5000} decimals={0} /></Field>
        {touched && errors.length > 0 && <p className="text-xs text-danger">{errors.join(' ')}</p>}
      </div>
    </Sheet>
  );
}

export function RecipeForm({ onClose, initial }: { onClose: () => void; initial?: Recipe }) {
  const foods = useData((d) => d.foods);
  const mutate = useStore((s) => s.mutate);
  const [name, setName] = useState(initial?.name ?? '');
  const [items, setItems] = useState(initial?.items ?? []);
  const [q, setQ] = useState('');
  const [touched, setTouched] = useState(false);
  const matches = q.trim() ? foods.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  const total = sumNutrients(items.map((it) => {
    const f = foods.find((x) => x.id === it.foodId);
    return f ? nutrientsFor(f.per100, it.amount) : { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  }));
  const valid = name.trim() && items.length > 0 && items.every((i) => i.amount > 0);

  const save = () => {
    setTouched(true);
    if (!valid) return;
    const recipe: Recipe = { id: initial?.id ?? uid('rez_'), name: name.trim(), items, favorite: initial?.favorite ?? false };
    mutate((d) => {
      const i = d.recipes.findIndex((r) => r.id === recipe.id);
      if (i >= 0) d.recipes[i] = recipe;
      else d.recipes.push(recipe);
    });
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial ? 'Rezept bearbeiten' : 'Neues Rezept'}
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm text-muted">{total.kcal} kcal · <MacroLine n={total} /></span>
          <Button variant="primary" onClick={save}>Speichern</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Name" error={touched && !name.trim() ? 'Name fehlt.' : null}><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Overnight Oats" /></Field>
        <Field label="Zutaten" error={touched && items.length === 0 ? 'Mindestens eine Zutat.' : null}>
          <ul className="divide-y divide-line rounded-[8px] border border-line">
            {items.map((it, i) => {
              const f = foods.find((x) => x.id === it.foodId);
              return (
                <li key={i} className="flex items-center gap-2 px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-sm">{f?.name ?? 'Gelöscht'}</span>
                  <NumInput value={it.amount} onChange={(v) => setItems(items.map((x, j) => (j === i ? { ...x, amount: v ?? 0 } : x)))} min={1} max={5000} decimals={0} suffix={f?.unit} className="w-28" inputClassName="h-9" />
                  <IconButton icon={Trash2} label="Entfernen" onClick={() => setItems(items.filter((_, j) => j !== i))} />
                </li>
              );
            })}
            {items.length === 0 && <li className="px-3 py-3 text-sm text-muted">Noch keine Zutaten.</li>}
          </ul>
        </Field>
        <div>
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zutat suchen und hinzufügen" />
          {matches.length > 0 && (
            <ul className="mt-1 divide-y divide-line rounded-[8px] border border-line">
              {matches.map((f) => (
                <li key={f.id}>
                  <button type="button" className="flex h-11 w-full items-center justify-between px-3 text-left text-sm hover:bg-elevated" onClick={() => { setItems([...items, { foodId: f.id, amount: f.defaultServing }]); setQ(''); }}>
                    {f.name} <Plus size={15} className="text-faint" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Sheet>
  );
}
