import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState, type SyntheticEvent } from 'react'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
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
import { t } from '../i18n'

type Category = components['schemas']['AdminCategory']

export function Categories() {
  const categories = useCategories()
  const [editing, setEditing] = useState<Category | 'new' | null>(null)

  return (
    <>
      <PageHeader title={t('Categories')} subtitle={t('A lower number shows first in the app.')}>
        <Button variant="primary" onClick={() => setEditing('new')}>
          <Plus className="size-4" aria-hidden /> {t('New category')}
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
          <Empty title={t('No categories yet')}>
            {t('They are created by the first sync, or add one here.')}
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
                        {t('Billing software group: {id}', { id: category.external_id })}
                      </span>
                    )}
                  </span>
                  {!category.is_active && <Badge>{t('Hidden')}</Badge>}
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
    await queryClient.invalidateQueries({ queryKey: ['shop', 'categories'] })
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
            api.PATCH('/v1/admin/categories/{category_id}', {
              params: { path: { category_id: category.id } },
              body,
            }),
          )
        : unwrap(
            api.POST('/v1/admin/categories', {
              body,
            }),
          )
    },
    onSuccess: () => done(category ? t('Category saved') : t('Category added')),
    onError: toast.failed,
  })
  const remove = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/v1/admin/categories/{category_id}', {
          params: { path: { category_id: id } },
        }),
      ),
    onSuccess: () => done(t('Category deleted')),
    onError: toast.failed,
  })

  return (
    <Dialog title={category ? t('Edit category') : t('New category')} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event: SyntheticEvent) => {
          event.preventDefault()
          if (name.trim() && orderOk) save.mutate()
        }}
      >
        <ImagePicker url={image.url} onUploaded={(uploaded) => setImage(uploaded)} />
        <TextField
          label={t('Name shown in app')}
          required
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          label={t('Sort order')}
          hint={t('Lower number shows first.')}
          inputMode="numeric"
          error={orderOk ? null : t('Enter a whole number')}
          value={order}
          onChange={(event) => setOrder(event.target.value)}
        />
        <Switch label={t('Show in app')} checked={active} onChange={setActive} />
        <DialogActions>
          {category && (
            <Button
              variant="danger"
              className="mr-auto"
              busy={remove.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    t('Delete "{name}"? Its items stay, without a category.', {
                      name: category.name,
                    }),
                  )
                ) {
                  remove.mutate(category.id)
                }
              }}
            >
              {t('Delete')}
            </Button>
          )}
          <Button onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" variant="primary" busy={save.isPending}>
            {t('Save')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
