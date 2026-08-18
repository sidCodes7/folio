import { useEffect, useState } from 'react'
import './LoadingScreen.css'

// Matches the original loader.ts's manager.onLoad timing exactly: show
// "Nearly There..." immediately, start the opacity fade at 200ms (CSS
// transition is 0.3s), then unmount at 500ms once the fade has finished.
const NEARLY_THERE_TO_FADE_MS = 200
const FADE_TO_HIDDEN_MS = 500

type Phase = 'loading' | 'nearlyThere' | 'fading' | 'hidden'

type LoadingScreenProps = {
  itemsLoaded: number
  itemsTotal: number
  currentUrl: string
  loaded: boolean
  onHidden?: () => void
}

export default function LoadingScreen({
  itemsLoaded,
  itemsTotal,
  currentUrl,
  loaded,
  onHidden,
}: LoadingScreenProps) {
  const [phase, setPhase] = useState<Phase>('loading')

  useEffect(() => {
    if (!loaded) return

    setPhase('nearlyThere')
    const fadeTimer = setTimeout(() => setPhase('fading'), NEARLY_THERE_TO_FADE_MS)
    const hideTimer = setTimeout(() => {
      setPhase('hidden')
      onHidden?.()
    }, FADE_TO_HIDDEN_MS)

    return () => {
      clearTimeout(fadeTimer)
      clearTimeout(hideTimer)
    }
  }, [loaded, onHidden])

  if (phase === 'hidden') return null

  const progress = itemsTotal > 0 ? itemsLoaded / itemsTotal : 0
  const itemsText =
    phase === 'loading'
      ? itemsTotal > 0
        ? `${itemsLoaded} of ${itemsTotal} File Loaded: ${currentUrl}`
        : 'Starting...'
      : 'Nearly There...'

  return (
    <div id="loading" style={{ opacity: phase === 'fading' ? 0 : 1 }}>
      <h2>Booting...</h2>
      <div id="loading-bar">
        <div id="loading-bar-progress" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <div id="loading-items">{itemsText}</div>
    </div>
  )
}
