import { noticeStyle } from '@/components/common/styles'
import { useRole } from '@/context/useRole'
import type { Page } from '@/components/layout/navigation'
import { useRemote } from '@/api/useRemote'
import { studentOverviewUrl } from '@/api/studentApi'
import type { StudentOverview } from '@/types/analytics'
import { Dashboard } from '@/pages/shared/Dashboard'
export function StudentDashboard({ onNavigate }: { onNavigate: (p: Page) => void }) {
  const { scoped, scopeKey, courses } = useRole()
  const request = useRemote<StudentOverview>(
    scoped.courseId && scoped.studentId ? studentOverviewUrl(scoped.courseId, scoped.studentId) : null,
  )
  return (
    <>
      {request.error && <div className={`notice error ${noticeStyle}`}>{request.error}</div>}
      <Dashboard
        key={scopeKey}
        {...scoped}
        overview={null}
        personal={request.data}
        courses={courses}
        onNavigate={onNavigate}
      />
    </>
  )
}
