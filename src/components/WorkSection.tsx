import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import './WorkSection.css'
import WorkCard from './WorkCard'
import WorkDetail, { type SplashOrigin } from './WorkDetail'
import { experienceItems, projectItems, type WorkItem } from './workData'

type WorkTab = 'experience' | 'projects'

const TAB_LABELS: Record<WorkTab, string> = {
  experience: 'Experience',
  projects: 'Projects',
}

const TAB_ORDER: WorkTab[] = ['experience', 'projects']

// Fade-in-and-rise-up reveal, triggered once when each element first enters
// the viewport (not scroll-progress-linked - unlike the About Me/model
// curtain, a reversible fade here would flicker in/out as the user scrolls
// a multi-card grid up and down, which reads as janky rather than
// intentional). Tabs animate as a single group (they're one control, not a
// list).
const revealVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' as const } },
}

export default function WorkSection() {
  const [activeTab, setActiveTab] = useState<WorkTab>('experience')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [splashOrigin, setSplashOrigin] = useState<SplashOrigin | null>(null)
  const items = activeTab === 'experience' ? experienceItems : projectItems
  const selectedItem = [...experienceItems, ...projectItems].find((item) => item.id === selectedId) as
    | WorkItem
    | undefined

  const handleOpen = (item: WorkItem, rect: DOMRect) => {
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const farthestX = Math.max(x, window.innerWidth - x)
    const farthestY = Math.max(y, window.innerHeight - y)
    const diameter = Math.sqrt(farthestX ** 2 + farthestY ** 2) * 2
    setSplashOrigin({ x, y, diameter })
    setSelectedId(item.id)
  }

  const handleClose = () => {
    setSelectedId(null)
    setSplashOrigin(null)
  }

  return (
    <section id="work" className="work-section">
      <div className="work-section__heading-wrap">
        <h2 className="work-section__heading">Work</h2>
      </div>

      <div className="work-section__tabs-wrap">
        <motion.div
          className="work-section__tabs"
          role="tablist"
          aria-label="Work category"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.4 }}
          variants={revealVariants}
        >
          {TAB_ORDER.map((tab) => {
            const isActive = activeTab === tab
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={
                  'work-section__tab' + (isActive ? ' work-section__tab--active' : '')
                }
                onClick={() => setActiveTab(tab)}
              >
                {TAB_LABELS[tab]}
                {isActive && (
                  <motion.div
                    layoutId="work-tab-underline"
                    className="work-section__tab-underline"
                    transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                  />
                )}
              </button>
            )
          })}
        </motion.div>
      </div>

      <hr className="work-section__divider" />

      <div className="work-section__grid-wrap">
        <div className="work-section__grid" role="tabpanel">
          {items.map((item, index) => (
            <WorkCard
              key={item.id}
              item={item}
              index={index}
              isOpen={item.id === selectedId}
              onOpen={handleOpen}
            />
          ))}
        </div>
      </div>

      <AnimatePresence>
        {selectedItem && splashOrigin && (
          <WorkDetail key={selectedItem.id} item={selectedItem} origin={splashOrigin} onClose={handleClose} />
        )}
      </AnimatePresence>
    </section>
  )
}
