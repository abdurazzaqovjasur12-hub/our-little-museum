// Shrinks photos before they are stored, so phones stay fast and storage stays small.
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_FILE = 30 * 1024 * 1024

export const ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'

function decode(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    const done = (action, value) => {
      URL.revokeObjectURL(url)
      action(value)
    }
    image.onload = () => done(resolve, image) // EXIF rotation is applied by the browser
    image.onerror = () => done(reject, new Error("Rasmni ochib bo'lmadi. Fayl buzilgan bo'lishi mumkin."))
    image.src = url
  })
}

const encode = (canvas, type, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality))

async function resize(image, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const g = canvas.getContext('2d')
  g.fillStyle = '#f7f1e6' // behind transparent PNGs
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, canvas.width, canvas.height)

  // Safari cannot write WebP and silently returns PNG, so fall back to JPEG.
  let blob = await encode(canvas, 'image/webp', quality)
  if (blob?.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg', quality)
  if (!blob) throw new Error("Rasmni tayyorlab bo'lmadi.")
  return blob
}

export async function processImage(file) {
  const named = /\.(jpe?g|png|webp)$/i.test(file.name ?? '')
  if (!TYPES.includes(file.type) && !(file.type === '' && named)) {
    throw new Error('Faqat JPG, JPEG, PNG yoki WEBP rasm tanlang.')
  }
  if (file.size > MAX_FILE) throw new Error('Rasm juda katta (30 MB dan oshmasin).')
  const image = await decode(file)
  return { photo: await resize(image, 1600, 0.84), thumb: await resize(image, 320, 0.8) }
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export function dataUrlToBlob(url) {
  const [head, body] = url.split(',')
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type: head.slice(5, head.indexOf(';')) })
}
