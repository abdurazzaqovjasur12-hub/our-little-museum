import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { HALL, BENCHES, PLANTS, PEDESTAL, COLUMNS } from './config.js'
import { mergeStatic } from './merge.js'
import * as textures from './textures.js'

const standard = (color, roughness = 0.8, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra })
// Cheaper shading for large matte surfaces, which fill most of the screen.
const matte = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra })

function add(parent, geometry, material, x, y, z, { cast = false, receive = true } = {}) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = cast
  mesh.receiveShadow = receive
  parent.add(mesh)
  return mesh
}

/** Floor, walls, ceiling and architectural details. */
function createShell(scene) {
  const { width: w, length: l, height: h } = HALL
  const wall = matte(0xffffff, { map: textures.plaster() })
  const wainscot = matte(0x4a352a)
  const trim = standard(0xc9a45c, 0.35, { metalness: 0.6 })
  const stone = matte(0xf1e9dc)

  const floor = add(scene, new THREE.PlaneGeometry(w, l),
    standard(0xffffff, 0.38, { map: textures.woodFloor() }), 0, 0, 0)
  floor.rotation.x = -Math.PI / 2

  const carpet = add(scene, new THREE.PlaneGeometry(3, l - 5),
    standard(0xffffff, 1, { map: textures.runner() }), 0, 0.008, 0)
  carpet.rotation.x = -Math.PI / 2

  const sides = [
    { x: -w / 2, z: 0, ry: Math.PI / 2, span: l },
    { x: w / 2, z: 0, ry: -Math.PI / 2, span: l },
    { x: 0, z: -l / 2, ry: 0, span: w },
    { x: 0, z: l / 2, ry: Math.PI, span: w }
  ]
  for (const side of sides) {
    const group = new THREE.Group()
    group.position.set(side.x, 0, side.z)
    group.rotation.y = side.ry
    add(group, new THREE.PlaneGeometry(side.span, h), wall, 0, h / 2, 0)
    add(group, new THREE.BoxGeometry(side.span, 0.9, 0.06), wainscot, 0, 0.45, 0.03)
    add(group, new THREE.BoxGeometry(side.span, 0.06, 0.1), trim, 0, 0.93, 0.05)
    add(group, new THREE.BoxGeometry(side.span, 0.3, 0.22), stone, 0, h - 0.15, 0.11)
    scene.add(group)
  }

  // Columns between the pictures on the long walls.
  const shaft = new THREE.CylinderGeometry(0.2, 0.24, h - 0.5, 18)
  const cap = new THREE.BoxGeometry(0.62, 0.25, 0.62)
  for (const z of COLUMNS) {
    for (const x of [-w / 2 + 0.15, w / 2 - 0.15]) {
      add(scene, shaft, stone, x, h / 2, z)
      add(scene, cap, stone, x, 0.12, z)
      add(scene, cap, stone, x, h - 0.38, z)
    }
  }

  const ceiling = add(scene, new THREE.PlaneGeometry(w, l), matte(0x6b5a4c), 0, h, 0,
    { receive: false })
  ceiling.rotation.x = Math.PI / 2

  const skylight = new THREE.MeshBasicMaterial({ color: 0xfff0d2 })
  const beam = matte(0x3b2b22)
  const pane = new THREE.PlaneGeometry(5, 4)
  for (const z of [-10, 0, 10]) {
    const light = add(scene, pane, skylight, 0, h - 0.01, z, { receive: false })
    light.rotation.x = Math.PI / 2
  }
  for (let z = -15; z <= 15; z += 5) {
    add(scene, new THREE.BoxGeometry(w, 0.24, 0.3), beam, 0, h - 0.12, z, { receive: false })
  }
}

function createBenches(scene) {
  const leather = standard(0x7a4a35, 0.55)
  const wood = standard(0x2f211a, 0.5)
  const seat = new RoundedBoxGeometry(0.9, 0.22, 2.4, 3, 0.08)
  const leg = new THREE.BoxGeometry(0.7, 0.36, 0.1)
  for (const { x, z } of BENCHES) {
    add(scene, seat, leather, x, 0.47, z, { cast: true })
    add(scene, leg, wood, x, 0.18, z - 0.95, { cast: true })
    add(scene, leg, wood, x, 0.18, z + 0.95, { cast: true })
  }
}

function createPlants(scene) {
  const pot = standard(0xb5654a, 0.75)
  const leaf = standard(0x3f6b45, 0.8, { flatShading: true })
  const potGeometry = new THREE.CylinderGeometry(0.42, 0.3, 0.7, 20)
  const leafGeometry = new THREE.IcosahedronGeometry(0.45, 1)
  const clumps = [[0, 1.05, 0, 1], [0.2, 1.45, 0.1, 0.75], [-0.2, 1.4, -0.1, 0.8], [0, 1.85, 0, 0.6]]
  for (const { x, z } of PLANTS) {
    add(scene, potGeometry, pot, x, 0.35, z, { cast: true })
    for (const [dx, y, dz, s] of clumps) {
      add(scene, leafGeometry, leaf, x + dx, y, z + dz, { cast: true }).scale.setScalar(s)
    }
  }
}

/** Centrepiece: a slowly turning golden memory orb. */
function createPedestal(scene) {
  const { x, z } = PEDESTAL
  const stone = standard(0xeee6da, 0.4)
  add(scene, new THREE.BoxGeometry(1.4, 0.16, 1.4), stone, x, 0.08, z, { cast: true })
  add(scene, new THREE.CylinderGeometry(0.38, 0.45, 1, 24), stone, x, 0.66, z, { cast: true })
  const gold = standard(0xe7c06a, 0.25, { metalness: 0.7, emissive: 0x6b4a14 })
  const orb = add(scene, new THREE.IcosahedronGeometry(0.34, 0), gold, x, 1.68, z, { cast: true })
  const ring = add(scene, new THREE.TorusGeometry(0.55, 0.018, 8, 48), gold, x, 1.68, z)

  return (time) => {
    orb.rotation.y = time * 0.5
    orb.position.y = 1.68 + Math.sin(time * 1.4) * 0.06
    ring.rotation.set(Math.PI / 2 + Math.sin(time * 0.7) * 0.35, time * 0.3, 0)
  }
}

export function createRoom(scene) {
  const scenery = new THREE.Group()
  createShell(scenery)
  createBenches(scenery)
  createPlants(scenery)
  scene.add(scenery)
  mergeStatic(scenery)
  return createPedestal(scene) // animated, so kept separate
}
