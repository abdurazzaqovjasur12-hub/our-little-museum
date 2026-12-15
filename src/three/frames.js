import * as THREE from 'three'
import { SLOTS } from './slots.js'
import { FRAME_STYLES, DEFAULT_FRAME } from '../data/frameStyles.js'
import * as textures from './textures.js'

// Largest picture a frame can hold; photos keep their own proportions inside it.
const MAX = { width: 1.76, height: 1.4 }
const MAT = 0.1

function fit(aspect) {
  return aspect > MAX.width / MAX.height
    ? { width: MAX.width, height: MAX.width / aspect }
    : { width: MAX.height * aspect, height: MAX.height }
}

export function createFrames(scene) {
  const loader = textures.createPhotoLoader()
  const wash = new THREE.MeshBasicMaterial({
    map: textures.lightWash(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.6
  })
  const lamp = new THREE.CylinderGeometry(0.055, 0.055, 0.9, 12)
  const lampMaterial = new THREE.MeshStandardMaterial({ color: 0xb98d45, roughness: 0.35, metalness: 0.65 })
  const box = new THREE.BoxGeometry(1, 1, 1)
  const plane = new THREE.PlaneGeometry(1, 1)

  const styles = Object.fromEntries(
    Object.entries(FRAME_STYLES).map(([name, style]) => [name, {
      bar: style.bar,
      moulding: new THREE.MeshStandardMaterial({
        color: style.color, roughness: style.roughness, metalness: style.metalness
      }),
      mat: new THREE.MeshStandardMaterial({ color: style.mat, roughness: 0.9 })
    }])
  )

  const paint = (material, texture) => {
    material.map?.dispose()
    material.map = texture
    material.needsUpdate = true
  }

  const frames = SLOTS.map((slot) => {
    const group = new THREE.Group()
    group.position.set(slot.x, slot.y ?? 2.6, slot.z)
    group.rotation.y = slot.ry
    group.scale.setScalar(slot.scale)
    group.visible = false
    scene.add(group)

    const add = (geometry, material, x, y, z, cast = false) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(x, y, z)
      mesh.castShadow = cast
      group.add(mesh)
      return mesh
    }

    add(new THREE.PlaneGeometry(3.4, 3.4), wash, 0, -0.05, 0.015)
    add(lamp, lampMaterial, 0, 1.22, 0.24).rotation.z = Math.PI / 2

    const frameStyle = styles[DEFAULT_FRAME]
    const bars = [0, 1, 2, 3].map(() => add(box, frameStyle.moulding, 0, 0, 0.09, true))
    const mat = add(plane, frameStyle.mat, 0, 0, 0.05)
    const picture = add(plane, new THREE.MeshBasicMaterial({ color: 0xe8e2da }), 0, 0, 0.06)
    const label = add(plane, new THREE.MeshBasicMaterial(), 0, -1.08, 0.07)
    label.scale.set(0.8, 0.2, 1)
    const card = add(plane, new THREE.MeshBasicMaterial({ color: 0xe8e2da }), 0, -1.5, 0.08)
    card.scale.set(2.2, 0.55, 1)

    // The spot on the floor where a visitor stands to look at this picture.
    const normal = { x: Math.sin(slot.ry), z: Math.cos(slot.ry) }
    return {
      group, bars, mat, picture, label, card, shown: {},
      x: slot.x + normal.x * 1.6,
      z: slot.z + normal.z * 1.6,
      occupied: false
    }
  })

  /** Sizes the moulding around the current picture. */
  function build(frame) {
    const style = styles[frame.shown.frame] ?? styles[DEFAULT_FRAME]
    const { width, height } = fit(frame.aspect)
    const w = width + MAT * 2
    const h = height + MAT * 2
    const [top, bottom, left, right] = frame.bars
    for (const bar of frame.bars) bar.material = style.moulding
    for (const [bar, y] of [[top, h / 2], [bottom, -h / 2]]) {
      bar.position.set(0, y, 0.09)
      bar.scale.set(w + style.bar, style.bar, 0.14)
    }
    for (const [bar, x] of [[left, -w / 2], [right, w / 2]]) {
      bar.position.set(x, 0, 0.09)
      bar.scale.set(style.bar, h - style.bar, 0.14)
    }
    frame.mat.material = style.mat
    frame.mat.scale.set(w, h, 1)
    frame.picture.scale.set(width, height, 1)
  }

  function showImage(frame, picture) {
    const url = picture.src
    if (!url) {
      paint(frame.picture.material, textures.painting(picture.art ?? 0))
      frame.aspect = 4 / 3
      return
    }
    frame.aspect ??= 4 / 3
    paint(frame.picture.material, textures.blank())
    loader.load(url, (texture, aspect) => {
      // The picture may have been replaced while this one was loading.
      if (frame.shown.url !== url) return texture.dispose()
      paint(frame.picture.material, texture)
      frame.aspect = aspect
      build(frame)
    })
  }

  /** Updates only what changed. `force` repaints all text once the font arrives. */
  function setPictures(pictures, force = false) {
    const bySlot = new Map(pictures.map((p) => [p.slot, p]))
    frames.forEach((frame, slot) => {
      const picture = bySlot.get(slot)
      frame.occupied = frame.group.visible = Boolean(picture)
      if (!picture) return
      const { shown } = frame
      const next = {
        url: picture.src ?? '',
        art: picture.art,
        frame: picture.frame,
        title: picture.title,
        quote: picture.quote
      }
      frame.shown = next
      if (next.url !== shown.url || next.art !== shown.art) showImage(frame, picture)
      build(frame)
      if (force || next.title !== shown.title) {
        frame.label.visible = next.title.trim() !== ''
        paint(frame.label.material, textures.plaque(next.title))
      }
      if (force || next.quote !== shown.quote) {
        frame.card.visible = next.quote.trim() !== ''
        paint(frame.card.material, textures.quoteCard(next.quote))
      }
    })
  }

  return { spots: frames, setPictures, dispose: () => loader.close() }
}
