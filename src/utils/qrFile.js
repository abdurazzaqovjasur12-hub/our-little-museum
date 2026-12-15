// Saving a QR code as a file. Both formats are drawn from the same module matrix as the
// code on the screen, so a downloaded file always matches what is shown.
import { qrToSvg } from './qr.js'

const MARGIN = 4 // quiet zone, in modules

/** A sharp PNG about `pixels` wide, whole pixels per module so the edges stay crisp. */
export function qrToPngBlob({ size, modules }, pixels = 1024) {
  const total = size + MARGIN * 2
  const scale = Math.max(1, Math.round(pixels / total))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = total * scale
  const g = canvas.getContext('2d')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = '#000000'
  modules.forEach((row, y) =>
    row.forEach((dark, x) => dark && g.fillRect((x + MARGIN) * scale, (y + MARGIN) * scale, scale, scale))
  )
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Rasmni tayyorlab bo'lmadi."))), 'image/png')
  )
}

export const qrToSvgBlob = (qr) => new Blob([qrToSvg(qr)], { type: 'image/svg+xml' })

export function downloadBlob(blob, filename) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
