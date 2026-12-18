import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { fmt, parseNum } from '../lib/format';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

// ---------- Buttons ----------

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-bg hover:bg-[#fbb02a] font-semibold',
  secondary: 'bg-elevated text-fg border border-line hover:bg-hover',
  ghost: 'text-muted hover:text-fg hover:bg-elevated',
  danger: 'bg-danger-soft text-danger border border-[#5a1d20] hover:bg-[#4a181b]',
};
const SIZE: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5',
  md: 'h-11 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
};

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  block?: boolean;
}

export function Button({ variant = 'secondary', size = 'md', icon: Icon, block, className, children, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex select-none items-center justify-center rounded-[6px] whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-40',
        VARIANT[variant],
        SIZE[size],
        block && 'w-full',
        className,
      )}
    >
      {Icon && <Icon size={size === 'sm' ? 15 : 17} strokeWidth={1.75} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon: Icon,
  label,
  className,
  active,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] transition-colors disabled:opacity-40',
        active ? 'text-accent' : 'text-muted hover:bg-elevated hover:text-fg',
        className,
      )}
    >
      <Icon size={18} strokeWidth={1.75} />
    </button>
  );
}

/** Zwei-Schritt-Bestätigung ohne Popup: erster Tap → "Wirklich …?", zweiter Tap führt aus. */
export function ConfirmButton({
  onConfirm,
  confirmLabel = 'Wirklich löschen?',
  children,
  variant = 'ghost',
  ...rest
}: Omit<BtnProps, 'onClick'> & { onConfirm: () => void; confirmLabel?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      {...rest}
      variant={armed ? 'danger' : variant}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : children}
    </Button>
  );
}

// ---------- Layout ----------

export function PageHeader({ title, subtitle, actions, back }: { title: string; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-5 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-1">
        {back}
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  action,
  children,
  className,
  pad = true,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  pad?: boolean;
}) {
  return (
    <section className={cx('rounded-[10px] border border-line bg-surface', className)}>
      {(title || action) && (
        <div className="flex min-h-12 items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 className="text-sm font-medium text-fg">{title}</h2>
          {action}
        </div>
      )}
      <div className={pad ? 'p-4' : ''}>{children}</div>
    </section>
  );
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-7 flex items-center justify-between">
      <h3 className="text-xs font-medium uppercase tracking-wider text-muted">{children}</h3>
      {action}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={cx(
            '-mb-px h-11 shrink-0 border-b-2 px-3 text-sm transition-colors',
            value === it.value ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg',
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  onChange,
  items,
  size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: string }[];
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex flex-wrap rounded-[6px] border border-line bg-bg p-0.5">
      {items.map((it) => (
        <button
          key={String(it.value)}
          type="button"
          onClick={() => onChange(it.value)}
          className={cx(
            'rounded-[5px] px-3 transition-colors',
            size === 'sm' ? 'h-8 text-xs' : 'h-10 text-sm',
            value === it.value ? 'bg-elevated text-fg' : 'text-muted hover:text-fg',
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ active, onClick, children, tone = 'accent' }: { active: boolean; onClick: () => void; children: ReactNode; tone?: 'accent' | 'danger' }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'inline-flex h-9 items-center rounded-[6px] border px-3 text-sm transition-colors',
        active
          ? tone === 'danger'
            ? 'border-danger/60 bg-danger-soft text-fg'
            : 'border-accent/60 bg-accent-soft text-fg'
          : 'border-line bg-bg text-muted hover:text-fg',
      )}
    >
      {children}
    </button>
  );
}

export function Empty({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[10px] border border-dashed border-line px-6 py-10 text-center">
      <Icon size={22} strokeWidth={1.5} className="text-faint" />
      <p className="mt-3 text-sm font-medium">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Metric({ label, value, unit, sub, accent }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted">{label}</div>
      <div className={cx('mt-0.5 text-lg font-semibold leading-tight', accent && 'text-accent')}>
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-muted">{unit}</span>}
      </div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function ProgressBar({ value, max, className, tone = 'accent' }: { value: number; max: number; className?: string; tone?: 'accent' | 'fg' | 'muted' }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const color = tone === 'accent' ? 'bg-accent' : tone === 'fg' ? 'bg-fg' : 'bg-muted';
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-elevated', className)}>
      <div className={cx('h-full rounded-full transition-[width]', color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'danger' }) {
  return (
    <span
      className={cx(
        'inline-flex h-5 items-center rounded-[4px] px-1.5 text-[11px] font-medium',
        tone === 'accent' && 'bg-accent-soft text-accent',
        tone === 'danger' && 'bg-danger-soft text-danger',
        tone === 'neutral' && 'bg-elevated text-muted',
      )}
    >
      {children}
    </span>
  );
}

// ---------- Formular ----------

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  // Gruppe statt <label>: Felder enthalten teils mehrere Buttons (Chips, Segmente)
  return (
    <div role="group" aria-label={label} className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : hint ? <span className="mt-1 block text-xs text-faint">{hint}</span> : null}
    </div>
  );
}

const inputCls =
  'h-11 w-full rounded-[6px] border border-line bg-bg px-3 text-sm text-fg placeholder:text-faint focus:border-accent/70 focus:outline-none';

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input type="text" {...props} className={cx(inputCls, props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className={cx(inputCls, 'h-auto py-2.5', props.className)} />;
}

export function Select<T extends string | number>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
}) {
  return (
    <select
      value={String(value)}
      onChange={(e) => {
        const raw = e.target.value;
        const opt = options.find((o) => String(o.value) === raw);
        if (opt) onChange(opt.value);
      }}
      className={cx(inputCls, 'appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-8', className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238B95A5' stroke-width='1.75'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      }}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/**
 * Zahleneingabe mit deutschem Dezimalkomma. Hält den Rohtext lokal, damit "82," beim Tippen
 * nicht springt; meldet nur gültige Zahlen nach außen.
 */
export function NumInput({
  value,
  onChange,
  min,
  max,
  decimals = 1,
  placeholder,
  suffix,
  className,
  inputClassName,
  allowEmpty = false,
  ariaLabel,
  selectOnFocus = true,
}: {
  value: number | undefined | null;
  onChange: (v: number | undefined) => void;
  min?: number;
  max?: number;
  decimals?: number;
  placeholder?: string;
  suffix?: string;
  className?: string;
  inputClassName?: string;
  allowEmpty?: boolean;
  ariaLabel?: string;
  selectOnFocus?: boolean;
}) {
  const id = useId();
  const show = (v: number | undefined | null) => (v === undefined || v === null || !Number.isFinite(v) ? '' : fmt(v, decimals).replace(/\./g, ''));
  const [text, setText] = useState(show(value));
  const [invalid, setInvalid] = useState(false);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (t: string) => {
    if (t.trim() === '') {
      setInvalid(!allowEmpty);
      if (allowEmpty) onChange(undefined);
      return;
    }
    const n = parseNum(t);
    const ok = n !== null && (min === undefined || n >= min) && (max === undefined || n <= max);
    setInvalid(!ok);
    if (ok) onChange(n!);
  };

  return (
    <div className={cx('relative', className)}>
      <input
        id={id}
        aria-label={ariaLabel}
        aria-invalid={invalid}
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        onFocus={(e) => {
          focused.current = true;
          if (selectOnFocus) e.target.select();
        }}
        onBlur={() => {
          focused.current = false;
          if (!invalid) setText(show(value));
        }}
        onChange={(e) => {
          setText(e.target.value);
          commit(e.target.value);
        }}
        className={cx(inputCls, 'tabular-nums', suffix && 'pr-10', invalid && 'border-danger/70', inputClassName)}
      />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
    </div>
  );
}

// ---------- Bottom-Sheet ----------

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        className={cx(
          'relative flex max-h-[92dvh] w-full flex-col rounded-t-[12px] border border-line bg-surface md:rounded-[10px]',
          wide ? 'md:max-w-2xl' : 'md:max-w-lg',
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-line pl-4 pr-1.5">
          <h2 className="text-base font-semibold">{title}</h2>
          <IconButton icon={X} label="Schließen" onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="pb-safe shrink-0 border-t border-line p-3">{footer}</div>}
      </div>
    </div>
  );
}

export function KeyValue({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line">
      {rows.map(([k, v], i) => (
        <div key={i} className="flex items-baseline justify-between gap-4 py-2 text-sm">
          <dt className="text-muted">{k}</dt>
          <dd className="text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
