import { invokeFunction } from './supabase'
import type { SheetReading } from './scheduleImport'

// The reader shrinks anything larger, so sending more only makes the upload slower.
const MAX_EDGE = 2576

async function decode(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } catch {
    throw new Error('This device cannot open that photo. Try a JPEG or a screenshot of it.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Shrinks a photo and turns it upright, as a JPEG data URL. */
export async function preparePhoto(file: File): Promise<string> {
  const image = await decode(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.naturalWidth * scale)
  canvas.height = Math.round(image.naturalHeight * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The photo could not be prepared.')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

export function readSchedulePhoto(storeCode: string, photo: string) {
  return invokeFunction<SheetReading>(
    'read-schedule-photo',
    { storeCode, image: photo.slice(photo.indexOf(',') + 1) },
    'The photo could not be read.',
  )
}
