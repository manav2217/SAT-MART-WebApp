import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Bell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, unwrap } from '../api/client'
import { LIVE, useStore } from '../app/store'
import { ago } from '../lib/format'
import { Button, Empty, IconButton } from '../ui/kit'
import { useToast } from '../ui/toast'

/** The bell: the store's notification list, and a pop-up message when a new one arrives. */
export function NotificationsButton() {
  const { storeId } = useStore()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const key = ['store', storeId, 'notifications']

  const notices = useQuery({
    queryKey: key,
    queryFn: () =>
      unwrap(
        api.GET('/v1/admin/stores/{store_id}/notifications', {
          params: { path: { store_id: storeId }, query: { limit: 30 } },
        }),
      ),
    refetchInterval: LIVE,
  })
  const markRead = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST('/v1/admin/stores/{store_id}/notifications/read', {
          params: { path: { store_id: storeId } },
          body: {},
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  })

  const openOrder = (orderId: string) => {
    setOpen(false)
    void navigate({ to: '/s/$storeId/orders/$orderId', params: { storeId, orderId } })
  }

  // Announce what arrived since the last look. Ids grow with time; the first
  // load only sets the mark, so old notifications are not announced again -
  // and a shop's very first notification still is.
  const loaded = notices.data !== undefined
  const newest = notices.data?.items[0]
  // undefined until the first load; '' when that load was an empty list.
  const seen = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!loaded) return
    const previous = seen.current
    seen.current = newest?.id ?? ''
    if (newest && previous !== undefined && newest.id > previous) {
      const orderId = newest.order_id
      toast.done(
        [newest.title, newest.body].filter(Boolean).join(' · '),
        orderId ? { label: 'View', run: () => openOrder(orderId) } : undefined,
      )
      void queryClient.invalidateQueries({ queryKey: ['store', storeId, 'orders'] })
      void queryClient.invalidateQueries({ queryKey: ['store', storeId, 'stats'] })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new newest id matters
  }, [loaded, newest?.id])

  const unread = notices.data?.unread ?? 0
  return (
    <div className="relative">
      <IconButton
        label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="absolute right-1 top-1 min-w-4 rounded-full bg-turmeric px-1 text-center text-[11px] font-bold text-ink">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </IconButton>
      {open && (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 z-30 mt-2 w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-2">
              <h2 className="text-base font-bold">Notifications</h2>
              <Button
                variant="ghost"
                disabled={unread === 0}
                busy={markRead.isPending}
                onClick={() => markRead.mutate()}
              >
                Mark all read
              </Button>
            </div>
            {notices.data?.items.length ? (
              <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                {notices.data.items.map((notice) => (
                  <li key={notice.id}>
                    <button
                      type="button"
                      disabled={!notice.order_id}
                      onClick={() => notice.order_id && openOrder(notice.order_id)}
                      className={`block w-full px-4 py-3 text-left hover:bg-pearl ${
                        notice.read_at ? '' : 'bg-mint'
                      }`}
                    >
                      <p className="text-sm font-semibold">{notice.title}</p>
                      {notice.body && <p className="text-sm text-muted">{notice.body}</p>}
                      <p className="mt-0.5 text-xs text-faint">{ago(notice.created_at)}</p>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Nothing yet">New orders and cancellations show up here.</Empty>
            )}
          </div>
        </>
      )}
    </div>
  )
}
