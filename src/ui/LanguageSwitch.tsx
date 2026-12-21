import clsx from 'clsx'
import { LANGUAGES, setLang, useLang } from '../i18n'

/** English | ગુજરાતી. The choice is kept on this device. */
export function LanguageSwitch({ className }: { className?: string }) {
  const lang = useLang()
  return (
    <div
      role="group"
      aria-label="Language / ભાષા"
      className={clsx('flex rounded-full border border-line bg-white p-0.5 text-xs', className)}
    >
      {LANGUAGES.map((option) => (
        <button
          key={option.lang}
          type="button"
          aria-pressed={lang === option.lang}
          onClick={() => setLang(option.lang)}
          className={clsx(
            'rounded-full px-2.5 py-1 font-semibold',
            lang === option.lang ? 'bg-evergreen text-white' : 'text-muted hover:bg-pearl',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
