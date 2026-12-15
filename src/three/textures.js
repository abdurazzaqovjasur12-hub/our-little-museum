import * as THREE from 'three'

// Every texture is painted on a canvas, so the museum needs no downloads.
function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d'), width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

export function woodFloor() {
  const texture = canvasTexture(512, 512, (g, w, h) => {
    const rand = random(7)
    const plank = w / 8
    for (let i = 0; i < 8; i++) {
      for (let y = -rand() * 200; y < h; y += 256) {
        g.fillStyle = `hsl(${24 + rand() * 7} 42% ${27 + rand() * 9}%)`
        g.fillRect(i * plank, y, plank, 256)
        g.fillStyle = 'rgba(30,15,5,0.55)'
        g.fillRect(i * plank, y, plank, 2)
      }
      g.fillRect(i * plank, 0, 2, h)
      for (let n = 0; n < 30; n++) {
        g.fillStyle = `rgba(40,20,8,${rand() * 0.16})`
        g.fillRect(i * plank + rand() * plank, rand() * h, 1, 20 + rand() * 90)
      }
    }
  })
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(4, 8)
  return texture
}

export function plaster() {
  return canvasTexture(256, 256, (g, w, h) => {
    const rand = random(19)
    g.fillStyle = '#e9ded0'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(130,108,84,0.08)'
      g.fillRect(rand() * w, rand() * h, 2, 2)
    }
  })
}

export function runner() {
  return canvasTexture(256, 1024, (g, w, h) => {
    g.fillStyle = '#6e2b2b'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#c9a45c'
    g.lineWidth = 5
    g.strokeRect(14, 14, w - 28, h - 28)
    g.lineWidth = 2
    g.strokeRect(28, 28, w - 56, h - 56)
  })
}

/** Soft contact shadow that keeps the panda grounded at every quality level. */
export function blob() {
  return canvasTexture(64, 64, (g, w, h) => {
    const shade = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2)
    shade.addColorStop(0, 'rgba(0,0,0,0.5)')
    shade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = shade
    g.fillRect(0, 0, w, h)
  })
}

export function lightWash() {
  return canvasTexture(128, 128, (g, w, h) => {
    const glow = g.createRadialGradient(w / 2, 0, 4, w / 2, h * 0.3, h * 0.72)
    glow.addColorStop(0, 'rgba(255,214,150,0.75)')
    glow.addColorStop(0.55, 'rgba(255,200,130,0.22)')
    glow.addColorStop(1, 'rgba(255,200,130,0)')
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
  })
}

export function plaque(title) {
  return canvasTexture(384, 96, (g, w, h) => {
    g.fillStyle = '#c9a45c'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#2a1c10'
    g.font = '600 32px Lora, Georgia, serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(title, w / 2, h / 2, w - 24)
  })
}

/** Splits text into lines that fit `maxWidth` as measured by the canvas. */
function wrapLines(g, text, maxWidth) {
  const lines = []
  let line = ''
  for (let word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word
    if (g.measureText(joined).width <= maxWidth) {
      line = joined
      continue
    }
    if (line) lines.push(line)
    // A single word wider than the plate is cut into pieces.
    while (g.measureText(word).width > maxWidth) {
      let cut = word.length - 1
      while (cut > 1 && g.measureText(word.slice(0, cut)).width > maxWidth) cut--
      lines.push(word.slice(0, cut))
      word = word.slice(cut)
    }
    line = word
  }
  if (line) lines.push(line)
  return lines
}

/** The quote card that hangs under a picture. The text shrinks until it fits. */
export function quoteCard(text) {
  return canvasTexture(1024, 256, (g, w, h) => {
    g.fillStyle = '#f7f0e2'
    g.fillRect(0, 0, w, h)
    g.strokeStyle = '#b98d45'
    g.lineWidth = 4
    g.strokeRect(10, 10, w - 20, h - 20)
    g.fillStyle = '#3a2a1c'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    let size = 54
    let lines
    do {
      size -= 2
      g.font = `italic ${size}px Lora, Georgia, serif`
      lines = wrapLines(g, `“${text}”`, w - 90)
    } while (lines.length * size * 1.3 > h - 40 && size > 28)
    const step = size * 1.3
    lines.forEach((line, i) => g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * step))
  })
}

/** A painted landscape used until a real photo is supplied. */
export function painting(seed) {
  return canvasTexture(512, 384, (g, w, h) => {
    const rand = random(seed * 977 + 13)
    const hue = [18, 205, 265, 140, 340, 45][seed % 6]
    const night = seed % 3 === 2
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, `hsl(${hue + 20} 45% ${night ? 16 : 62}%)`)
    sky.addColorStop(1, `hsl(${hue - 15} 70% ${night ? 40 : 84}%)`)
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)

    if (night) {
      g.fillStyle = '#fff6dc'
      for (let i = 0; i < 90; i++) g.fillRect(rand() * w, rand() * h * 0.6, 2, 2)
    }
    g.fillStyle = night ? '#f6efd8' : '#ffe2a6'
    g.beginPath()
    g.arc(w * (0.2 + rand() * 0.6), h * (0.22 + rand() * 0.2), 28 + rand() * 22, 0, Math.PI * 2)
    g.fill()

    for (let layer = 0; layer < 3; layer++) {
      const base = h * (0.55 + layer * 0.13)
      g.fillStyle = `hsl(${hue + layer * 14} ${28 + layer * 8}% ${(night ? 26 : 52) - layer * 9}%)`
      g.beginPath()
      g.moveTo(0, h)
      g.lineTo(0, base)
      for (let x = 0; x < w; x += 128) {
        g.quadraticCurveTo(x + 64, base - 90 + rand() * 130, x + 128, base - 20 + rand() * 40)
      }
      g.lineTo(w, h)
      g.fill()
    }
  })
}

/** Placeholder shown for the moment a photo is loading. */
export function blank() {
  return canvasTexture(4, 4, (g, w, h) => {
    g.fillStyle = '#d9cfc0'
    g.fillRect(0, 0, w, h)
  })
}

const PHOTO_SIDE = 768

/** The texture's size for a photo: long side 768, proportions kept within 0.6 to 1.9. */
function textureSize(imageWidth, imageHeight) {
  const aspect = Math.min(1.9, Math.max(0.6, imageWidth / imageHeight))
  const width = Math.round(aspect >= 1 ? PHOTO_SIDE : PHOTO_SIDE * aspect)
  return { aspect, width, height: Math.round(width / aspect) }
}

/** Opens a picture. Where the browser can, it is decoded straight to a small size, which saves a phone's memory. */
async function openPicture(url) {
  if (typeof createImageBitmap === 'function') {
    try {
      const response = await fetch(url, { mode: 'cors' })
      if (!response.ok) throw new Error(String(response.status))
      const blob = await response.blob()
      const probe = await createImageBitmap(blob)
      const { width, height } = probe
      probe.close()
      const { width: tw, height: th } = textureSize(width, height)
      // Decode at the size the texture needs (never larger than the photo itself).
      const scale = Math.min(1, Math.max(tw / width, th / height))
      const small = { resizeWidth: Math.max(1, Math.round(width * scale)) }
      const bitmap = await createImageBitmap(blob, { ...small, resizeQuality: 'medium' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // Fall through to the plain image below.
    }
  }
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous' // photos may live on another origin (Supabase Storage); WebGL needs CORS
    image.onload = () => resolve({ source: image, width: image.width, height: image.height, close() {} })
    image.onerror = () => reject(new Error('Photo could not be loaded'))
    image.src = url
  })
}

/** A photo as a texture of a phone-friendly size. Extreme panoramas are centre-cropped. */
async function photoTexture(url) {
  const picture = await openPicture(url)
  const { aspect, width, height } = textureSize(picture.width, picture.height)
  const texture = canvasTexture(width, height, (g) => {
    const scale = Math.max(width / picture.width, height / picture.height)
    const dw = picture.width * scale
    const dh = picture.height * scale
    g.imageSmoothingQuality = 'high'
    g.drawImage(picture.source, (width - dw) / 2, (height - dh) / 2, dw, dh)
  })
  picture.close()
  texture.anisotropy = 2
  return { texture, aspect }
}

/**
 * Loads a museum's photos a few at a time, so a phone is not decoding twenty pictures at once.
 * Stops quietly when the museum is closed.
 */
export function createPhotoLoader(limit = 3) {
  const waiting = []
  let running = 0
  let closed = false
  function next() {
    while (!closed && running < limit && waiting.length) {
      const { url, onLoad } = waiting.shift()
      running++
      photoTexture(url)
        .then(({ texture, aspect }) => (closed ? texture.dispose() : onLoad(texture, aspect)))
        .catch((error) => console.warn(error.message))
        .finally(() => {
          running--
          next()
        })
    }
  }
  return {
    load(url, onLoad) {
      waiting.push({ url, onLoad })
      next()
    },
    close() {
      closed = true
      waiting.length = 0
    }
  }
}

const paintingUrls = new Map()

/** The painted placeholder as an image URL, for the viewer and lists. */
export function paintingUrl(seed) {
  if (paintingUrls.has(seed)) return paintingUrls.get(seed)
  const texture = painting(seed)
  const url = texture.image.toDataURL('image/jpeg', 0.9)
  texture.dispose()
  paintingUrls.set(seed, url)
  return url
}
