import * as THREE from 'three'
import { damp } from './motion.js'
import { mergePerJoint } from './merge.js'

// Distance covered by one full walk cycle (two steps).
const CYCLE_LENGTH = 1.35

/** A jointed panda built in code. It faces +Z and stands on y = 0. */
export function createPanda() {
  const fur = (color, emissive = 0x000000) =>
    new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.95 })
  const white = fur(0xf7f3ea, 0x1c1915)
  const black = fur(0x211d1e)
  const inner = fur(0x3d3436)
  const pad = fur(0x8d7472)
  const gloss = new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: 0.15 })
  const eyeWhite = fur(0xfdfaf4, 0x333333)
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const blush = fur(0xeaa6a0)

  const sphere = new THREE.SphereGeometry(1, 28, 20)
  const smallSphere = new THREE.SphereGeometry(1, 14, 10)

  const joint = (parent, x = 0, y = 0, z = 0) => {
    const group = new THREE.Group()
    group.position.set(x, y, z)
    parent.add(group)
    return group
  }
  const mesh = (parent, geometry, material, x = 0, y = 0, z = 0, cast = true) => {
    const object = new THREE.Mesh(geometry, material)
    object.position.set(x, y, z)
    object.castShadow = cast
    parent.add(object)
    return object
  }
  const ball = (parent, material, [x, y, z], [sx, sy, sz], cast = true) => {
    const big = Math.max(sx, sy, sz) > 0.09
    const object = mesh(parent, big ? sphere : smallSphere, material, x, y, z, cast && big)
    object.scale.set(sx, sy, sz)
    return object
  }
  const capsule = (parent, radius, length, y) =>
    mesh(parent, new THREE.CapsuleGeometry(radius, length, 6, 16), black, 0, y, 0)
  const lathe = (points) => new THREE.LatheGeometry(points, 32)

  const root = new THREE.Group()
  const body = joint(root) // bob and waddle

  // Torso: one smooth pear shape with a black saddle over the shoulders.
  const torso = joint(body, 0, 0.46, 0)
  const outline = new THREE.SplineCurve(
    [[0.01, -0.14], [0.24, -0.12], [0.37, -0.02], [0.43, 0.14], [0.42, 0.3], [0.37, 0.46],
      [0.29, 0.6], [0.17, 0.7], [0.01, 0.73]].map(([r, y]) => new THREE.Vector2(r, y))
  ).getPoints(40)
  const belly = mesh(torso, lathe(outline), white)
  belly.scale.set(1, 1, 0.9)
  // The saddle follows the same outline, a hair outside it.
  const saddle = mesh(torso, lathe(outline.filter((p) => p.y > 0.27)
    .map((p) => new THREE.Vector2(p.x * 1.018, p.y + 0.008))), black)
  saddle.scale.set(1, 1, 0.9)
  ball(torso, white, [0, 0.02, -0.37], [0.11, 0.1, 0.1]) // tail

  // Head. Face details are placed on the surface of its ellipsoid.
  const neck = joint(torso, 0, 0.66, 0.02)
  const radii = [0.43, 0.37, 0.38]
  const centre = [0, 0.28, 0.02]
  ball(neck, white, centre, radii)

  const onHead = (azimuth, elevation, lift) => {
    const d = [Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation),
      Math.cos(elevation) * Math.cos(azimuth)]
    const n = d.map((v, i) => v / radii[i])
    const length = Math.hypot(...n)
    const normal = n.map((v) => v / length)
    const spot = joint(neck, ...d.map((v, i) => centre[i] + v * radii[i] + normal[i] * lift))
    spot.rotation.order = 'YXZ'
    spot.rotation.y = Math.atan2(normal[0], normal[2])
    spot.rotation.x = -Math.asin(normal[1])
    return spot
  }

  const eyes = []
  const ears = []
  for (const side of [-1, 1]) {
    const patch = onHead(side * 0.43, 0.02, -0.012)
    patch.rotation.z = side * 0.62
    ball(patch, black, [0, 0, 0], [0.098, 0.138, 0.032], false)

    const eye = onHead(side * 0.39, 0.075, 0.022)
    ball(eye, eyeWhite, [0, 0, 0], [0.056, 0.058, 0.016], false)
    ball(eye, gloss, [-side * 0.006, -0.002, 0.011], [0.044, 0.047, 0.016], false)
    ball(eye, shine, [0.016, 0.02, 0.027], [0.015, 0.015, 0.006], false)
    ball(eye, shine, [-0.014, -0.016, 0.027], [0.007, 0.007, 0.004], false)
    eyes.push(eye)

    ball(onHead(side * 0.72, -0.28, 0), blush, [0, 0, 0], [0.058, 0.033, 0.012], false)

    const ear = joint(neck, side * 0.3, 0.57, -0.02)
    ear.rotation.z = -side * 0.35
    ball(ear, black, [0, 0.01, 0], [0.145, 0.14, 0.085])
    ball(ear, inner, [0, 0, 0.062], [0.082, 0.078, 0.035], false)
    ears.push(ear)
  }

  const muzzle = joint(neck, 0, 0.155, 0.34)
  ball(muzzle, white, [0, 0, 0], [0.17, 0.118, 0.11], false)
  ball(muzzle, gloss, [0, 0.045, 0.103], [0.058, 0.038, 0.03], false)
  ball(muzzle, black, [0, 0.004, 0.11], [0.007, 0.028, 0.006], false)
  const smile = new THREE.TorusGeometry(0.03, 0.0065, 6, 14, Math.PI)
  for (const side of [-1, 1]) {
    mesh(muzzle, smile, black, side * 0.03, -0.022, 0.105, false).rotation.z = Math.PI
  }

  const arms = [-1, 1].map((side) => {
    const shoulder = joint(torso, side * 0.34, 0.47, 0.01)
    capsule(shoulder, 0.125, 0.14, -0.12)
    const elbow = joint(shoulder, 0, -0.24, 0)
    capsule(elbow, 0.112, 0.08, -0.08)
    ball(elbow, black, [0, -0.17, 0.015], [0.118, 0.11, 0.118])
    ball(elbow, pad, [0, -0.19, 0.12], [0.05, 0.05, 0.018], false)
    return { shoulder, elbow, side }
  })

  const legs = [-1, 1].map((side) => {
    const hip = joint(body, side * 0.21, 0.47, 0)
    capsule(hip, 0.155, 0.08, -0.1)
    const knee = joint(hip, 0, -0.2, 0)
    capsule(knee, 0.135, 0.06, -0.08)
    ball(knee, black, [0, -0.18, 0.055], [0.15, 0.092, 0.2])
    ball(knee, pad, [0, -0.18, 0.248], [0.07, 0.045, 0.016], false)
    return { hip, knee, side }
  })

  mergePerJoint(root)

  let phase = 0
  let stride = 0
  let idle = 0
  let lean = 0
  let time = 0

  /** `speed` in m/s, `turn` in rad/s. */
  function update(dt, speed, maxSpeed, turn = 0) {
    time += dt
    const goal = Math.min(1, speed / maxSpeed)
    stride += (goal - stride) * damp(9, dt)
    lean += (Math.max(-1, Math.min(1, turn / 5)) - lean) * damp(6, dt)
    idle = goal > 0.03 ? 0 : idle + dt
    // Steps follow the distance walked, so the feet do not skate.
    if (stride > 0.01) phase += (Math.max(speed, 0.6 * stride) * dt / CYCLE_LENGTH) * Math.PI * 2

    const swing = Math.sin(phase)
    const rest = 1 - Math.min(1, stride * 2)
    const breath = Math.sin(time * 2.1)

    for (const { hip, knee, side } of legs) {
      const s = swing * side
      hip.rotation.x = s * 0.62 * stride
      hip.rotation.z = side * 0.04
      knee.rotation.x = Math.max(0, -Math.cos(phase) * side) * 0.75 * stride // lift on the way forward
    }

    // An occasional friendly wave after standing still for a while.
    const cycle = idle % 11
    const wave = idle > 6 && cycle > 6 && cycle < 8.2 ? Math.sin(((cycle - 6) / 2.2) * Math.PI) : 0

    for (const { shoulder, elbow, side } of arms) {
      const s = -swing * side
      const waving = side > 0 ? wave : 0
      shoulder.rotation.x = s * 0.55 * stride
      shoulder.rotation.z = side * (0.34 + breath * 0.025 * rest) + side * waving * 1.9
      elbow.rotation.x = -(0.2 + Math.max(0, -s) * 0.5) * stride - 0.12 * rest
      elbow.rotation.z = waving * Math.sin(time * 11) * 0.45
    }

    body.position.y = Math.abs(Math.cos(phase)) * 0.055 * stride
    body.rotation.z = swing * 0.065 * stride - lean * 0.09
    torso.rotation.x = 0.09 * stride
    torso.rotation.y = swing * 0.09 * stride
    torso.scale.set(1 + breath * 0.012 * rest, 1 + breath * 0.008 * rest, 1 + breath * 0.016 * rest)

    neck.rotation.z = -body.rotation.z * 0.6 + Math.sin(time * 0.43) * 0.05 * rest
    neck.rotation.y = -torso.rotation.y + lean * 0.3 + Math.sin(time * 0.55) * 0.32 * rest * (idle > 1.5 ? 1 : 0)
    neck.rotation.x = -torso.rotation.x * 0.8 + Math.sin(phase * 2) * 0.025 * stride

    const twitch = time % 5.3 < 0.25 ? Math.sin((time % 5.3) * 25) * 0.18 : 0
    ears.forEach((ear, i) => {
      ear.rotation.x = Math.sin(phase * 2 - 0.6) * 0.08 * stride + (i === 0 ? twitch : 0)
    })

    const blink = time % 3.9 > 3.76 ? 0.12 : 1
    eyes.forEach((eye) => (eye.scale.y = blink))
  }

  return { object: root, update }
}
