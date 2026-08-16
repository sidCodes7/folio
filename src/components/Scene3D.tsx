import { useEffect, useRef } from 'react'
import { Canvas, useThree, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { loadAssists, type Assists } from '../webgl/loader'
import Screen from '../webgl/screen'
import DeltaTime from '../DeltaTime'

// Section 9 (PLAN.md) "do not change": background color and ambient light
// intensity must stay exactly these values.
const BACKGROUND_COLOR = 0xf6d4b1
const AMBIENT_LIGHT_INTENSITY = 0.55

// Ported verbatim from the original's webgl/index.ts.
function valMap(x: number, from: [number, number], to: [number, number]) {
  const y = ((x - from[0]) / (from[1] - from[0])) * (to[1] - to[0]) + to[0]
  if (to[0] < to[1]) {
    if (y < to[0]) return to[0]
    if (y > to[1]) return to[1]
  } else {
    if (y > to[0]) return to[0]
    if (y < to[1]) return to[1]
  }
  return y
}

// Phase 4 baseline placement/framing for the Apple II model. The original's
// controlProps (computerHeight/Angle/Horizontal) and camera rotation-flip
// were calibrated for the old Commodore710 model's scale/origin and don't
// transfer. Section 8 Phase 8 ("Polish pass") re-tunes these against the
// reference video/screenshots - this is a reasonable static starting point,
// not final framing.
const COMPUTER_GROUP_POSITION: [number, number, number] = [0, 0, 0]
const COMPUTER_GROUP_ROTATION_Y = Math.PI * 0.15
const CAMERA_BASE_POSITION: [number, number, number] = [1.4, 1.1, 1.7]

// Scroll-driven animation. Section 9 protects the *shape* of the original's
// valMap ranges (linear 0->1 easing, the 1.25->1.75 fade window, the 0->0.1
// early-scroll trigger for the tilt beat) - those input domains are kept
// exactly. The magnitudes are NOT copied from the original (controlProps
// computerHeight: 1.5, camera z -2.5/-10, etc. are sized for a model ~5-10x
// larger than this one and for the original's flipped camera convention,
// which Phase 4 deliberately replaced with an unflipped, lookAt-based
// camera). These are reasonable starting deltas layered on top of the
// Phase 4 baseline above - Phase 8 is where these get tuned against the
// reference video.
const COMPUTER_HORIZONTAL_DELTA = 0.15
const COMPUTER_HEIGHT_DELTA = 0.15
const COMPUTER_ANGLE_DELTA = Math.PI * 0.2 // angles don't need rescaling for model size
const CAMERA_ZOOM_OUT_FACTOR = 1.6 // camera distance from origin multiplies by this over scroll 0->1
const PARALLAX_X_RANGE: [number, number] = [0.2, 5]
const PARALLAX_Y_RANGE: [number, number] = [0.2, 1.5]
const MONITOR_TILT_ANGLE = Math.PI * 0.08

type SceneContentsProps = {
  onProgress?: (itemsLoaded: number, itemsTotal: number, url: string) => void
  onLoaded?: (assists: Assists) => void
}

function SceneContents({ onProgress, onLoaded }: SceneContentsProps) {
  const { scene, gl, camera } = useThree()
  const computerGroupRef = useRef<THREE.Group | null>(null)
  const monitorGroupRef = useRef<THREE.Object3D | null>(null)
  const screenRef = useRef<ReturnType<typeof Screen> | null>(null)

  // Scroll/pointer state - refs, not React state, since these update every
  // frame/event and shouldn't trigger re-renders (matches the original's
  // module-scope mutable variables in webgl/index.ts).
  const scrollRef = useRef(0)
  const viewHeightRef = useRef(document.documentElement.clientHeight)
  const portraitOffsetRef = useRef(
    valMap(window.innerHeight / document.documentElement.clientWidth, [0.75, 1.75], [0, 2])
  )
  const mousedownRef = useRef<{ x: number; y: number } | null>(null)
  const computerParallaxRef = useRef({ x: 0, y: 0 })

  useEffect(() => {
    // terminal/index.ts selects the canvas via
    // `document.querySelector("canvas.webgl")` - tag it here since r3f's
    // `className` prop on <Canvas> only reaches the wrapping div.
    gl.domElement.classList.add('webgl')
    // Matches the original's manual renderer setup (webgl/index.ts).
    gl.outputEncoding = THREE.sRGBEncoding
    gl.setPixelRatio(2)
  }, [gl])

  useEffect(() => {
    const computerGroup = new THREE.Group()
    computerGroup.position.set(...COMPUTER_GROUP_POSITION)
    computerGroup.rotation.y = COMPUTER_GROUP_ROTATION_Y
    computerGroupRef.current = computerGroup
    scene.add(computerGroup)

    loadAssists(
      (itemsLoaded, itemsTotal, url) => {
        onProgress?.(itemsLoaded, itemsTotal, url)
      },
      (assists) => {
        computerGroup.add(assists.model)
        monitorGroupRef.current = assists.monitorGroup

        // Screen() internally calls Terminal(screenTextEngine) - see
        // webgl/screen/index.ts. This also requires a #textarea input to
        // exist in the DOM (rendered by App.tsx) for keyboard capture.
        const screen = Screen(assists, gl)
        assists.screenMesh.material = screen.screenRenderEngine.material
        screenRef.current = screen

        onLoaded?.(assists)
      }
    )

    return () => {
      scene.remove(computerGroup)
      screenRef.current = null
    }
  }, [scene, gl, onProgress, onLoaded])

  // Scroll/resize/pointer listeners - ported from webgl/index.ts's
  // module-scope listeners, adapted to refs instead of closured variables.
  useEffect(() => {
    function checkIfTouch(event: PointerEvent) {
      if (event.pointerType !== 'mouse') {
        mousedownRef.current = null
        computerParallaxRef.current.x = 0
        computerParallaxRef.current.y = 0
      }
    }

    function onScroll() {
      scrollRef.current = window.scrollY / viewHeightRef.current
    }

    function onResize() {
      viewHeightRef.current = document.documentElement.clientHeight
      portraitOffsetRef.current = valMap(
        window.innerHeight / document.documentElement.clientWidth,
        [0.8, 1.8],
        [0, 2.5]
      )
    }

    function onPointerMove(event: PointerEvent) {
      checkIfTouch(event)
      const mousedown = mousedownRef.current
      if (mousedown) {
        const parallax = computerParallaxRef.current
        parallax.x += (event.clientX - mousedown.x) / (window.innerWidth * 0.5)
        parallax.x = valMap(parallax.x, [-1, 1], [-1, 1])
        parallax.y += (event.clientY - mousedown.y) / (window.innerHeight * 0.5)
        parallax.y = valMap(parallax.y, [-1, 1], [-1, 1])
        mousedownRef.current = { x: event.clientX, y: event.clientY }
      }
    }

    function onPointerDown(event: PointerEvent) {
      checkIfTouch(event)
      mousedownRef.current = { x: event.clientX, y: event.clientY }
    }

    function onPointerUp(event: PointerEvent) {
      checkIfTouch(event)
      mousedownRef.current = null
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })
    gl.domElement.addEventListener('pointermove', onPointerMove, { passive: true })
    gl.domElement.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.addEventListener('pointerup', onPointerUp, { passive: true })

    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      gl.domElement.removeEventListener('pointermove', onPointerMove)
      gl.domElement.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('pointerup', onPointerUp)
    }
  }, [gl])

  useFrame((state) => {
    const deltaTime = DeltaTime()
    const elapsedTime = state.clock.getElapsedTime()

    const scroll = scrollRef.current
    const portraitOffset = portraitOffsetRef.current
    const zoomFac = valMap(scroll, [0, 1], [0, 1])
    const parallax = computerParallaxRef.current

    const computerGroup = computerGroupRef.current
    if (computerGroup) {
      computerGroup.position.x = COMPUTER_GROUP_POSITION[0] + COMPUTER_HORIZONTAL_DELTA * zoomFac
      computerGroup.position.y =
        COMPUTER_GROUP_POSITION[1] + valMap(scroll, [0, 1], [0, COMPUTER_HEIGHT_DELTA])
      computerGroup.rotation.y = COMPUTER_GROUP_ROTATION_Y + COMPUTER_ANGLE_DELTA * zoomFac

      if (portraitOffset > 0.5) {
        computerGroup.rotation.z = valMap(scroll, [0, 1], [-Math.PI / 2, 0])
      } else {
        computerGroup.rotation.z = 0
      }
    }

    // Camera zoom: move outward along the Phase 4 baseline direction as you
    // scroll (an unflipped-camera equivalent of the original's z -2.5->-10
    // "zoom out" range), plus the same portrait-mode distance offset.
    const baseDistance = Math.hypot(...CAMERA_BASE_POSITION)
    const targetDistance =
      valMap(scroll, [0, 1], [baseDistance, baseDistance * CAMERA_ZOOM_OUT_FACTOR]) +
      portraitOffset * 0.3
    const dirX = CAMERA_BASE_POSITION[0] / baseDistance
    const dirY = CAMERA_BASE_POSITION[1] / baseDistance
    const dirZ = CAMERA_BASE_POSITION[2] / baseDistance

    camera.position.x = dirX * targetDistance
    camera.position.y = dirY * targetDistance
    camera.position.z = dirZ * targetDistance

    camera.position.x += parallax.x * valMap(scroll, [0, 1], PARALLAX_X_RANGE) * 0.1
    camera.position.y += parallax.y * valMap(scroll, [0, 1], PARALLAX_Y_RANGE) * 0.1

    camera.lookAt(0, 0, 0)

    gl.domElement.style.opacity = `${valMap(scroll, [1.25, 1.75], [1, 0])}`

    // Substitute for the original's crtMesh.morphTargetInfluences[0] tilt
    // (no morph target exists on this model - Section 6a #2 / Section 10).
    // Same early-scroll trigger window (zoomFac 0->0.1) as the original.
    const monitorGroup = monitorGroupRef.current
    if (monitorGroup) {
      monitorGroup.rotation.x = valMap(zoomFac, [0, 0.1], [MONITOR_TILT_ANGLE, 0])
    }

    if (screenRef.current) {
      screenRef.current.tick(deltaTime, elapsedTime)
      // Screen's RTT pipeline leaves the renderer pointed at an offscreen
      // render target - reset before r3f's own render(scene, camera) runs,
      // matching the original's explicit renderer.setRenderTarget(null).
      gl.setRenderTarget(null)
    }
  })

  return (
    <>
      <color attach="background" args={[BACKGROUND_COLOR]} />
      <ambientLight color={0xffffff} intensity={AMBIENT_LIGHT_INTENSITY} />
    </>
  )
}

type Scene3DProps = SceneContentsProps

export default function Scene3D({ onProgress, onLoaded }: Scene3DProps) {
  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      {/* r3f's `className` prop lands on the wrapping div, not the <canvas>
          itself - terminal/index.ts's `document.querySelector("canvas.webgl")`
          needs the class on the actual element, so that's tagged via
          gl.domElement inside SceneContents instead, not through this prop. */}
      <Canvas
        camera={{ position: CAMERA_BASE_POSITION, fov: 50, near: 0.1, far: 100 }}
      >
        <SceneContents onProgress={onProgress} onLoaded={onLoaded} />
      </Canvas>
    </div>
  )
}
