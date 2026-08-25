import { useCallback, useEffect, useRef, useState } from 'react'
import './Header.css'
import { HamburgerIcon, LinkedInIcon, BlueskyIcon, GithubIcon } from './HeaderIcons'

// TODO: replace with real profile URLs once available.
const LINKEDIN_URL = '#'
const BLUESKY_URL = '#'
const GITHUB_URL = '#'

// Scroll fraction (window.scrollY / viewport height - the same normalized
// unit Scene3D's own zoomFac uses) over which the button row fades in.
// Chosen to land well before ZOOM_SCROLL_RANGE's [0, 1.5] finishes (and
// before FADE_SCROLL_START at 1.5) - "some amount past" the tight close-up,
// not "once the whole zoom-out is done".
const VISIBILITY_FADE_RANGE: [number, number] = [0.1, 0.35]

function clamp01(x: number) {
  return Math.min(1, Math.max(0, x))
}

export default function Header() {
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLElement | null>(null)

  const closeMenu = useCallback(() => setIsOpen(false), [])
  const toggleMenu = useCallback(() => setIsOpen((open) => !open), [])

  // Scroll-driven fade-in, set imperatively via ref rather than React state
  // - mirrors Scene3D's own ref-based scroll handling so this doesn't add a
  // re-render on every scroll tick. Forced fully visible while the menu is
  // open regardless of scroll position, so the row can't vanish out from
  // under an open menu if the user scrolls back toward the top.
  useEffect(() => {
    function updateVisibility() {
      const root = rootRef.current
      if (!root) return
      if (isOpen) {
        root.style.opacity = '1'
        root.style.pointerEvents = 'auto'
        return
      }
      const viewHeight = document.documentElement.clientHeight
      const fraction = window.scrollY / viewHeight
      const opacity = clamp01(
        (fraction - VISIBILITY_FADE_RANGE[0]) /
          (VISIBILITY_FADE_RANGE[1] - VISIBILITY_FADE_RANGE[0])
      )
      root.style.opacity = String(opacity)
      root.style.pointerEvents = opacity > 0 ? 'auto' : 'none'
    }

    updateVisibility()
    window.addEventListener('scroll', updateVisibility, { passive: true })
    window.addEventListener('resize', updateVisibility, { passive: true })
    return () => {
      window.removeEventListener('scroll', updateVisibility)
      window.removeEventListener('resize', updateVisibility)
    }
  }, [isOpen])

  const goHome = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    closeMenu()
  }, [closeMenu])

  const goToWork = useCallback(() => {
    document.getElementById('work')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    closeMenu()
  }, [closeMenu])

  return (
    <header ref={rootRef} className={`header${isOpen ? ' active' : ''}`}>
      <div className="header__button-row">
        <button
          type="button"
          className="icon-btn header__toggle"
          onClick={toggleMenu}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Close menu' : 'Open menu'}
        >
          <HamburgerIcon />
        </button>
        <div className="header__socials">
          <a
            className="icon-btn"
            href={LINKEDIN_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="LinkedIn"
          >
            <LinkedInIcon />
          </a>
          <a
            className="icon-btn"
            href={BLUESKY_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="Bluesky"
          >
            <BlueskyIcon />
          </a>
          <a
            className="icon-btn"
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
          >
            <GithubIcon />
          </a>
        </div>
      </div>

      {/* Whole overlay closes on any click within it (including a nav
          link), matching the source's closeMenu() wiring - there's no
          click-outside or Escape handling in the reference either. */}
      <nav className="header__overlay" onClick={closeMenu}>
        <button type="button" className="header__nav-link" onClick={goHome}>
          Home
        </button>
        <button type="button" className="header__nav-link" onClick={goToWork}>
          Work
        </button>
      </nav>
    </header>
  )
}
