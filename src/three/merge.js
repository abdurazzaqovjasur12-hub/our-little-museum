// Merging meshes that share a material cuts draw calls, the main cost on phones.
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as THREE from 'three'

function merge(parent, meshes) {
  const batches = new Map()
  for (const mesh of meshes) {
    const key = `${mesh.material.uuid}|${mesh.castShadow}|${mesh.receiveShadow}`
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key).push(mesh)
  }
  const toParent = new THREE.Matrix4().copy(parent.matrixWorld).invert()
  for (const batch of batches.values()) {
    if (batch.length < 2) continue
    const parts = batch.map((mesh) => {
      const source = mesh.geometry
      const geometry = source.index ? source.toNonIndexed() : source.clone()
      return geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toParent, mesh.matrixWorld))
    })
    const geometry = mergeGeometries(parts)
    parts.forEach((part) => part.dispose())
    if (!geometry) continue // incompatible attributes: keep the originals
    const [first] = batch
    const merged = new THREE.Mesh(geometry, first.material)
    merged.castShadow = first.castShadow
    merged.receiveShadow = first.receiveShadow
    batch.forEach((mesh) => mesh.removeFromParent())
    parent.add(merged)
  }
}

/** For scenery that never moves: merges every mesh below `group`. */
export function mergeStatic(group) {
  group.updateMatrixWorld(true)
  const meshes = []
  group.traverse((object) => object.isMesh && meshes.push(object))
  merge(group, meshes)
}

/** For jointed models: merges only meshes that move together. */
export function mergePerJoint(root) {
  root.updateMatrixWorld(true)
  const joints = []
  root.traverse((object) => !object.isMesh && joints.push(object))
  joints.forEach((joint) => merge(joint, joint.children.filter((child) => child.isMesh)))
}
