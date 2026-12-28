import { toPng } from 'html-to-image'

export interface ShareImage {
  dataUrl: string
  file: File
}

/** Same size and sharpness from every device, so a desktop image reads as well as a phone one. */
export async function renderImage(node: HTMLElement, fileName: string, pixelRatio = 3): Promise<ShareImage> {
  await document.fonts?.ready
  const dataUrl = await toPng(node, {
    cacheBust: true,
    width: node.offsetWidth,
    height: node.offsetHeight,
    pixelRatio,
    backgroundColor: '#ffffff',
  })
  const blob = await (await fetch(dataUrl)).blob()
  return { dataUrl, file: new File([blob], fileName, { type: 'image/png' }) }
}

/** Opens the print dialog with the image filling one landscape letter page. False if pop-ups are blocked. */
export function printLetterLandscape(image: ShareImage, title: string) {
  const win = window.open('', '_blank')
  if (!win) return false
  win.document.write(`<!doctype html><html><head><style>
    @page { size: 11in 8.5in; margin: 0; }
    html, body { margin: 0; background: white; }
    img { display: block; width: 11in; height: 8.49in; }
  </style></head><body></body></html>`)
  win.document.close()
  win.document.title = title
  const img = win.document.createElement('img')
  img.onload = () => { win.focus(); win.print() }
  img.src = image.dataUrl
  win.document.body.append(img)
  return true
}
