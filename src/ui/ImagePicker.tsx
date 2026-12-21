import { ImagePlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { uploadImage } from '../api/client'
import { Button } from './kit'
import { useToast } from './toast'
import { t } from '../i18n'

const MAX_BYTES = 5 * 1024 * 1024

/** Uploads a picture as soon as it is chosen and hands back its stored path. */
export function ImagePicker({
  url,
  onUploaded,
  wide = false,
}: {
  url: string | null
  onUploaded: (image: { path: string; url: string }) => void
  wide?: boolean
}) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function choose(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_BYTES) {
      toast.failed(new Error(t('That picture is larger than 5 MB.')))
      return
    }
    setBusy(true)
    try {
      onUploaded(await uploadImage(file))
    } catch (error) {
      toast.failed(error)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="flex items-center gap-4">
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-pearl ${
          wide ? 'h-24 w-48' : 'size-24'
        }`}
      >
        {url ? (
          <img src={url} alt="" className="size-full object-cover" />
        ) : (
          <ImagePlus className="size-6 text-faint" aria-hidden />
        )}
      </div>
      <div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={t('Picture file')}
          onChange={(event) => void choose(event.target.files?.[0])}
        />
        <Button busy={busy} onClick={() => input.current?.click()}>
          {url ? t('Change picture') : t('Add picture')}
        </Button>
        <p className="mt-1 text-xs text-muted">JPG, PNG or WebP, up to 5 MB.</p>
      </div>
    </div>
  )
}
