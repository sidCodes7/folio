import { useCallback, useState } from 'react'
import Scene3D from './components/Scene3D'
import LoadingScreen from './components/LoadingScreen'
import AboutMe from './components/AboutMe'

function App() {
  const [itemsLoaded, setItemsLoaded] = useState(0)
  const [itemsTotal, setItemsTotal] = useState(0)
  const [currentUrl, setCurrentUrl] = useState('')
  const [loaded, setLoaded] = useState(false)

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

  return (
    <>
      <Scene3D onProgress={handleProgress} onLoaded={handleLoaded} />
      <LoadingScreen
        itemsLoaded={itemsLoaded}
        itemsTotal={itemsTotal}
        currentUrl={currentUrl}
        loaded={loaded}
      />
      {/* Hidden input used to capture raw keyboard input for the WebGL
          terminal (see terminal/index.ts). Matches the original's element -
          an <input>, not a <textarea>, despite the id/casts. */}
      <input type="text" id="textarea" readOnly />
      <AboutMe />
    </>
  )
}

export default App
