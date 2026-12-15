import * as THREE from 'three'
import { HALL, PANDA, CAMERA, START, COLLIDERS, CAMERA_OBSTACLES } from './config.js'
import { stepPlayer, cameraPosition, followStrength, angleDelta, damp } from './motion.js'
import { createGovernor, LEVELS } from './quality.js'
import * as textures from './textures.js'
import { createPanda } from './panda.js'
import { createRoom } from './room.js'
import { createFrames } from './frames.js'

const clamp = THREE.MathUtils.clamp

export function createMuseum(container, { pictures, getInput, onNear }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  const deviceRatio = window.devicePixelRatio || 1
  // Phones start one step lighter, so the first seconds are already smooth; the governor adjusts from there.
  const phone = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const startLevel = phone ? 1 : 0
  renderer.setPixelRatio(Math.min(deviceRatio, LEVELS[startLevel].pixelRatio))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = phone ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x1b1512)
  scene.fog = new THREE.Fog(0x2a201a, 20, 48)

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 80)

  scene.add(new THREE.HemisphereLight(0xfff2dd, 0x5a4334, 1.15))
  for (const z of [-8, 8]) {
    const light = new THREE.PointLight(0xffd29a, 26, 22, 2)
    light.position.set(0, HALL.height - 1, z)
    scene.add(light)
  }
  // One shadow-casting light that follows the panda: crisp shadows, low cost.
  const sun = new THREE.DirectionalLight(0xffe6c2, 1.3)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(LEVELS[startLevel].shadows)
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 24 })
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)

  const animateRoom = createRoom(scene)
  const { spots, setPictures, dispose: stopLoading } = createFrames(scene)
  setPictures(pictures)
  const panda = createPanda()
  scene.add(panda.object)

  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 1.25),
    new THREE.MeshBasicMaterial({ map: textures.blob(), transparent: true, depthWrite: false })
  )
  contact.rotation.x = -Math.PI / 2
  scene.add(contact)

  const player = { x: START.x, z: START.z, heading: START.heading, velocity: 0, speed: 0, turn: 0 }
  const view = { yaw: 0, pitch: CAMERA.pitch, distance: CAMERA.distance, lastDrag: -10 }
  const smooth = new THREE.Vector3()
  const goal = new THREE.Vector3()
  let elapsed = 0
  let previous = null
  let firstFrame = true
  let nearest = -1
  // Opening shot: high at the entrance, looking down the whole gallery.
  const intro = { started: null, duration: 0 }
  const introPosition = new THREE.Vector3(0, 4.7, HALL.length / 2 - 0.6)
  const introTarget = new THREE.Vector3(0, 2.4, -HALL.length / 2)
  const lookAt = new THREE.Vector3()
  const introProgress = () => {
    if (intro.started === null) return 0
    const t = intro.duration ? clamp((elapsed - intro.started) / intro.duration, 0, 1) : 1
    return t * t * (3 - 2 * t)
  }
  let paused = false
  const govern = createGovernor(startLevel)

  function applyQuality({ pixelRatio, shadows }) {
    renderer.setPixelRatio(Math.min(deviceRatio, pixelRatio))
    sun.castShadow = shadows > 0
    if (shadows && sun.shadow.mapSize.x !== shadows) {
      sun.shadow.mapSize.setScalar(shadows)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    }
    resize()
  }

  function resize() {
    const width = container.clientWidth || 1
    const height = container.clientHeight || 1
    camera.aspect = width / height
    camera.fov = camera.aspect < 1 ? 68 : 55 // wider on portrait phones
    camera.updateProjectionMatrix()
    renderer.setSize(width, height)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()

  function frame(now) {
    // Halve 120 Hz screens to save heat; 60 and 90 Hz run at their own rate.
    if (previous !== null && now - previous < 1000 / 100) return
    const raw = previous === null ? 0 : (now - previous) / 1000
    const dt = Math.min(raw, 0.05)
    previous = now
    elapsed += dt

    const input = getInput()
    stepPlayer(player, input, view.yaw, dt, PANDA, HALL, COLLIDERS)
    panda.object.position.set(player.x, 0, player.z)
    panda.object.rotation.y = player.heading
    panda.update(dt, player.speed, PANDA.speed, player.turn)
    contact.position.set(player.x, 0.02, player.z)

    // Swing back behind the panda while walking forward, unless the user is looking around.
    const follow = followStrength(input)
    if (follow > 0 && elapsed - view.lastDrag > 1.5) {
      view.yaw += angleDelta(view.yaw, player.heading + Math.PI) * damp(1.6 * follow, dt)
    }

    const target = { x: player.x, y: CAMERA.targetHeight, z: player.z }
    const next = cameraPosition(target, view.yaw, view.pitch, view.distance, HALL,
      CAMERA.wallMargin, CAMERA_OBSTACLES)
    goal.set(next.x, next.y, next.z)
    if (firstFrame) smooth.copy(goal)
    else smooth.lerp(goal, damp(10, dt))
    firstFrame = false
    const progress = introProgress()
    camera.position.lerpVectors(introPosition, smooth, progress)
    camera.position.x += Math.sin(elapsed * 0.25) * 0.5 * (1 - progress)
    goal.set(target.x, target.y, target.z)
    camera.lookAt(lookAt.lerpVectors(introTarget, goal, progress))

    sun.position.set(player.x + 3, 10, player.z + 4)
    sun.target.position.set(player.x, 0, player.z)
    animateRoom(elapsed)

    let found = -1
    let best = 2.2
    spots.forEach((spot, index) => {
      const distance = Math.hypot(spot.x - player.x, spot.z - player.z)
      if (spot.occupied && distance < best) {
        best = distance
        found = index
      }
    })
    if (found !== nearest) {
      nearest = found
      onNear(found)
    }

    const level = govern(raw)
    if (level) applyQuality(level)
    renderer.render(scene, camera)
  }

  function start() {
    previous = null
    renderer.setAnimationLoop(paused || document.hidden ? null : frame)
  }
  const onVisibility = () => start()
  document.addEventListener('visibilitychange', onVisibility)
  start()

  return {
    setPictures,
    /** Stops drawing while a full-screen panel covers the museum. */
    setPaused(value) {
      paused = value
      start()
    },
    enter(milliseconds) {
      intro.duration = milliseconds / 1000
      intro.started = elapsed
    },
    look(dx, dy) {
      if (introProgress() < 1) return
      view.yaw -= dx * 0.0055
      view.pitch = clamp(view.pitch + dy * 0.004, CAMERA.minPitch, CAMERA.maxPitch)
      view.lastDrag = elapsed
    },
    zoom(factor) {
      if (introProgress() < 1) return
      view.distance = clamp(view.distance * factor, CAMERA.minDistance, CAMERA.maxDistance)
    },
    dispose() {
      renderer.setAnimationLoop(null)
      stopLoading()
      document.removeEventListener('visibilitychange', onVisibility)
      observer.disconnect()
      scene.traverse((object) => {
        object.geometry?.dispose()
        for (const material of [object.material].flat()) {
          material?.map?.dispose()
          material?.dispose()
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }
}
