import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import './WorkDetail.css'
import type { WorkItem } from './workData'
import { GithubIcon, LiveLinkIcon, BackArrowIcon } from './WorkIcons'

export type SplashOrigin = { x: number; y: number; diameter: number }

type WorkDetailProps = {
  item: WorkItem
  origin: SplashOrigin
  onClose: () => void
}

// Named + tunable per the design spec - eyeball/adjust these once the
// transition is running in the browser.
const IMAGE_MORPH_DURATION = 0.4 // must match WorkCard's image transition
const SPLASH_DURATION = 0.55
const SPLASH_START_DELAY = 0.05 // splash begins slightly after the image morph starts
const CONTENT_STAGGER = 0.07
const CONTENT_FADE_OUT_DURATION = 0.25 // on close, content fades out before splash/image reverse

const OPEN_SETTLE_MS = Math.max(IMAGE_MORPH_DURATION, SPLASH_START_DELAY + SPLASH_DURATION) * 1000

const contentItemVariants = {
  hidden: { opacity: 0, y: 12, transition: { duration: CONTENT_FADE_OUT_DURATION, ease: 'easeInOut' as const } },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: 'easeOut' as const, delay: i * CONTENT_STAGGER },
  }),
}

export default function WorkDetail({ item, origin, onClose }: WorkDetailProps) {
  const [contentVisible, setContentVisible] = useState(false)

  useEffect(() => {
    // Reuses the same scroll-lock pattern App.tsx uses for the boot
    // sequence - `html` is the real scrolling element here, not `body`.
    document.documentElement.style.overflow = 'hidden'
    // Hide the header (hamburger + socials) while detail is open - the CSS
    // rule keyed on this class uses !important to override the JS inline
    // opacity the scroll handler sets. Removed on cleanup so the header
    // restores to whatever opacity the scroll position dictates.
    document.documentElement.classList.add('work-detail-open')
    const settleTimer = setTimeout(() => setContentVisible(true), OPEN_SETTLE_MS)
    return () => {
      document.documentElement.style.overflow = ''
      document.documentElement.classList.remove('work-detail-open')
      clearTimeout(settleTimer)
    }
  }, [])

  const handleClose = () => {
    setContentVisible(false)
    setTimeout(onClose, CONTENT_FADE_OUT_DURATION * 1000)
  }

  return (
    <div className="work-detail">
      <motion.div
        className="work-detail__splash"
        style={{
          left: origin.x,
          top: origin.y,
          width: origin.diameter,
          height: origin.diameter,
          marginLeft: -origin.diameter / 2,
          marginTop: -origin.diameter / 2,
        }}
        initial={{ scale: 0 }}
        animate={{ scale: 1, transition: { duration: SPLASH_DURATION, ease: 'easeInOut', delay: SPLASH_START_DELAY } }}
        exit={{ scale: 0, transition: { duration: SPLASH_DURATION, ease: 'easeInOut' } }}
      />

      <div className="work-detail__scroll">
        <div className="work-detail__inner">
          <button type="button" className="work-detail__back" onClick={handleClose}>
            <BackArrowIcon className="work-detail__back-icon" />
            Back
          </button>

          <motion.div
            className="work-detail__image"
            layoutId={`work-image-${item.id}`}
            transition={{ duration: IMAGE_MORPH_DURATION, ease: 'easeInOut' }}
          >
            {item.image && <img src={item.image} alt={item.title} />}
          </motion.div>

          <motion.div
            className="work-detail__icons"
            custom={0}
            initial="hidden"
            animate={contentVisible ? 'visible' : 'hidden'}
            variants={contentItemVariants}
          >
            <a
              className="work-detail__icon-button"
              href={item.githubUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${item.title} on GitHub`}
            >
              <GithubIcon className="work-detail__icon" />
            </a>
            {item.liveUrl && (
              <a
                className="work-detail__icon-button"
                href={item.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${item.title} live site`}
              >
                <LiveLinkIcon className="work-detail__icon" />
              </a>
            )}
          </motion.div>

          {item.techStack && item.techStack.length > 0 && (
            <motion.div
              className="work-detail__tags"
              custom={1}
              initial="hidden"
              animate={contentVisible ? 'visible' : 'hidden'}
              variants={contentItemVariants}
            >
              {item.techStack.map((tech) => (
                <span className="work-detail__tag" key={tech}>
                  {tech}
                </span>
              ))}
            </motion.div>
          )}

          <motion.div
            className="work-detail__text"
            custom={2}
            initial="hidden"
            animate={contentVisible ? 'visible' : 'hidden'}
            variants={contentItemVariants}
          >
            <h3 className="work-detail__title">{item.title}</h3>
            {item.description?.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
          </motion.div>
        </div>
      </div>
    </div>
  )
}
