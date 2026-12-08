import { useMutation, useQueryClient } from '@tanstack/react-query'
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
  Spinner,
  Switch,
  TextField,
} from '../ui/kit'
import { useToast } from '../ui/toast'
import { useCategories } from './Items'

type Category = components['schemas']['AdminCategory']

export function Categories() {
  const { storeId } = useStore()
  const categories = useCategories(storeId)
  const [editing, setEditing] = useState<Category | 'new' | null>(null)

  return (
    <>
      <PageHeader title="Categories" subtitle="A lower number shows first in the app.">
        <Button variant="primary" onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden /> New category
        </Button>
      </PageHeader>
      <Card>
        {categories.isPending ? (
          <Spinner />
        ) : categories.isError ? (
          <div className="p-4">
            <ErrorNote error={categories.error} onRetry={() => void categories.refetch()} />
          </div>
        ) : categories.data.length === 0 ? (
          <Empty title="No categories yet">
            They are created by the first sync, or add one here.
          </Empty>
        ) : (
          <ul className="divide-y divide-line">
            {categories.data.map((category) => (
              <li key={category.id}>
                <button
                  type="button"
                  onClick={() => setEditing(category)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-pearl"
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-mint text-xs font-bold text-evergreen">
                    {category.sort_order}
                  </span>
                  <span className="flex-1">
                    <span className="block font-medium">{category.name}</span>
                    {category.external_id && (
                      <span className="block text-xs text-muted">
                        Billing software group: {category.external_id}
                      </span>
                    )}
                  </span>
                  {!category.is_active && <Badge>Hidden</Badge>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {editing && (
        <CategoryDialog
          category={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function CategoryDialog({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const { storeId } = useStore()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [name, setName] = useState(category?.name ?? '')
  const [order, setOrder] = useState(String(category?.sort_order ?? 0))
  const [active, setActive] = useState(category?.is_active ?? true)
  const [image, setImage] = useState({
    path: category?.image_path ?? null,
    url: category?.image_url ?? null,
  })
  const orderOk = /^\d{1,6}$/.test(order.trim())
  const done = async (text: string) => {
    await queryClient.invalidateQueries({ queryKey: ['store', storeId, 'categories'] })
    toast.done(text)
    onClose()
  }

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(),
        sort_order: Number(order),
        is_active: active,
        image_path: image.path,
      }
      return category
        ? unwrap(
            api.PATCH('/v1/admin/stores/{store_id}/categories/{category_id}', {
              params: { path: { store_id: storeId, category_id: category.id } },
              body,
            }),
          )
        : unwrap(
            api.POST('/v1/admin/stores/{store_id}/categories', {
              params: { path: { store_id: storeId } },
              body,
            }),
          )
    },
    onSuccess: () => done(category ? 'Category saved' : 'Category added'),
    onError: toast.failed,
  })
  const remove = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/v1/admin/stores/{store_id}/categories/{category_id}', {
          params: { path: { store_id: storeId, category_id: id } },
        }),
      ),
    onSuccess: () => done('Category deleted'),
    onError: toast.failed,
  })

  return (
    <Dialog title={category ? 'Edit category' : 'New category'} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          if (name.trim() && orderOk) save.mutate()
        }}
      >
        <ImagePicker
          storeId={storeId}
          url={image.url}
          onUploaded={(uploaded) => setImage(uploaded)}
        />
        <TextField
          label="Name shown in app"
          required
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          label="Sort order"
          hint="Lower number shows first."
          inputMode="numeric"
          error={orderOk ? null : 'Enter a whole number'}
          value={order}
          onChange={(event) => setOrder(event.target.value)}
        />
        <Switch label="Show in app" checked={active} onChange={setActive} />
        <DialogActions>
          {category && (
            <Button
              variant="danger"
              className="mr-auto"
              busy={remove.isPending}
              onClick={() => {
                if (
                  window.confirm(`Delete "${category.name}"? Its items stay, without a category.`)
                ) {
                  remove.mutate(category.id)
                }
              }}
            >
              Delete
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
