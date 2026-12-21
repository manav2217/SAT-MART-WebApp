import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
import { fromPaise, toPaise } from '../lib/format'
import {
  Button,
  Card,
  ErrorNote,
  PageHeader,
  Spinner,
  Switch,
  TextArea,
  TextField,
} from '../ui/kit'
import { useToast } from '../ui/toast'
import { t } from '../i18n'

type Rules = components['schemas']['ShopSettingsOut']

export function Settings() {
  const rules = useQuery({
    queryKey: ['shop', 'settings'],
    queryFn: () => unwrap(api.GET('/v1/admin/settings')),
  })
  return (
    <>
      <PageHeader title={t('Settings')} subtitle={t('How the shop takes orders.')} />
      {rules.isPending ? (
        <Spinner />
      ) : rules.isError ? (
        <ErrorNote error={rules.error} onRetry={() => void rules.refetch()} />
      ) : (
        <SettingsForm key={JSON.stringify(rules.data)} rules={rules.data} />
      )}
    </>
  )
}

/** "380015, 380051" → ["380015", "380051"]; null when something is not a 6-digit pincode. */
export function parsePincodes(text: string): string[] | null {
  const parts = text.split(/[\s,]+/).filter(Boolean)
  return parts.every((part) => /^\d{6}$/.test(part)) ? [...new Set(parts)] : null
}

function SettingsForm({ rules }: { rules: Rules }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    name: rules.name,
    is_open: rules.is_open,
    opens: rules.opens_at.slice(0, 5),
    closes: rules.closes_at.slice(0, 5),
    delivery_enabled: rules.delivery_enabled,
    pickup_enabled: rules.pickup_enabled,
    cod_enabled: rules.cod_enabled,
    online_payment_enabled: rules.online_payment_enabled,
    phone: rules.phone ?? '',
    address: rules.address ?? '',
    fee: fromPaise(rules.delivery_fee_paise),
    freeAbove: fromPaise(rules.free_delivery_above_paise),
    minimum: fromPaise(rules.min_order_paise),
    pincodes: rules.delivery_pincodes.join(', '),
    window: String(rules.payment_window_minutes),
  })
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const fee = toPaise(form.fee || '0')
  const minimum = toPaise(form.minimum || '0')
  const freeAbove = form.freeAbove.trim() === '' ? null : toPaise(form.freeAbove)
  const freeAboveBad = form.freeAbove.trim() !== '' && freeAbove === null
  const pincodes = parsePincodes(form.pincodes)
  const minutes = Number(form.window)
  const windowOk = Number.isInteger(minutes) && minutes >= 5 && minutes <= 120
  const nameOk = form.name.trim() !== ''
  const hoursOk = form.opens !== '' && form.closes !== '' && form.opens !== form.closes
  const valid =
    nameOk &&
    hoursOk &&
    fee !== null &&
    minimum !== null &&
    !freeAboveBad &&
    pincodes !== null &&
    windowOk

  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PATCH('/v1/admin/settings', {
          body: {
            name: form.name.trim(),
            is_open: form.is_open,
            opens_at: form.opens,
            closes_at: form.closes,
            delivery_enabled: form.delivery_enabled,
            pickup_enabled: form.pickup_enabled,
            cod_enabled: form.cod_enabled,
            online_payment_enabled: form.online_payment_enabled,
            phone: form.phone.trim() || null,
            address: form.address.trim() || null,
            delivery_fee_paise: fee ?? 0,
            free_delivery_above_paise: freeAbove,
            min_order_paise: minimum ?? 0,
            delivery_pincodes: pincodes ?? [],
            payment_window_minutes: minutes,
          },
        }),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(['shop', 'settings'], saved)
      // The name is shown in the frame, which reads it from the staff role.
      void queryClient.invalidateQueries({ queryKey: ['staff-role'] })
      toast.done(t('Settings saved'))
    },
    onError: toast.failed,
  })

  return (
    <form
      className="grid gap-5 lg:grid-cols-2"
      onSubmit={(event: SyntheticEvent) => {
        event.preventDefault()
        if (valid) save.mutate()
      }}
    >
      <Card className="space-y-4 p-5">
        <h2 className="text-lg font-bold">{t('Taking orders')}</h2>
        <TextField
          label={t('Shop name')}
          hint={t('Shown in the customer app and on this dashboard.')}
          required
          maxLength={200}
          error={nameOk ? null : t('The shop needs a name.')}
          value={form.name}
          onChange={(event) => set('name', event.target.value)}
        />
        <Switch
          label={t('Shop is open')}
          hint={
            <>
              <span className="block">
                {t(
                  "Off: stops taking orders (a holiday, an event, or any reason the shop is closed for a while). Customers can look at the items but can't order.",
                )}
              </span>
              <span className="block">
                {t('On: customers can order at any time, whatever the opening and closing times.')}
              </span>
            </>
          }
          checked={form.is_open}
          onChange={(checked) => set('is_open', checked)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('Opens at')}
            type="time"
            required
            value={form.opens}
            onChange={(event) => set('opens', event.target.value)}
          />
          <TextField
            label={t('Closes at')}
            type="time"
            required
            error={hoursOk ? null : t('Opening and closing times must differ')}
            value={form.closes}
            onChange={(event) => set('closes', event.target.value)}
          />
        </div>
        <Switch
          label={t('Home delivery')}
          checked={form.delivery_enabled}
          onChange={(checked) => set('delivery_enabled', checked)}
        />
        <Switch
          label={t('Shop pickup')}
          checked={form.pickup_enabled}
          onChange={(checked) => set('pickup_enabled', checked)}
        />
        <Switch
          label={t('Cash on delivery / pay at the shop')}
          checked={form.cod_enabled}
          onChange={(checked) => set('cod_enabled', checked)}
        />
        <Switch
          label={t('Online payment')}
          checked={form.online_payment_enabled}
          onChange={(checked) => set('online_payment_enabled', checked)}
        />
        <TextField
          label={t('Minutes to pay online')}
          hint={t('An unpaid online order is cancelled after this long (5 to 120).')}
          inputMode="numeric"
          error={windowOk ? null : t('Enter a whole number from 5 to 120')}
          value={form.window}
          onChange={(event) => set('window', event.target.value)}
        />
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="text-lg font-bold">{t('Delivery and charges')}</h2>
        <TextField
          label={t('Delivery fee ₹')}
          inputMode="decimal"
          error={fee === null ? t('Enter an amount like 20') : null}
          value={form.fee}
          onChange={(event) => set('fee', event.target.value)}
        />
        <TextField
          label={t('Free delivery above ₹')}
          hint={t('Blank: the fee always applies.')}
          inputMode="decimal"
          error={freeAboveBad ? t('Enter an amount like 500') : null}
          value={form.freeAbove}
          onChange={(event) => set('freeAbove', event.target.value)}
        />
        <TextField
          label={t('Minimum order ₹')}
          inputMode="decimal"
          error={minimum === null ? t('Enter an amount like 100') : null}
          value={form.minimum}
          onChange={(event) => set('minimum', event.target.value)}
        />
        <TextArea
          label={t('Delivery pincodes')}
          placeholder={t(
            'Home delivery only to these pincodes, for example: 380015, 380051, 380054. Customers elsewhere can still pick up from the shop.',
          )}
          hint={t('Separate with commas. Leave blank to deliver to every pincode.')}
          error={pincodes === null ? t('Each pincode is 6 digits') : null}
          value={form.pincodes}
          onChange={(event) => set('pincodes', event.target.value)}
        />
      </Card>

      <Card className="space-y-4 p-5 lg:col-span-2">
        <h2 className="text-lg font-bold">{t('Shown to customers')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('Phone')}
            type="tel"
            maxLength={32}
            value={form.phone}
            onChange={(event) => set('phone', event.target.value)}
          />
          <TextField
            label={t('Shop address')}
            maxLength={500}
            value={form.address}
            onChange={(event) => set('address', event.target.value)}
          />
        </div>
      </Card>

      <div className="lg:col-span-2">
        <Button type="submit" variant="primary" busy={save.isPending} disabled={!valid}>
          {t('Save settings')}
        </Button>
      </div>
    </form>
  )
}
