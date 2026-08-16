import { useEffect, useRef } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { loadAssists, type Assists } from '../webgl/loader'

// Section 9 (PLAN.md) "do not change": background color and ambient light
// intensity must stay exactly these values.
const BACKGROUND_COLOR = 0xf6d4b1
const AMBIENT_LIGHT_INTENSITY = 0.55

// Phase 4 baseline placement/framing for the Apple II model. The original's
// controlProps (computerHeight/Angle/Horizontal) and camera rotation-flip
// were calibrated for the old Commodore710 model's scale/origin and don't
// transfer. Section 8 Phase 8 ("Polish pass") re-tunes these against the
// reference video/screenshots - this is a reasonable static starting point,
// not final framing.
const COMPUTER_GROUP_POSITION: [number, number, number] = [0, 0, 0]
const COMPUTER_GROUP_ROTATION_Y = Math.PI * 0.15

type SceneContentsProps = {
  onProgress?: (itemsLoaded: number, itemsTotal: number, url: string) => void
  onLoaded?: (assists: Assists) => void
}

function SceneContents({ onProgress, onLoaded }: SceneContentsProps) {
  const { scene, gl } = useThree()
  const computerGroupRef = useRef<THREE.Group | null>(null)

  useEffect(() => {
    // terminal/index.ts (Phase 5) selects the canvas via
    // `document.querySelector("canvas.webgl")` - tag it here since r3f's
    // `className` prop on <Canvas> only reaches the wrapping div.
    gl.domElement.classList.add('webgl')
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
        onLoaded?.(assists)
      }
    )

    return () => {
      scene.remove(computerGroup)
    }
  }, [scene, onProgress, onLoaded])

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
          (Phase 5) needs the class on the actual element, so that's tagged via
          gl.domElement inside SceneContents instead, not through this prop. */}
      <Canvas
        camera={{ position: [1.4, 1.1, 1.7], fov: 50, near: 0.1, far: 100 }}
      >
        <SceneContents onProgress={onProgress} onLoaded={onLoaded} />
      </Canvas>
    </div>
  )
}
