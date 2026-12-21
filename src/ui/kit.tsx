/** The dashboard's few building blocks. Native elements, styled once. */
import clsx from 'clsx'
import { LoaderCircle, X } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { message } from '../api/client'
import { t } from '../i18n'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-evergreen text-white hover:bg-teal disabled:bg-faint',
  secondary: 'border border-line bg-white text-ink hover:bg-pearl disabled:text-faint',
  danger: 'border border-danger/30 bg-white text-danger hover:bg-danger-soft disabled:text-faint',
  ghost: 'text-teal hover:bg-mint disabled:text-faint',
}

export function Button({
  variant = 'secondary',
  busy = false,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={props.disabled === true || busy}
      className={clsx(
        'inline-flex h-10 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold',
        'transition-colors disabled:cursor-not-allowed',
        VARIANT[variant],
        className,
      )}
    >
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function IconButton({
  label,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={clsx(
        'inline-flex size-10 items-center justify-center rounded-full text-muted hover:bg-mint',
        'hover:text-evergreen disabled:cursor-not-allowed disabled:text-faint',
        className,
      )}
    >
      {children}
    </button>
  )
}

const INPUT =
  'h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink placeholder:text-faint ' +
  'disabled:bg-pearl disabled:text-muted'

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string
  hint?: string
  error?: string | null
  children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      {children(id)}
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : (
        hint && <p className="text-xs text-muted">{hint}</p>
      )}
    </div>
  )
}

type Labelled = { label: string; hint?: string; error?: string | null }

export function TextField({
  label,
  hint,
  error,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & Labelled) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id) => <input id={id} {...props} className={clsx(INPUT, className)} />}
    </Field>
  )
}

export function TextArea({
  label,
  hint,
  error,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & Labelled) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id) => <textarea id={id} rows={3} {...props} className={clsx(INPUT, 'h-auto py-2')} />}
    </Field>
  )
}

export function SelectField({
  label,
  hint,
  error,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & Labelled) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id) => (
        <select id={id} {...props} className={INPUT}>
          {children}
        </select>
      )}
    </Field>
  )
}

export function Switch({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string
  hint?: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="text-sm">
        <span className="font-semibold text-ink">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </label>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className={clsx(
          'relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-line transition-colors',
          'checked:bg-evergreen disabled:cursor-not-allowed disabled:opacity-60',
          "after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:content-['']",
          'after:transition-transform checked:after:translate-x-5',
        )}
      />
    </div>
  )
}

type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info'

const TONE: Record<Tone, string> = {
  neutral: 'bg-pearl text-muted border-line',
  good: 'bg-mint text-evergreen border-mint-border',
  warn: 'bg-amber-50 text-amber-800 border-amber-200',
  bad: 'bg-danger-soft text-danger border-red-200',
  info: 'bg-sky-50 text-sky-800 border-sky-200',
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        TONE[tone],
      )}
    >
      {children}
    </span>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={clsx('rounded-2xl border border-line bg-white', className)}>
      {children}
    </section>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
      <LoaderCircle className="size-5 animate-spin" aria-hidden />
      {label ?? t('Loading…')}
    </div>
  )
}

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-danger-soft px-4 py-3 text-sm text-danger"
    >
      <span>{message(error)}</span>
      {onRetry && (
        <Button variant="danger" onClick={onRetry}>
          {t('Try again')}
        </Button>
      )}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="p-10 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <p className="mt-1 text-sm text-muted">{children}</p>}
    </div>
  )
}

/** A modal dialog. Built on <dialog>: focus trap, Escape and backdrop come with it. */
export function Dialog({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={onClose}
      aria-labelledby={titleId}
      className={clsx(
        'm-auto w-[calc(100%-2rem)] rounded-2xl bg-white p-0 text-ink shadow-xl',
        wide ? 'max-w-3xl' : 'max-w-md',
      )}
    >
      <header className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
        <h2 id={titleId} className="text-xl font-bold">
          {title}
        </h2>
        <IconButton label={t('Close')} onClick={onClose}>
          <X className="size-5" aria-hidden />
        </IconButton>
      </header>
      <div className="px-6 py-5">{children}</div>
    </dialog>
  )
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="mt-6 flex flex-wrap justify-end gap-2">{children}</div>
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}
