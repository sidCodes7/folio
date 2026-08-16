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
// User feedback: at the pulled-back end, background was visible around the
// model with a noticeably bigger gap on the left than the right. The far
// view's camera looks at a fixed world point (FAR_LOOKAT_TARGET, below),
// not at wherever the model happens to sit - so shifting the model's own
// world position (not the camera) moves it left within that fixed frame,
// while the close-up view is unaffected since it's computed fresh from the
// screen's actual position every load, regardless of this offset.
const COMPUTER_GROUP_POSITION: [number, number, number] = [-0.06, 0, 0]
const COMPUTER_GROUP_ROTATION_Y = Math.PI * 0.15
const CAMERA_BASE_POSITION: [number, number, number] = [1.4, 1.1, 1.7]

// User feedback: the model should stop shrinking (and start fading) earlier
// in the scroll, and be bigger at that point than it currently ends up.
// FAR_ZOOM_SCALE < 1 pulls the far/pulled-back camera position closer to
// the model (bigger at the endpoint); ZOOM_SCROLL_RANGE compresses the
// scroll distance the whole pull-back animation runs over so it completes
// sooner instead of continuing all the way to scroll=1.
const FAR_ZOOM_SCALE = 0.75
const ZOOM_SCROLL_RANGE: [number, number] = [0, 0.6]
// Shifted earlier to match, keeping the same ~0.15 gap after the zoom
// settles and the same 0.5-wide fade duration as the original 1.25->1.75.
const FADE_SCROLL_RANGE: [number, number] = [0.75, 1.25]

// The pulled-back "whole computer" framing (Phase 4's baseline) is the
// scroll=1 end state, not the start. Per the reference video/user
// confirmation: right after boot the camera is cropped tight on just the
// CRT screen (no computer body visible), and scrolling pulls back to
// reveal the whole computer - the reverse of what Phase 7 originally had.
const FAR_CAMERA_POSITION = new THREE.Vector3(...CAMERA_BASE_POSITION).multiplyScalar(
  FAR_ZOOM_SCALE
)
const FAR_LOOKAT_TARGET = new THREE.Vector3(0, 0, 0)
const CAMERA_DIRECTION = FAR_CAMERA_POSITION.clone().normalize()
// Extra padding around the screen's bounding box in the scroll=0 close-up
// framing so its edges don't touch the viewport edge exactly.
const CLOSEUP_FIT_MARGIN = 1.05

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
const PARALLAX_X_RANGE: [number, number] = [0.2, 5]
const PARALLAX_Y_RANGE: [number, number] = [0.2, 1.5]
// User feedback: the screen should be upright from the very first frame,
// not tilted down at boot and straightening out after a bit of scroll.
// 0 disables the substitute tilt beat entirely (monitor stays upright
// throughout) rather than starting tilted and settling to upright.
const MONITOR_TILT_ANGLE = 0

type SceneContentsProps = {
  onProgress?: (itemsLoaded: number, itemsTotal: number, url: string) => void
  onLoaded?: (assists: Assists) => void
}

function SceneContents({ onProgress, onLoaded }: SceneContentsProps) {
  const { scene, gl, camera } = useThree()
  const computerGroupRef = useRef<THREE.Group | null>(null)
  const monitorGroupRef = useRef<THREE.Object3D | null>(null)
  const screenRef = useRef<ReturnType<typeof Screen> | null>(null)

  // Computed once when the model loads (Object_42's actual world-space
  // bounding box), then interpolated toward FAR_CAMERA_POSITION/
  // FAR_LOOKAT_TARGET as scroll goes 0->1.
  const closeupCameraPositionRef = useRef<THREE.Vector3 | null>(null)
  const closeupLookAtRef = useRef<THREE.Vector3 | null>(null)
  // Reused scratch vectors so the per-frame camera lerp doesn't allocate.
  const scratchPositionRef = useRef(new THREE.Vector3())
  const scratchTargetRef = useRef(new THREE.Vector3())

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

        // Compute the scroll=0 close-up framing from the screen's actual
        // world-space bounding box and face normal (computerGroup's
        // resting-pose transform is already applied at this point). The
        // normal is derived from the geometry's own vertex normals rather
        // than reused from FAR_CAMERA_POSITION's oblique 3/4 angle, which
        // produced a skewed/keystoned close-up (camera not perpendicular
        // to the screen face).
        computerGroup.updateMatrixWorld(true)

        const screenGeometry = assists.screenMesh.geometry
        const normalAttr = screenGeometry.getAttribute('normal')
        const localNormal = new THREE.Vector3()
        for (let i = 0; i < normalAttr.count; i++) {
          localNormal.x += normalAttr.getX(i)
          localNormal.y += normalAttr.getY(i)
          localNormal.z += normalAttr.getZ(i)
        }
        localNormal.normalize()
        const screenNormal = localNormal
          .transformDirection(assists.screenMesh.matrixWorld)
          .normalize()

        const screenBox = new THREE.Box3().setFromObject(assists.screenMesh)
        const screenCenter = screenBox.getCenter(new THREE.Vector3())
        const screenSize = screenBox.getSize(new THREE.Vector3())
        // Object_42's own UV mapping only uses the middle ~75% of its
        // bounding box vertically for actual glass/content (Phase 3:
        // v=[0.125,0.875]) - but the boot content, even after the 0.1 scroll
        // nudge above, already nearly fills that safe zone. Cropping the
        // camera tighter than the full mesh bounds pushes past the safe
        // zone and clips real text (confirmed by testing) - so CLOSEUP_FIT_
        // MARGIN below is the only safe lever for trimming bezel margin.

        const perspectiveCamera = camera as THREE.PerspectiveCamera
        const vFov = THREE.MathUtils.degToRad(perspectiveCamera.fov)
        const distanceForHeight = screenSize.y / 2 / Math.tan(vFov / 2)
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * perspectiveCamera.aspect)
        const distanceForWidth = screenSize.x / 2 / Math.tan(hFov / 2)
        const fitDistance =
          Math.max(distanceForHeight, distanceForWidth) * CLOSEUP_FIT_MARGIN

        closeupCameraPositionRef.current = screenCenter
          .clone()
          .addScaledVector(screenNormal, fitDistance)
        closeupLookAtRef.current = screenCenter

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
    const zoomFac = valMap(scroll, ZOOM_SCROLL_RANGE, [0, 1])
    const parallax = computerParallaxRef.current

    const computerGroup = computerGroupRef.current
    if (computerGroup) {
      computerGroup.position.x = COMPUTER_GROUP_POSITION[0] + COMPUTER_HORIZONTAL_DELTA * zoomFac
      computerGroup.position.y =
        COMPUTER_GROUP_POSITION[1] + valMap(scroll, ZOOM_SCROLL_RANGE, [0, COMPUTER_HEIGHT_DELTA])
      computerGroup.rotation.y = COMPUTER_GROUP_ROTATION_Y + COMPUTER_ANGLE_DELTA * zoomFac

      if (portraitOffset > 0.5) {
        computerGroup.rotation.z = valMap(scroll, ZOOM_SCROLL_RANGE, [-Math.PI / 2, 0])
      } else {
        computerGroup.rotation.z = 0
      }
    }

    // Camera: interpolate from the scroll=0 close-up (cropped tight on the
    // screen, computed once on load from its real world bounding box) to
    // the scroll=1 pulled-back whole-computer framing, plus the same
    // portrait-mode distance offset the original applied to its z range.
    const closeupPosition = closeupCameraPositionRef.current
    const closeupTarget = closeupLookAtRef.current
    if (closeupPosition && closeupTarget) {
      const position = scratchPositionRef.current.lerpVectors(
        closeupPosition,
        FAR_CAMERA_POSITION,
        zoomFac
      )
      const target = scratchTargetRef.current.lerpVectors(
        closeupTarget,
        FAR_LOOKAT_TARGET,
        zoomFac
      )

      position.addScaledVector(CAMERA_DIRECTION, portraitOffset * 0.3)

      camera.position.copy(position)
      camera.position.x += parallax.x * valMap(scroll, ZOOM_SCROLL_RANGE, PARALLAX_X_RANGE) * 0.1
      camera.position.y += parallax.y * valMap(scroll, ZOOM_SCROLL_RANGE, PARALLAX_Y_RANGE) * 0.1

      camera.lookAt(target)
    }

    gl.domElement.style.opacity = `${valMap(scroll, FADE_SCROLL_RANGE, [1, 0])}`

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
