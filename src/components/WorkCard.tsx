import { useRef } from 'react'
import { motion } from 'framer-motion'
import './WorkCard.css'
import type { WorkItem } from './workData'
import { GithubIcon, LiveLinkIcon } from './WorkIcons'

type WorkCardProps = {
  item: WorkItem
  index: number
  isOpen: boolean
  onOpen: (item: WorkItem, rect: DOMRect) => void
}

// Each card triggers its own whileInView independently (rather than relying
// on variant propagation from a shared parent) - the grid's children get
// unmounted/remounted wholesale on every tab switch (Experience <-> Projects
// use different item arrays/keys), and a parent-driven "animate" only
// re-fires when the parent's OWN state changes, not when new children
// happen to mount under an unchanged parent. Relying on the parent left
// every freshly-mounted card stuck at its hidden/opacity:0 state after the
// first tab switch. The stagger is done manually via a per-index delay
// instead of staggerChildren for the same reason.
const STAGGER_SECONDS = 0.08

export default function WorkCard({ item, index, isOpen, onOpen }: WorkCardProps) {
  const cardRef = useRef<HTMLElement>(null)

  const handleClick = () => {
    const rect = cardRef.current?.getBoundingClientRect()
    if (rect) onOpen(item, rect)
  }

  return (
    <motion.article
      ref={cardRef}
      className="work-card"
      onClick={handleClick}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{
        opacity: 1,
        y: 0,
        transition: { duration: 0.4, ease: 'easeOut', delay: index * STAGGER_SECONDS },
      }}
      viewport={{ once: true, amount: 0.3 }}
      whileHover={{ scale: 1.08, zIndex: 5, transition: { duration: 0.25, ease: 'easeOut' } }}
    >
      <motion.div
        className="work-card__image"
        layoutId={`work-image-${item.id}`}
        style={{ opacity: isOpen ? 0 : 1 }}
        // Duration/easing must match WorkDetail's IMAGE_MORPH_DURATION - whichever
        // side of the shared layoutId is animating "to" drives the transition.
        transition={{ duration: 0.4, ease: 'easeInOut' }}
      >
        {item.image && <img src={item.image} alt={item.title} />}
      </motion.div>
      <div className="work-card__footer">
        <div className="work-card__links">
          <a
            className="work-card__icon-link"
            href={item.githubUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${item.title} on GitHub`}
            onClick={(e) => e.stopPropagation()}
          >
            <GithubIcon className="work-card__icon" />
          </a>
          {item.liveUrl && (
            <a
              className="work-card__icon-link"
              href={item.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${item.title} live site`}
              onClick={(e) => e.stopPropagation()}
            >
              <LiveLinkIcon className="work-card__icon" />
            </a>
          )}
        </div>
        <span className="work-card__more" aria-hidden="true">
          more…
        </span>
      </div>
    </motion.article>
  )
}
