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

// Radial-gradient canvas texture for the contact-shadow decal (see the load
// effect below): dark and fairly flat near the center (the crisp edge right
// at the object's feet), then falling off to transparent - a stand-in for
// the hard-near/soft-far falloff a uniform-softness shadow map can't produce
// on its own.
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, 'rgba(0,0,0,0.6)')
  gradient.addColorStop(0.5, 'rgba(0,0,0,0.5)')
  gradient.addColorStop(0.78, 'rgba(0,0,0,0.2)')
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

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

// User feedback: reduce scroll sensitivity - the zoom used to complete over
// a full [0,1] scroll (matching the reference's own domain), but should take
// more scroll distance to finish. Widened to [0, 1.5] (1.5x slower) - the
// valMap structure/interpolation logic is untouched, only this input domain
// is stretched. FADE_SCROLL_START is pinned to this range's end (see below)
// so the fade begins the instant the zoom finishes, with no gap.
const ZOOM_SCROLL_RANGE: [number, number] = [0, 1.5]
// User feedback: the model should start fading out the instant it stops
// moving/zooming, not after an extra stretch of static scrolling. The zoom
// animation (ZOOM_SCROLL_RANGE) finishes at scroll fraction 1.5, so the fade
// now starts there too - no dead zone in between.
const FADE_SCROLL_START = ZOOM_SCROLL_RANGE[1]
// User feedback: the fade should end exactly when the user has scrolled all
// the way past the About Me section (its bottom edge reaching the top of
// the viewport), not just when the section first "arrives" (its top edge
// reaching the top of the viewport, AboutMe.css's margin-top: 225vh / scroll
// fraction 2.25). Unlike that arrival point, the section's bottom isn't a
// fixed scroll fraction - it depends on the section's actual rendered
// height, which depends on content and viewport width - so this is measured
// from the live DOM (see recomputeFadeEnd in the listeners effect below)
// rather than hardcoded. This fallback is only used for the handful of
// frames before that first measurement lands.
const FADE_SCROLL_END_FALLBACK = 2.25

// The pulled-back "whole computer" framing (Phase 4's baseline) is the
// scroll=1 end state, not the start. Per the reference video/user
// confirmation: right after boot the camera is cropped tight on just the
// CRT screen (no computer body visible), and scrolling pulls back to
// reveal the whole computer - the reverse of what Phase 7 originally had.
// User feedback: the end state should be twice as close as the untuned
// Phase-4 baseline (CAMERA_BASE_POSITION) - FAR_ZOOM_SCALE 0.5 halves the
// camera's distance from FAR_LOOKAT_TARGET, doubling the model's on-screen
// size at scroll=1.
const FAR_ZOOM_SCALE = 0.5
const FAR_CAMERA_POSITION = new THREE.Vector3(...CAMERA_BASE_POSITION).multiplyScalar(FAR_ZOOM_SCALE)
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
  bootComplete: boolean
}

function SceneContents({ onProgress, onLoaded, bootComplete }: SceneContentsProps) {
  const { scene, gl, camera } = useThree()
  const computerGroupRef = useRef<THREE.Group | null>(null)
  const monitorGroupRef = useRef<THREE.Object3D | null>(null)
  const screenRef = useRef<ReturnType<typeof Screen> | null>(null)
  const directionalLightRef = useRef<THREE.DirectionalLight | null>(null)

  // Computed once when the model loads (Object_42's actual world-space
  // bounding box), then interpolated toward FAR_CAMERA_POSITION/
  // farLookAtRef as scroll goes 0->1.
  const closeupCameraPositionRef = useRef<THREE.Vector3 | null>(null)
  const closeupLookAtRef = useRef<THREE.Vector3 | null>(null)
  // scroll=1 lookAt target - X/Z pinned to FAR_LOOKAT_TARGET, Y set at load
  // time to the model's actual bounding-box vertical center (see load
  // effect). FAR_LOOKAT_TARGET's fixed (0,0,0) put the pivot at the model's
  // *base*, not its vertical midpoint, which was invisible at 1x distance
  // but meant the object grew asymmetrically upward out of frame once
  // FAR_ZOOM_SCALE halved the distance (doubling the size while pivoting
  // from the bottom, not centering on the object). Recomputing this from
  // the real bounding box (like the closeup framing below already does for
  // the screen) fixes it for any future distance/scale tuning too, not just
  // this one.
  const farLookAtRef = useRef<THREE.Vector3 | null>(null)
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
  // Scroll fraction where the model finishes fading to 0 opacity - the
  // About Me section's bottom edge, measured live (see recomputeFadeEnd in
  // the listeners effect below).
  const fadeEndScrollRef = useRef(FADE_SCROLL_END_FALLBACK)

  useEffect(() => {
    // terminal/index.ts selects the canvas via
    // `document.querySelector("canvas.webgl")` - tag it here since r3f's
    // `className` prop on <Canvas> only reaches the wrapping div.
    gl.domElement.classList.add('webgl')
    // Matches the original's manual renderer setup (webgl/index.ts).
    gl.outputEncoding = THREE.sRGBEncoding
    gl.setPixelRatio(2)
    // User feedback: PBR materials under pure ambient light (no directional
    // light for the metalness/roughness response to react to) read as flat/
    // muddy. Tone mapping alone doesn't fix that, but it makes the added
    // directionalLight below (see JSX) read as more finished rather than
    // harsh - same reasoning as the envMap addition in loader.ts.
    gl.toneMapping = THREE.ACESFilmicToneMapping
    // Reference-photo pass: nudged up slightly for a livelier/more contrasty
    // overall feel, in step with the brighter plastic whites and richer
    // amber/light-color retints (loader.ts / directionalLight below).
    gl.toneMappingExposure = 1.15
    // Reference (source-repo/webgl/index.ts) has no real-time shadow at all -
    // its "shadow" is baked into bake_floor-quality-3.jpg alongside the rest
    // of its flat MeshBasicMaterial bake. Our model uses real PBR materials
    // (Section 6a Option B) instead of a shared bake, so there's no texture
    // to bake a shadow into - a real-time shadow is the equivalent for this
    // port. PCFSoftShadowMap for a soft edge rather than a hard-edged shadow,
    // in keeping with the reference's soft baked-shadow look.
    gl.shadowMap.enabled = true
    // Reference-photo pass: PCFSoftShadowMap's blur was reading as an almost
    // invisible haze under the object (the "floating" complaint) rather than
    // a defined contact shadow. PCFShadowMap gives a crisper, more defined
    // edge close to the object, matching the reference's moderately
    // hard-edged shadow; the extra falloff/softening away from contact is
    // provided by the shadowBlobMaterial gradient decal below, not by the
    // shadow map's own filtering.
    gl.shadowMap.type = THREE.PCFShadowMap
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

        // Box3.setFromObject -> expandByObject only calls
        // object.updateWorldMatrix(false, false) on assists.model itself
        // (three's src/math/Box3.js) - it does NOT walk up and refresh
        // computerGroup's matrixWorld first. Since computerGroup's
        // position/rotation are assigned synchronously at mount but
        // matrixWorld is only recomputed when something calls
        // updateMatrixWorld() (normally the render loop, once per frame),
        // there's a real race: if this load callback resolves before any
        // frame has ticked (fast/cached local asset load), the box below
        // would be computed against computerGroup's stale (identity)
        // transform - silently mis-rotating modelBox/modelCenter/groundSpan
        // and, downstream, the shadow-catcher floor size and the shadow
        // camera frustum fit to it, with no error and no visible shadow.
        // Forcing the update here (rather than relying on the later
        // computerGroup.updateMatrixWorld(true) below the screen framing
        // code) makes this deterministic instead of frame-timing-dependent.
        computerGroup.updateMatrixWorld(true)

        // Reference's ShadowPlane is a mesh baked into bake_floor-quality-3.jpg
        // (Section 6a #1 - this model has no equivalent mesh at all). Standing
        // in for it with a real shadow-catcher plane sized off the model's own
        // bounding box rather than a guessed constant, since this model's scale
        // has no relationship to the original Commodore710's.
        const modelBox = new THREE.Box3().setFromObject(assists.model)
        const modelSize = modelBox.getSize(new THREE.Vector3())
        const modelCenter = modelBox.getCenter(new THREE.Vector3())
        const groundSpan = Math.max(modelSize.x, modelSize.z)

        farLookAtRef.current = new THREE.Vector3(
          FAR_LOOKAT_TARGET.x,
          modelCenter.y,
          FAR_LOOKAT_TARGET.z
        )

        const shadowFloor = new THREE.Mesh(
          new THREE.PlaneGeometry(groundSpan * 4, groundSpan * 4),
          new THREE.ShadowMaterial({ opacity: 0.5 })
        )
        shadowFloor.rotation.x = -Math.PI / 2
        shadowFloor.position.y = modelBox.min.y
        shadowFloor.receiveShadow = true
        computerGroup.add(shadowFloor)

        // Reference-photo pass: the dynamic shadow map alone (uniform
        // softness everywhere) can't produce the reference's "hard right at
        // the feet, softening as it spreads" look, and reads as too faint to
        // ground the object on its own. This radial-gradient decal sits just
        // above the shadow-catcher floor, directly under the model's
        // footprint (monitor base + keyboard together, since they share one
        // bounding box here), and fakes that contact-shadow falloff
        // independent of the real light direction/shadow map.
        const contactShadow = new THREE.Mesh(
          new THREE.PlaneGeometry(modelSize.x * 1.3, modelSize.z * 1.3),
          new THREE.MeshBasicMaterial({
            map: createContactShadowTexture(),
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          })
        )
        contactShadow.rotation.x = -Math.PI / 2
        contactShadow.position.set(modelCenter.x, modelBox.min.y + 0.002, modelCenter.z)
        computerGroup.add(contactShadow)

        // Fit the key light's shadow frustum to the model instead of an
        // arbitrary guessed box - too loose wastes shadow-map resolution on
        // empty space (soft/blurry shadow), too tight clips it.
        const directionalLight = directionalLightRef.current
        if (directionalLight) {
          scene.add(directionalLight.target)
          directionalLight.target.position.copy(modelCenter)
          directionalLight.target.updateMatrixWorld()
          const halfSpan = (groundSpan / 2) * 1.4
          const shadowCamera = directionalLight.shadow.camera as THREE.OrthographicCamera
          shadowCamera.left = -halfSpan
          shadowCamera.right = halfSpan
          shadowCamera.top = halfSpan
          shadowCamera.bottom = -halfSpan
          shadowCamera.near = 0.1
          shadowCamera.far = directionalLight.position.distanceTo(modelCenter) + modelSize.y + groundSpan
          shadowCamera.updateProjectionMatrix()
        }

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

    // Measures the About Me section's bottom edge (document-space) and
    // converts it to a scroll fraction, the same units as scrollRef/
    // ZOOM_SCROLL_RANGE/etc. Re-run on resize (viewport width/height changes
    // reflow the section - see AboutMe.css) and once after web fonts finish
    // loading, since swapping in the real fonts can reflow paragraph line
    // counts and change the section's height after the first measurement.
    // Deliberately NOT clamped to the page's total scroll height/length:
    // the fade must finish exactly when About Me's bottom edge reaches the
    // viewport top, regardless of what sections exist below it (Work,
    // etc.) or how tall the page is overall. An earlier version clamped
    // this to (scrollHeight - viewport height) back when About Me was the
    // last section on the page, to keep the target reachable - but that
    // silently retargeted the fade-end to "whatever section is now last"
    // once Work was added below About Me, which is exactly the bug this
    // replaced. If a future trailing section ever becomes too short to
    // scroll this far, opacity will stall above 0 at max scroll - an
    // accepted tradeoff for keeping this anchored to About Me only.
    function recomputeFadeEnd() {
      const aboutMeSection = document.querySelector('.about-me')
      if (!aboutMeSection) return
      const rect = aboutMeSection.getBoundingClientRect()
      const sectionBottomDocumentY = rect.bottom + window.scrollY
      // -viewHeightRef.current: the fade must finish once the section's
      // bottom edge reaches the viewport's *bottom* (the section is fully
      // visible on screen), not the viewport's *top* (which would mean the
      // entire section has scrolled past and off-screen - a full
      // viewport-height too late).
      fadeEndScrollRef.current =
        (sectionBottomDocumentY - viewHeightRef.current) / viewHeightRef.current
    }

    function onResize() {
      viewHeightRef.current = document.documentElement.clientHeight
      portraitOffsetRef.current = valMap(
        window.innerHeight / document.documentElement.clientWidth,
        [0.8, 1.8],
        [0, 2.5]
      )
      recomputeFadeEnd()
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

    recomputeFadeEnd()
    document.fonts?.ready.then(recomputeFadeEnd)

    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      gl.domElement.removeEventListener('pointermove', onPointerMove)
      gl.domElement.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('pointerup', onPointerUp)
    }
  }, [gl])

  // Boot completion is the explicit sync point for scroll/camera baseline
  // state - not a click. Without this, scrollRef/viewHeightRef only ever
  // get set lazily by the next native 'scroll'/'resize' event, so the
  // user's first post-boot scroll would be the first time this state gets
  // validated against reality (e.g. against whatever App's scroll lock
  // left window.scrollY at). Re-reading both here, synchronously at the
  // moment scrolling becomes possible again, closes that gap.
  useEffect(() => {
    if (!bootComplete) return
    viewHeightRef.current = document.documentElement.clientHeight
    scrollRef.current = window.scrollY / viewHeightRef.current
  }, [bootComplete])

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
        farLookAtRef.current ?? FAR_LOOKAT_TARGET,
        zoomFac
      )

      position.addScaledVector(CAMERA_DIRECTION, portraitOffset * 0.3)

      camera.position.copy(position)
      camera.position.x += parallax.x * valMap(scroll, ZOOM_SCROLL_RANGE, PARALLAX_X_RANGE) * 0.1
      camera.position.y += parallax.y * valMap(scroll, ZOOM_SCROLL_RANGE, PARALLAX_Y_RANGE) * 0.1

      camera.lookAt(target)
    }

    gl.domElement.style.opacity = `${valMap(
      scroll,
      [FADE_SCROLL_START, fadeEndScrollRef.current],
      [1, 0]
    )}`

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
      {/* User feedback: PBR materials under pure ambient light have no light
          direction to shade against, so curved/angled surfaces read as flat
          and muddy regardless of retint color. This gives real Lambertian
          falloff (light/dark sides) without touching the ambient light's
          own protected intensity above.
          Reference (source-repo/webgl/index.ts) has no dynamic light at all
          - its warm-amber feel comes entirely from the flat bake texture and
          the 0xf6d4b1 background. Used as the color target here (a warm
          amber-orange, not a neutral white key light) rather than pasted in
          literally, since there's no reference intensity/position/shadow
          config to copy - those are tuned against this model instead. Bias/
          normalBias/mapSize sized for this model's ~1-2 unit scale (the
          shadow camera frustum itself is fit to the model's bounding box
          on load, below).
          Reference-photo pass: repositioned to upper-left-of-camera (negative
          x, positive z, high y - the previous [3.5, 5, 2.5] was actually
          upper-right from the far-view camera's side of the model) and
          deepened from 0xffc38a to a richer, slightly more saturated amber
          so the single key light itself reads as "warm" per the reference,
          without touching the protected ambient intensity. */}
      <directionalLight
        ref={directionalLightRef}
        color={0xffb375}
        intensity={0.95}
        position={[-3.2, 5, 3.2]}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0007}
        shadow-normalBias={0.02}
      />
    </>
  )
}

type Scene3DProps = SceneContentsProps

export default function Scene3D({ onProgress, onLoaded, bootComplete }: Scene3DProps) {
  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      {/* r3f's `className` prop lands on the wrapping div, not the <canvas>
          itself - terminal/index.ts's `document.querySelector("canvas.webgl")`
          needs the class on the actual element, so that's tagged via
          gl.domElement inside SceneContents instead, not through this prop. */}
      <Canvas
        camera={{ position: CAMERA_BASE_POSITION, fov: 50, near: 0.1, far: 100 }}
      >
        <SceneContents onProgress={onProgress} onLoaded={onLoaded} bootComplete={bootComplete} />
      </Canvas>
    </div>
  )
}
