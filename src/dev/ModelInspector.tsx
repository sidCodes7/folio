import { useEffect, useRef } from 'react'
import { useThree, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { MODEL_URL } from '../webgl/loader'

// Section 6a inventory (PLAN.md) - mesh names expected on the loaded model.
const EXPECTED_MESH_NAMES = new Set([
  'Object_4', 'Object_10', 'Object_6', 'Object_12', 'Object_16', 'Object_8', 'Object_14',
  'Object_24', 'Object_28', 'Object_26',
  'Object_30', 'Object_34', 'Object_32',
  'Object_36', 'Object_38', 'Object_40', 'Object_42',
  'Object_18', 'Object_20', 'Object_22',
])

const EXPECTED_MATERIAL_NAMES = new Set([
  'appleII_body_mat', 'appleII_details_mat', 'plugs_mat', 'appleII_keyboard_mat',
  'diskII_mat', 'monitor_base_mat', 'Monitor_details_mat', 'monitor_screen_mat', 'cable_mat',
])

const SCREEN_CANDIDATE_NAME = 'Object_42'

function pathDepth(obj: THREE.Object3D) {
  let d = 0
  let p = obj.parent
  while (p) {
    d++
    p = p.parent
  }
  return d
}

function makeCheckerTexture(size = 512, checks = 8) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const cell = size / checks
  for (let y = 0; y < checks; y++) {
    for (let x = 0; x < checks; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#ff2d95' : '#00e5ff'
      ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

export default function ModelInspector() {
  const { camera, gl, scene } = useThree()
  const controlsRef = useRef<OrbitControls | null>(null)

  useEffect(() => {
    camera.position.set(1.4, 1.1, 1.7)
    const controls = new OrbitControls(camera, gl.domElement)
    controls.target.set(0, 0.25, 0)
    controls.update()
    controlsRef.current = controls

    const loader = new GLTFLoader()
    const group = new THREE.Group()
    scene.add(group)

    loader.load(MODEL_URL, (gltf) => {
      const foundMeshNames = new Set<string>()
      const foundMaterialNames = new Set<string>()
      const foundGroupNames: string[] = []
      let screenCandidate: THREE.Mesh | null = null

      gltf.scene.traverse((obj) => {
        const indent = '  '.repeat(pathDepth(obj))
        const isMesh = (obj as THREE.Mesh).isMesh === true
        const matName = isMesh
          ? (((obj as THREE.Mesh).material as THREE.Material)?.name ?? '(none)')
          : ''
        console.log(
          `[ModelInspector] ${indent}${obj.type} name="${obj.name || '(unnamed)'}" ` +
            `pos=(${obj.position.x.toFixed(3)},${obj.position.y.toFixed(3)},${obj.position.z.toFixed(3)}) ` +
            `scale=(${obj.scale.x.toFixed(3)},${obj.scale.y.toFixed(3)},${obj.scale.z.toFixed(3)})` +
            (isMesh ? ` material="${matName}"` : '')
        )
        if (isMesh) {
          foundMeshNames.add(obj.name)
          foundMaterialNames.add(matName)
          if (obj.name === SCREEN_CANDIDATE_NAME) screenCandidate = obj as THREE.Mesh
        } else if (obj.type === 'Group' || obj.type === 'Object3D') {
          foundGroupNames.push(obj.name || '(unnamed)')
        }
      })

      const missingMeshes = [...EXPECTED_MESH_NAMES].filter((n) => !foundMeshNames.has(n))
      const extraMeshes = [...foundMeshNames].filter((n) => !EXPECTED_MESH_NAMES.has(n))
      const missingMaterials = [...EXPECTED_MATERIAL_NAMES].filter((n) => !foundMaterialNames.has(n))
      const extraMaterials = [...foundMaterialNames].filter((n) => !EXPECTED_MATERIAL_NAMES.has(n))

      console.log('[ModelInspector] === Section 6a comparison ===')
      console.log('[ModelInspector] Group/Object3D node names found:', foundGroupNames)
      console.log('[ModelInspector] Missing meshes (expected in 6a, not found):', missingMeshes)
      console.log('[ModelInspector] Extra meshes (found, not in 6a):', extraMeshes)
      console.log('[ModelInspector] Missing materials (expected in 6a, not found):', missingMaterials)
      console.log('[ModelInspector] Extra materials (found, not in 6a):', extraMaterials)

      if (screenCandidate) {
        const mesh = screenCandidate as THREE.Mesh
        const geom = mesh.geometry as THREE.BufferGeometry
        const uv = geom.getAttribute('uv')
        if (uv) {
          let minU = Infinity
          let maxU = -Infinity
          let minV = Infinity
          let maxV = -Infinity
          for (let i = 0; i < uv.count; i++) {
            const u = uv.getX(i)
            const v = uv.getY(i)
            minU = Math.min(minU, u)
            maxU = Math.max(maxU, u)
            minV = Math.min(minV, v)
            maxV = Math.max(maxV, v)
          }
          console.log(
            `[ModelInspector] ${SCREEN_CANDIDATE_NAME} UV bounds: ` +
              `u=[${minU.toFixed(4)}, ${maxU.toFixed(4)}] v=[${minV.toFixed(4)}, ${maxV.toFixed(4)}] ` +
              `vertexCount=${uv.count}`
          )
        } else {
          console.log(`[ModelInspector] ${SCREEN_CANDIDATE_NAME} has NO uv attribute`)
        }

        const checker = makeCheckerTexture()
        checker.repeat.set(4, 4)
        mesh.material = new THREE.MeshBasicMaterial({ map: checker, side: THREE.DoubleSide })
        console.log(`[ModelInspector] Applied checker texture to ${SCREEN_CANDIDATE_NAME} for visual UV check`)
      } else {
        console.log(`[ModelInspector] ${SCREEN_CANDIDATE_NAME} NOT FOUND in scene`)
      }

      group.add(gltf.scene)
      console.log('[ModelInspector] Model loaded and added to scene.')
    })

    return () => {
      controls.dispose()
      scene.remove(group)
    }
  }, [camera, gl, scene])

  useFrame(() => {
    controlsRef.current?.update()
  })

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 5, 2]} intensity={0.8} />
      <axesHelper args={[0.5]} />
    </>
  )
}
