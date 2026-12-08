import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
import { useStore } from '../app/store'
import { fromPaise, qty, rupees, toPaise } from '../lib/format'
import { ImagePicker } from '../ui/ImagePicker'
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogActions,
  Empty,
  ErrorNote,
  PageHeader,
  SelectField,
  Spinner,
  Switch,
  TextArea,
  TextField,
} from '../ui/kit'
import { useToast } from '../ui/toast'

type Item = components['schemas']['AdminItem']
type Show = 'all' | 'hidden' | 'offers'

export function useCategories(storeId: string) {
  return useQuery({
    queryKey: ['store', storeId, 'categories'],
    queryFn: () =>
      unwrap(
        api.GET('/v1/admin/stores/{store_id}/categories', {
          params: { path: { store_id: storeId } },
        }),
      ),
  })
}

export function Items() {
  const { storeId } = useStore()
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const categories = useCategories(storeId)

  const items = useInfiniteQuery({
    queryKey: ['store', storeId, 'items', search, categoryId, show],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/v1/admin/stores/{store_id}/items', {
          params: {
            path: { store_id: storeId },
            query: {
              q: search || undefined,
              category_id: categoryId || undefined,
              is_active: show === 'hidden' ? false : undefined,
              featured: show === 'offers' ? true : undefined,
              cursor: pageParam,
              limit: 50,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })
  const rows = items.data?.pages.flatMap((page) => page.items) ?? []
  const categoryName = new Map((categories.data ?? []).map((c) => [c.id, c.name]))

  return (
    <>
      <PageHeader title="Items">
        <Button variant="primary" onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden /> Add item
        </Button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form
          role="search"
          className="relative"
          onSubmit={(event: SyntheticEvent) => {
            event.preventDefault()
            setSearch(typed.trim())
          }}
        >
          <Search className="absolute left-3 top-2.5 size-5 text-faint" aria-hidden />
          <input
            type="search"
            aria-label="Search items"
            placeholder="Name or barcode"
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value)
              if (event.target.value === '') setSearch('')
            }}
            className="h-10 w-64 rounded-full border border-line bg-white pl-10 pr-4 text-sm"
          />
        </form>
        <select
          aria-label="Category"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          className="h-10 rounded-full border border-line bg-white px-3 text-sm"
        >
          <option value="">All categories</option>
          {(categories.data ?? []).map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        {(
          [
            ['all', 'All'],
            ['offers', 'Offers'],
            ['hidden', 'Hidden'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={show === value}
            onClick={() => setShow(value)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${
              show === value
                ? 'border-evergreen bg-evergreen text-white'
                : 'border-line bg-white hover:bg-pearl'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <Card>
        {items.isPending ? (
          <Spinner />
        ) : items.isError ? (
          <div className="p-4">
            <ErrorNote error={items.error} onRetry={() => void items.refetch()} />
          </div>
        ) : rows.length === 0 ? (
          <Empty title="No items found">
            Items arrive from the billing software at the next sync, or add one here.
          </Empty>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setEditing(item)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-pearl"
                >
                  <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-pearl text-[10px] text-faint">
                    {item.image_url ? (
                      <img src={item.image_url} alt="" className="size-full object-cover" />
                    ) : (
                      'No photo'
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{item.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {[
                        item.unit,
                        item.brand,
                        item.category_id ? categoryName.get(item.category_id) : 'No category',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="hidden flex-wrap justify-end gap-1 sm:flex">
                    {item.discontinued && <Badge tone="bad">Gone from billing</Badge>}
                    {!item.is_active && <Badge>Hidden</Badge>}
                    {item.is_featured && <Badge tone="warn">Offer</Badge>}
                    {Number(item.stock) <= 0 && <Badge tone="bad">Out of stock</Badge>}
                  </span>
                  <span className="w-20 text-right text-sm text-muted">
                    Stock {qty(item.stock)}
                  </span>
                  <span className="w-20 text-right font-semibold">{rupees(item.price_paise)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {items.hasNextPage && (
          <div className="border-t border-line p-3 text-center">
            <Button busy={items.isFetchingNextPage} onClick={() => void items.fetchNextPage()}>
              Show more
            </Button>
          </div>
        )}
      </Card>

      {editing && (
        <ItemDialog
          item={editing === 'new' ? null : editing}
          categories={categories.data ?? []}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function ItemDialog({
  item,
  categories,
  onClose,
}: {
  item: Item | null
  categories: components['schemas']['AdminCategory'][]
  onClose: () => void
}) {
  const { storeId } = useStore()
  const toast = useToast()
  const queryClient = useQueryClient()
  // The billing software owns these fields of the items it sent.
  const synced = item?.source === 'sync'
  const [form, setForm] = useState({
    name: item?.name ?? '',
    barcode: item?.barcode ?? '',
    brand: item?.brand ?? '',
    unit: item?.unit ?? '',
    price: fromPaise(item?.price_paise),
    mrp: fromPaise(item?.mrp_paise),
    stock: item ? qty(item.stock) : '0',
    description: item?.description ?? '',
    category_id: item?.category_id ?? '',
    is_active: item?.is_active ?? true,
    is_featured: item?.is_featured ?? false,
    image_path: item?.image_path ?? null,
    image_url: item?.image_url ?? null,
  })
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }))
  const price = toPaise(form.price)
  const mrp = form.mrp.trim() === '' ? price : toPaise(form.mrp)
  const stockOk = /^-?\d+(\.\d{1,3})?$/.test(form.stock.trim())

  const save = useMutation({
    mutationFn: () => {
      const ours = {
        description: form.description.trim() || null,
        category_id: form.category_id || null,
        is_active: form.is_active,
        is_featured: form.is_featured,
        image_path: form.image_path,
      }
      const theirs = {
        name: form.name.trim(),
        barcode: form.barcode.trim() || null,
        brand: form.brand.trim() || null,
        unit: form.unit.trim() || null,
        price_paise: price ?? 0,
        mrp_paise: mrp ?? price ?? 0,
        stock: form.stock.trim(),
      }
      if (!item) {
        return unwrap(
          api.POST('/v1/admin/stores/{store_id}/items', {
            params: { path: { store_id: storeId } },
            body: { ...theirs, ...ours, gst_rate: 0 },
          }),
        )
      }
      return unwrap(
        api.PATCH('/v1/admin/stores/{store_id}/items/{item_id}', {
          params: { path: { store_id: storeId, item_id: item.id } },
          body: synced ? ours : { ...theirs, ...ours },
        }),
      )
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['store', storeId, 'items'] })
      toast.done(item ? 'Item saved' : 'Item added')
      onClose()
    },
    onError: toast.failed,
  })
  const valid = form.name.trim() !== '' && price !== null && mrp !== null && stockOk

  return (
    <Dialog title={item ? 'Edit item' : 'Add item'} wide onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          if (valid) save.mutate()
        }}
      >
        {synced && (
          <p className="rounded-lg bg-mint px-3 py-2 text-sm text-evergreen">
            This item comes from the billing software. Its name, price and stock are changed there;
            the rest is yours to set.
          </p>
        )}
        <ImagePicker
          storeId={storeId}
          url={form.image_url}
          onUploaded={(image) =>
            setForm((c) => ({ ...c, image_path: image.path, image_url: image.url }))
          }
        />
        <TextField
          label="Name"
          required
          maxLength={300}
          disabled={synced}
          value={form.name}
          onChange={(event) => set('name', event.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Selling price ₹"
            inputMode="decimal"
            required
            disabled={synced}
            error={form.price && price === null ? 'Enter an amount like 27.50' : null}
            value={form.price}
            onChange={(event) => set('price', event.target.value)}
          />
          <TextField
            label="MRP ₹"
            inputMode="decimal"
            disabled={synced}
            hint="Blank: same as the price."
            error={form.mrp && mrp === null ? 'Enter an amount like 30' : null}
            value={form.mrp}
            onChange={(event) => set('mrp', event.target.value)}
          />
          <TextField
            label="Stock"
            inputMode="decimal"
            disabled={synced}
            error={stockOk ? null : 'Enter a number'}
            value={form.stock}
            onChange={(event) => set('stock', event.target.value)}
          />
          <TextField
            label="Pack size"
            placeholder="500 g"
            maxLength={50}
            disabled={synced}
            value={form.unit}
            onChange={(event) => set('unit', event.target.value)}
          />
          <TextField
            label="Brand"
            maxLength={200}
            disabled={synced}
            value={form.brand}
            onChange={(event) => set('brand', event.target.value)}
          />
          <TextField
            label="Barcode"
            maxLength={64}
            disabled={synced}
            value={form.barcode}
            onChange={(event) => set('barcode', event.target.value)}
          />
        </div>
        <SelectField
          label="Category"
          value={form.category_id}
          onChange={(event) => set('category_id', event.target.value)}
        >
          <option value="">None</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </SelectField>
        <TextArea
          label="Description shown in app"
          maxLength={2000}
          value={form.description}
          onChange={(event) => set('description', event.target.value)}
        />
        <Switch
          label="Visible in customer app"
          checked={form.is_active}
          onChange={(checked) => set('is_active', checked)}
        />
        <Switch
          label='Show in "Best offers"'
          checked={form.is_featured}
          onChange={(checked) => set('is_featured', checked)}
        />
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending} disabled={!valid}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
