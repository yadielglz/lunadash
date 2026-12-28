import { useEffect, useState } from 'react'
import { Check, Copy, Download, Printer, Share } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { printLetterLandscape, type ShareImage } from '../../lib/shareImage'

export function ImagePreview({ image, title, letterLandscape = false, onClose }: {
  image: ShareImage | null
  title: string
  /** Adds Print, for images laid out as an 11 x 8.5 page. */
  letterLandscape?: boolean
  onClose: () => void
}) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const canShare = Boolean(image && typeof navigator.share === 'function' && navigator.canShare?.({ files: [image.file] }))
  const canCopy = typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write)

  useEffect(() => {
    setCopied(false)
    setError('')
  }, [image])

  const share = async () => {
    if (!image) return
    setError('')
    try {
      await navigator.share({ files: [image.file] })
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) setError('Could not share the image. Download it instead.')
    }
  }

  const copy = async () => {
    if (!image) return
    setError('')
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image.file })])
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Could not copy the image. Download it instead.')
    }
  }

  const print = () => {
    if (!image) return
    setError('')
    if (!printLetterLandscape(image, title)) setError('Pop-up blocked. Allow pop-ups to print, or download the image.')
  }

  return (
    <Modal open={Boolean(image)} title={title} size={letterLandscape ? 'xl' : 'md'} onClose={onClose} contentClassName="min-h-0 overscroll-contain p-4">
      {image && (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            {letterLandscape && <Button variant="primary" className="min-h-11 flex-1" icon={<Printer size={15} />} onClick={print}>Print</Button>}
            {canShare && <Button variant={letterLandscape ? 'secondary' : 'primary'} className="min-h-11 flex-1" icon={<Share size={15} />} onClick={share}>Share</Button>}
            {canCopy && (
              <Button variant={canShare || letterLandscape ? 'secondary' : 'primary'} className="min-h-11 flex-1" icon={copied ? <Check size={15} /> : <Copy size={15} />} onClick={copy}>
                {copied ? 'Copied' : 'Copy'}
              </Button>
            )}
            <a
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold text-[var(--text)] hover:bg-[var(--reveal-bg)]"
              href={image.dataUrl}
              download={image.file.name}
            >
              <Download size={15} /> Download
            </a>
          </div>
          {error && <p role="alert" className="mb-3 text-sm text-[var(--status-danger-text)]">{error}</p>}
          <img src={image.dataUrl} alt={title} className="mx-auto block h-auto w-full rounded-lg border border-[var(--border)]" />
        </>
      )}
    </Modal>
  )
}
