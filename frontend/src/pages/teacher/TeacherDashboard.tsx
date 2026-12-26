import { noticeStyle } from '@/components/common/styles'
import { useRole } from '@/context/useRole'
import type { Page } from '@/components/layout/navigation'
import { useRemote } from '@/api/useRemote'
import { dashboardUrl } from '@/api/teacherApi'
import type { Overview } from '@/types/analytics'
import { Dashboard } from '@/pages/shared/Dashboard'
export function TeacherDashboard({ onNavigate }: { onNavigate: (p: Page) => void }) {
  const { scoped, scopeKey, courses } = useRole()
  const request = useRemote<Overview>(dashboardUrl(scoped.courseId))
  return (
    <>
      {request.error && <div className={`notice error ${noticeStyle}`}>{request.error}</div>}
      <Dashboard
        key={scopeKey}
        {...scoped}
        overview={request.data}
        personal={null}
        courses={courses}
        onNavigate={onNavigate}
      />
    </>
  )
}
