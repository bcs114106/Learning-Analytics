import {
  emptyMessageStyle,
  tableScrollStyle,
  panelBaseStyle,
  panelTitleStyle,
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
    <section className={panelBaseStyle}>
      <div className={panelHeadingStyle}>
        <div className="min-w-0">
          <h2 className={panelTitleStyle}>{role === 'teacher' ? '課程清單' : '我的修課資料'}</h2>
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
      <div className={tableScrollStyle}>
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
                    className={outlineButtonStyle}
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
        <p className={emptyMessageStyle}>沒有符合的課程。</p>
      )}
    </section>
  )
}
