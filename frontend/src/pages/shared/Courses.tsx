import {
  emptyMessageStyle,
  panelHeadingStyle,
  panelDescriptionStyle,
  outlineButtonStyle,
  panelSearchStyle,
} from '@/components/common/styles'
import { useRole } from '@/context/useRole'
import type { Page } from '@/components/layout/navigation'
const fmt = (value: number | null | undefined) => (value == null ? '—' : value.toLocaleString('zh-TW'))

export function Courses({
  search,
  setSearch,
  selectPage,
}: {
  search: string
  setSearch: (s: string) => void
  selectPage: (p: Page) => void
}) {
  const { courses, courseId, role, studentId, courseRequest, changeCourse } = useRole()
  const filteredCourses = courses.filter(
    (c) =>
      (role === 'teacher' || String(c.unit_id) === courseId) &&
      (c.course_name ?? '').toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <section
      className={
        'panel bg-white [border:1px_solid_#ebe8f1] rounded-[15px] p-6 ' +
        '[box-shadow:0_3px_12px_#3d305006] min-w-0 compact:p-[17px] ' +
        'tablet:p-[17px] tablet:max-w-full phone:p-3.5 phone:rounded-[13px] ' +
        'teacher:bg-night-panel teacher:border-night-border teacher:[box-shadow:0_3px_12px_#100b2114] ' +
        'desktop:py-[13px] desktop:px-[15px] desktop:rounded-[11px]'
      }
    >
      <div className={`panel-heading ${panelHeadingStyle}`}>
        <div className="min-w-0">
          <h2 className="tablet:text-[16px] desktop:text-[15px]">
            {role === 'teacher' ? '課程清單' : '我的修課資料'}
          </h2>
          <p className={panelDescriptionStyle}>
            {role === 'teacher' ? '依正式 OOP 課程篩選' : '目前個人檢視所屬課程'}
          </p>
        </div>
        <input
          className={panelSearchStyle}
          type="search"
          aria-label="搜尋課程"
          placeholder="搜尋課程名稱"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>課程 ID</th>
              <th>課程名稱</th>
              <th>{role === 'teacher' ? '修課學生 ID 數' : '學生 ID'}</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {filteredCourses.map((c) => (
              <tr key={c.unit_id}>
                <td>{c.unit_id}</td>
                <td>{c.course_name}</td>
                <td>{role === 'teacher' ? fmt(c.student_count) : studentId}</td>
                <td>
                  <button
                    className={`text-button ${outlineButtonStyle}`}
                    onClick={() => {
                      changeCourse(String(c.unit_id))
                      selectPage('overview')
                    }}
                  >
                    查看
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!courseRequest.loading && !filteredCourses.length && (
        <p className={`empty ${emptyMessageStyle}`}>沒有符合的課程。</p>
      )}
    </section>
  )
}
