import { useState } from 'react'
import { motion } from 'framer-motion'
import './WorkSection.css'
import WorkCard from './WorkCard'
import { experienceItems, projectItems } from './workData'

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
  const items = activeTab === 'experience' ? experienceItems : projectItems

  return (
    <section className="work-section">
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
            <WorkCard key={item.id} item={item} index={index} />
          ))}
        </div>
      </div>
    </section>
  )
}
