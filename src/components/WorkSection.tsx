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

export default function WorkSection() {
  const [activeTab, setActiveTab] = useState<WorkTab>('experience')
  const items = activeTab === 'experience' ? experienceItems : projectItems

  return (
    <section className="work-section">
      <div className="work-section__heading-wrap">
        <h2 className="work-section__heading">Work</h2>
      </div>

      <div className="work-section__tabs-wrap">
        <div className="work-section__tabs" role="tablist" aria-label="Work category">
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
        </div>
      </div>

      <hr className="work-section__divider" />

      <div className="work-section__grid-wrap">
        <div className="work-section__grid" role="tabpanel">
          {items.map((item) => (
            <WorkCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  )
}
