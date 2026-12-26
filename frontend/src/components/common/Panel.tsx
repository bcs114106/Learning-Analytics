import { analysisPanelStyle, panelHeadingStyle, panelDescriptionStyle } from '@/components/common/styles'
import type { ReactNode } from 'react'
export function Panel({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <section className={`panel analysis-panel ${analysisPanelStyle}`}>
      <div className={`panel-heading ${panelHeadingStyle}`}>
        <div className="min-w-0">
          <h2 className="tablet:text-[16px] desktop:text-[15px]">{title}</h2>
          {desc && <p className={panelDescriptionStyle}>{desc}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}
