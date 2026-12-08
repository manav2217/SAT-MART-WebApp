import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react'
import { message } from '../api/client'

type Toast = { id: number; text: string; bad: boolean; action?: { label: string; run: () => void } }
type Show = {
  done: (text: string, action?: Toast['action']) => void
  failed: (error: unknown) => void
}

const Context = createContext<Show | null>(null)

/** Short messages at the bottom of the screen: "Saved", or what went wrong. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const next = useRef(1)

  const add = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = next.current++
    setToasts((current) => [...current.slice(-2), { ...toast, id }])
    setTimeout(
      () => setToasts((current) => current.filter((t) => t.id !== id)),
      toast.bad ? 8000 : 5000,
    )
  }, [])

  const [show] = useState<Show>(() => ({
    done: (text, action) => add({ text, bad: false, action }),
    failed: (error) => add({ text: message(error), bad: true }),
  }))

  return (
    <Context value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.bad ? 'alert' : 'status'}
            className={`pointer-events-auto flex max-w-lg items-center gap-4 rounded-xl px-4 py-3 text-sm text-white shadow-lg ${
              toast.bad ? 'bg-danger' : 'bg-ink'
            }`}
          >
            <span>{toast.text}</span>
            {toast.action && (
              <button type="button" className="font-bold text-turmeric" onClick={toast.action.run}>
                {toast.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Context>
  )
}

export function useToast(): Show {
  const show = use(Context)
  if (!show) throw new Error('useToast needs a <ToastProvider>')
  return show
}
