import { useCallback, useEffect, useState } from 'react'
import Scene3D from './components/Scene3D'
import LoadingScreen from './components/LoadingScreen'
import Header from './components/Header'
import AboutMe from './components/AboutMe'
import WorkSection from './components/WorkSection'

function App() {
  const [itemsLoaded, setItemsLoaded] = useState(0)
  const [itemsTotal, setItemsTotal] = useState(0)
  const [currentUrl, setCurrentUrl] = useState('')
  const [loaded, setLoaded] = useState(false)
  // Distinct from `loaded` (assets finished downloading): this only flips
  // once LoadingScreen's own fade-out has finished and it unmounts, i.e.
  // once the boot sequence is actually gone from the screen. Drives both
  // the scroll lock below and Scene3D's scroll/camera baseline resync -
  // the two need to flip at the exact same instant, or one leaves a gap
  // for the other (scroll unlocking before the camera baseline resyncs
  // reintroduces the click-dependent glitch; resyncing before scroll
  // unlocks is a no-op but harmless).
  const [bootComplete, setBootComplete] = useState(false)

  const handleProgress = useCallback(
    (loaded: number, total: number, url: string) => {
      setItemsLoaded(loaded)
      setItemsTotal(total)
      // apple_ii_computer.glb embeds far more per-part textures than the
      // original's single flat bake, so GLTFLoader spawns many internal
      // blob: sub-loads through the same manager. Keep showing the last
      // real file path instead of a meaningless blob URL.
      if (!url.startsWith('blob:')) setCurrentUrl(url)
    },
    []
  )

  const handleLoaded = useCallback(() => {
    setLoaded(true)
  }, [])

  const handleBootHidden = useCallback(() => {
    setBootComplete(true)
  }, [])

  useEffect(() => {
    // Browsers can silently restore a previous scroll position (back/
    // forward nav, reload) at a point in time uncoordinated with React's
    // lifecycle - forcing "manual" here means the scroll lock below is the
    // only thing that ever moves scrollY during boot, not the browser.
    history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    // Locking overflow on `body` has no effect here: index.css sets
    // `overflow-x: hidden` on `html` for an unrelated reason (preventing
    // horizontal scroll), which per the CSS overflow-propagation spec
    // disables body->viewport propagation entirely (it only propagates
    // when the root's overflow is 'visible' on both axes). `html`
    // (document.documentElement) is the actual scrolling element here -
    // this must be locked directly, not `body`.
    document.documentElement.style.overflow = bootComplete ? '' : 'hidden'
    return () => {
      document.documentElement.style.overflow = ''
    }
  }, [bootComplete])

  return (
    <>
      <Scene3D onProgress={handleProgress} onLoaded={handleLoaded} bootComplete={bootComplete} />
      <LoadingScreen
        itemsLoaded={itemsLoaded}
        itemsTotal={itemsTotal}
        currentUrl={currentUrl}
        loaded={loaded}
        onHidden={handleBootHidden}
      />
      {/* Hidden input used to capture raw keyboard input for the WebGL
          terminal (see terminal/index.ts). Matches the original's element -
          an <input>, not a <textarea>, despite the id/casts. */}
      <input type="text" id="textarea" readOnly />
      <Header />
      <AboutMe />
      <WorkSection />
    </>
  )
}

export default App
