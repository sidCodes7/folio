import { motion } from 'framer-motion'
import './WorkCard.css'
import type { WorkItem } from './workData'

type WorkCardProps = {
  item: WorkItem
  index: number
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

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.48 2 2 6.58 2 12.2c0 4.5 2.87 8.32 6.84 9.67.5.1.68-.22.68-.49 0-.24-.01-1.04-.01-1.88-2.78.61-3.37-1.21-3.37-1.21-.46-1.18-1.11-1.5-1.11-1.5-.9-.63.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.89 1.55 2.34 1.1 2.91.84.09-.66.35-1.1.63-1.35-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.3 9.3 0 0 1 2.5-.35c.85 0 1.7.12 2.5.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.79-4.57 5.05.36.32.68.95.68 1.92 0 1.39-.01 2.51-.01 2.85 0 .27.18.6.69.49A10.02 10.02 0 0 0 22 12.2C22 6.58 17.52 2 12 2Z"
      />
    </svg>
  )
}

function LiveLinkIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none" />
      <path d="M8.3 8.3a5.2 5.2 0 0 0 0 7.4" />
      <path d="M15.7 8.3a5.2 5.2 0 0 1 0 7.4" />
      <path d="M5.3 5.3a9.5 9.5 0 0 0 0 13.4" />
      <path d="M18.7 5.3a9.5 9.5 0 0 1 0 13.4" />
    </svg>
  )
}

export default function WorkCard({ item, index }: WorkCardProps) {
  return (
    <motion.article
      className="work-card"
      initial={{ opacity: 0, y: 28 }}
      whileInView={{
        opacity: 1,
        y: 0,
        transition: { duration: 0.4, ease: 'easeOut', delay: index * STAGGER_SECONDS },
      }}
      viewport={{ once: true, amount: 0.3 }}
      whileHover={{ scale: 1.08, zIndex: 5, transition: { duration: 0.25, ease: 'easeOut' } }}
    >
      <div className="work-card__image">
        {item.image && <img src={item.image} alt={item.title} />}
      </div>
      <div className="work-card__footer">
        <div className="work-card__links">
          <a
            className="work-card__icon-link"
            href={item.githubUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${item.title} on GitHub`}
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
