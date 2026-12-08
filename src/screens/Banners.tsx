import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
import { useStore } from '../app/store'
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
  TextField,
} from '../ui/kit'
import { useToast } from '../ui/toast'
import { useCategories } from './Items'

type Banner = components['schemas']['AdminBanner']

export function Banners() {
  const { storeId } = useStore()
  const [editing, setEditing] = useState<Banner | 'new' | null>(null)
  const categories = useCategories(storeId)
  const banners = useQuery({
    queryKey: ['store', storeId, 'banners'],
    queryFn: () =>
      unwrap(
        api.GET('/v1/admin/stores/{store_id}/banners', { params: { path: { store_id: storeId } } }),
      ),
  })
  const categoryName = new Map((categories.data ?? []).map((c) => [c.id, c.name]))

  return (
    <>
      <PageHeader title="Banners" subtitle="The wide pictures at the top of the app's home screen.">
        <Button variant="primary" onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden /> New banner
        </Button>
      </PageHeader>
      {banners.isPending ? (
        <Spinner />
      ) : banners.isError ? (
        <ErrorNote error={banners.error} onRetry={() => void banners.refetch()} />
      ) : banners.data.length === 0 ? (
        <Card>
          <Empty title="No banners yet" />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {banners.data.map((banner) => (
            <button
              key={banner.id}
              type="button"
              onClick={() => setEditing(banner)}
              className="overflow-hidden rounded-2xl border border-line bg-white text-left hover:border-teal"
            >
              <img src={banner.image_url} alt="" className="aspect-[2/1] w-full object-cover" />
              <span className="flex items-center gap-2 p-3 text-sm">
                <span className="flex size-6 items-center justify-center rounded-full bg-mint text-xs font-bold text-evergreen">
                  {banner.sort_order}
                </span>
                <span className="flex-1 truncate font-medium">{banner.title ?? 'No title'}</span>
                {banner.category_id && (
                  <span className="text-muted">
                    Opens {categoryName.get(banner.category_id) ?? 'a category'}
                  </span>
                )}
                {!banner.is_active && <Badge>Hidden</Badge>}
              </span>
            </button>
          ))}
        </div>
      )}
      {editing && (
        <BannerDialog
          banner={editing === 'new' ? null : editing}
          categories={categories.data ?? []}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function BannerDialog({
  banner,
  categories,
  onClose,
}: {
  banner: Banner | null
  categories: components['schemas']['AdminCategory'][]
  onClose: () => void
}) {
  const { storeId } = useStore()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(banner?.title ?? '')
  const [categoryId, setCategoryId] = useState(banner?.category_id ?? '')
  const [order, setOrder] = useState(String(banner?.sort_order ?? 0))
  const [active, setActive] = useState(banner?.is_active ?? true)
  const [image, setImage] = useState<{ path: string | null; url: string | null }>({
    path: banner?.image_path ?? null,
    url: banner?.image_url ?? null,
  })
  const orderOk = /^\d{1,6}$/.test(order.trim())
  const done = async (text: string) => {
    await queryClient.invalidateQueries({ queryKey: ['store', storeId, 'banners'] })
    toast.done(text)
    onClose()
  }

  const save = useMutation({
    mutationFn: () => {
      const path = image.path
      if (!path) throw new Error('Add a picture first.')
      const body = {
        image_path: path,
        title: title.trim() || null,
        category_id: categoryId || null,
        sort_order: Number(order),
        is_active: active,
      }
      return banner
        ? unwrap(
            api.PATCH('/v1/admin/stores/{store_id}/banners/{banner_id}', {
              params: { path: { store_id: storeId, banner_id: banner.id } },
              body,
            }),
          )
        : unwrap(
            api.POST('/v1/admin/stores/{store_id}/banners', {
              params: { path: { store_id: storeId } },
              body,
            }),
          )
    },
    onSuccess: () => done(banner ? 'Banner saved' : 'Banner added'),
    onError: toast.failed,
  })
  const remove = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/v1/admin/stores/{store_id}/banners/{banner_id}', {
          params: { path: { store_id: storeId, banner_id: id } },
        }),
      ),
    onSuccess: () => done('Banner deleted'),
    onError: toast.failed,
  })

  return (
    <Dialog title={banner ? 'Edit banner' : 'New banner'} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          if (orderOk) save.mutate()
        }}
      >
        <ImagePicker
          storeId={storeId}
          url={image.url}
          wide
          onUploaded={(uploaded) => setImage(uploaded)}
        />
        <TextField
          label="Title (optional)"
          maxLength={200}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <SelectField
          label="When tapped"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
        >
          <option value="">Nothing (just a picture)</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              Opens {category.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Order"
          hint="Lower number shows first."
          inputMode="numeric"
          error={orderOk ? null : 'Enter a whole number'}
          value={order}
          onChange={(event) => setOrder(event.target.value)}
        />
        <Switch label="Show in app" checked={active} onChange={setActive} />
        <DialogActions>
          {banner && (
            <Button
              variant="danger"
              className="mr-auto"
              busy={remove.isPending}
              onClick={() => {
                if (window.confirm('Delete this banner?')) remove.mutate(banner.id)
              }}
            >
              Delete
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending} disabled={!image.path}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
