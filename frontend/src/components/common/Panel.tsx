import {
  analysisPanelStyle,
  panelTitleStyle,
  panelHeadingStyle,
  panelDescriptionStyle,
} from '@/components/common/styles'
import type { ReactNode } from 'react'
export function Panel({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <section className={analysisPanelStyle}>
      <div className={panelHeadingStyle}>
        <div className="min-w-0">
          <h2 className={panelTitleStyle}>{title}</h2>
          {desc && <p className={panelDescriptionStyle}>{desc}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}
