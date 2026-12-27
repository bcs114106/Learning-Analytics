import { readStored, useStored, writeStored } from '@/context/useStored'
import {
  drawerBackdropStyle,
  scopeBadgeStyle,
  outlineButtonStyle,
  errorMessageStyle,
} from '@/components/common/styles'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ParticipationPage, DifficultyPage } from '@/pages/shared/AnalysisPages'
import { BehaviorPage } from '@/pages/shared/BehaviorPages'

import { AdvancedPage } from '@/pages/shared/AdvancedPages'
import { Assistant } from '@/features/ai-assistant/Assistant'
import { LearningDetail } from '@/pages/shared/LearningDetail'
import { Gradebook } from '@/pages/teacher/Gradebook'
import { useRole } from '@/context/useRole'
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router'
import { RoleProvider } from '@/context/RoleContext'
import { Sidebar } from '@/components/layout/Sidebar'
import { Navbar } from '@/components/layout/Navbar'
import { getMenus, behaviorIds, advancedIds, detailIds, type Page } from '@/components/layout/navigation'
import { Courses } from '@/pages/shared/Courses'
import { StudentDashboard } from '@/pages/student/StudentDashboard'
import { TeacherDashboard } from '@/pages/teacher/TeacherDashboard'
import type { Role } from '@/types/user'

const errorNoticeStyle = errorMessageStyle + ' tablet:max-w-full'
const printLayout =
  'print:block! print:m-0! print:p-0! print:w-full! print:max-w-none! print:min-h-0! print:bg-white!'
const filterBarStyle =
  'print:hidden! workspace-sm:[&_label]:min-w-0 workspace-sm:[&_label]:basis-[180px] workspace-sm:[&_select]:max-w-full ' +
  'flex items-end gap-4.5 flex-wrap bg-white ' +
  'border border-[#ebe8f1] rounded-[14px] py-4.5 px-[21px] mb-6.5 ' +
  'shadow-[0_2px_8px_#3d305006] min-w-0 compact:p-[15px] ' +
  'tablet:max-w-full tablet:gap-3 tablet:p-4 tablet:mb-5 ' +
  'phone:p-3.5 phone:rounded-[13px] teacher:bg-night-panel teacher:border-night-border ' +
  'teacher:shadow-[0_3px_12px_#100b2114] desktop:py-[9px] desktop:px-3 desktop:mb-2.5 desktop:gap-3 ' +
  'desktop:rounded-[10px] desktop:items-center'
const filterFieldStyle =
  'flex flex-1 min-w-[200px] max-w-[410px] flex-col gap-2 ' +
  'compact:grow compact:basis-full compact:min-w-0 tablet:w-full tablet:max-w-none ' +
  'tablet:grow tablet:basis-[min(240px,100%)] tablet:min-w-0 ' +
  'phone:grow phone:basis-full phone:max-w-none desktop:gap-1 desktop:min-w-[160px] desktop:max-w-[340px]'
const filterCaptionStyle =
  'text-[12px] font-[650] text-[#726c82] teacher:text-[#c7badb] ' + 'desktop:text-[11px]'
const filterSelectStyle =
  'tablet:w-full tablet:min-h-11 desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] ' +
  'desktop:text-[12px]'
const profileButtonStyle =
  outlineButtonStyle + ' phone:w-full desktop:py-[5px] desktop:px-2 desktop:text-[11px]'
const profileFieldStyle =
  'flex flex-col gap-1.5 min-w-0 grow basis-[170px] desktop:flex-initial desktop:flex-row ' +
  'desktop:items-center desktop:gap-[9px]'
const profileCaptionStyle = 'text-[12px] text-[#81738f] desktop:whitespace-nowrap'
const profileValueStyle = 'text-[15px] leading-[1.5] wrap-anywhere desktop:text-[13px]'

export default function App() {
  const [initialPage] = useState(() => {
    const role = readStored<Role>('role', 'teacher')
    const saved = readStored('page', 'overview')
    return getMenus(role).some((g) => g.items.some((item) => item.id === saved)) ? saved : 'overview'
  })
  return (
    <MemoryRouter initialEntries={['/' + initialPage]}>
      <AppRoutes />
    </MemoryRouter>
  )
}
function AppRoutes() {
  const page = useLocation().pathname.slice(1) as Page
  return (
    <RoleProvider page={page}>
      <Workspace page={page} />
    </RoleProvider>
  )
}
// Restore after asynchronous data has given the page enough height.
function useReloadScroll(page: Page) {
  const initialPage = useRef<Page | null>(page)
  useLayoutEffect(() => {
    if (page !== initialPage.current) initialPage.current = null
    const save = () => {
      try {
        sessionStorage.setItem('learning:scroll', JSON.stringify({ page, y: window.scrollY }))
      } catch {
        /* storage unavailable */
      }
    }
    window.addEventListener('pagehide', save)
    let observer: ResizeObserver | undefined
    if (
      page === initialPage.current &&
      (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type === 'reload'
    ) {
      try {
        const saved = JSON.parse(sessionStorage.getItem('learning:scroll') ?? 'null')
        if (saved?.page === page && saved.y > 0) {
          observer = new ResizeObserver(() => {
            window.scrollTo(0, saved.y)
            if (window.scrollY >= saved.y - 1) observer?.disconnect()
          })
          observer.observe(document.body)
        }
      } catch {
        /* no saved position */
      }
    }
    const cancel = () => observer?.disconnect()
    const timeout = window.setTimeout(cancel, 4000)
    window.addEventListener('wheel', cancel)
    window.addEventListener('touchstart', cancel)
    return () => {
      cancel()
      clearTimeout(timeout)
      window.removeEventListener('wheel', cancel)
      window.removeEventListener('touchstart', cancel)
      window.removeEventListener('pagehide', save)
    }
  }, [page])
}

function useAssistantPreferences(role: Role) {
  // Start both roles with the previous shared settings on first upgrade.
  const [defaults] = useState(() => ({
    open: readStored('assistantOpen', false),
    width: readStored('assistantWidth', 360, true),
  }))
  const teacherOpen = useStored('assistantOpen:teacher', defaults.open, true)
  const studentOpen = useStored('assistantOpen:student', defaults.open, true)
  const teacherWidth = useStored('assistantWidth:teacher', defaults.width, true)
  const studentWidth = useStored('assistantWidth:student', defaults.width, true)
  const [assistantOpen, setAssistantOpen] = role === 'teacher' ? teacherOpen : studentOpen
  const [width, setWidth] = role === 'teacher' ? teacherWidth : studentWidth
  return { assistantOpen, setAssistantOpen, width, setWidth }
}

function Workspace({ page }: { page: Page }) {
  const navigate = useNavigate()
  const {
    role,
    scoped,
    scopeKey,
    courseId,
    studentId,
    courses,
    courseRequest,
    teacherStudentId,
    studentsRequest,
    selectedCourse,
    changeCourse,
    chooseTeacherStudent,
    classOnlyPage,
    switchRole,
  } = useRole()
  const [search, setSearch] = useStored('courseSearch', '')
  const { assistantOpen, setAssistantOpen, width, setWidth } = useAssistantPreferences(role)
  const [menuOpen, setMenuOpen] = useState(false)
  useReloadScroll(page)
  const tabs = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const nav = tabs.current
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!nav || !active) return
    const reveal = () => {
      const item = active.getBoundingClientRect()
      const bounds = nav.getBoundingClientRect()
      if (item.left < bounds.left || item.right > bounds.right) {
        nav.scrollLeft += item.left - bounds.left - (bounds.width - item.width) / 2
      }
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(nav)
    return () => observer.disconnect()
  }, [page, role])
  const [collapsed, setCollapsed] = useStored('collapsed', false, true)
  // Keep manual overrides for this tab, including reloads.
  const [themes, setThemes] = useStored('themes', { teacher: true, student: false })
  const dark = themes[role]
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#211b2e' : '#7962a4')
  }, [dark])
  const menuButton = useRef<HTMLButtonElement>(null)

  // Mobile drawers are overlays: avoid scrolling the dashboard behind them.
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)')
    const original = document.body.style.overflow
    const sync = () => {
      document.body.style.overflow = mq.matches && (menuOpen || assistantOpen) ? 'hidden' : original
      if (!mq.matches && menuOpen) setMenuOpen(false)
    }
    sync()
    mq.addEventListener('change', sync)
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (assistantOpen) setAssistantOpen(false)
      else if (menuOpen) {
        setMenuOpen(false)
        menuButton.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = original
      mq.removeEventListener('change', sync)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen, assistantOpen, setAssistantOpen])

  function selectPage(next: Page) {
    writeStored('page', next)
    navigate('/' + next, { replace: true })
    setMenuOpen(false)
    window.scrollTo(0, 0)
  }

  function closeMenu() {
    setMenuOpen(false)
    menuButton.current?.focus()
  }

  function openAssistant() {
    setMenuOpen(false)
    setAssistantOpen(true)
  }

  const menus = getMenus(role)
  const activeGroup = menus.find((g) => g.items.some((item) => item.id === page)) ?? menus[0]
  const activeItem = activeGroup.items.find((item) => item.id === page) ?? activeGroup.items[0]

  function changeRole(next: Role) {
    if (next === role) return
    switchRole(next)
    selectPage('overview')
    setSearch('')
  }
  function inspectStudent(id: string) {
    chooseTeacherStudent(id)
    selectPage('overview')
  }

  return (
    <div
      className={`workspace-theme ${printLayout} flex min-h-screen tablet:block ${dark ? 'theme-dark' : ''} ${collapsed ? 'screen:[--rail:68px]' : 'screen:[--rail:220px] notebook:[--rail:198px]'}`}
      style={{ '--panel-width': width + 'px' } as React.CSSProperties}
    >
      <Sidebar {...{ collapsed, menuOpen, closeMenu, menus, activeGroup, selectPage, openAssistant }} />
      <main
        className={
          printLayout +
          ' screen:pt-(--nav-height) screen:@container flex-1 min-w-0 tablet:w-full tablet:max-w-full teacher:bg-night-bg ' +
          (assistantOpen ? 'desktop:mr-(--panel)' : '')
        }
      >
        <Navbar
          {...{
            menuOpen,
            menuButton,
            setMenuOpen,
            setAssistantOpen,
            assistantOpen,
            dark,
            collapsed,
            setCollapsed,
          }}
          toggleTheme={() => setThemes({ ...themes, [role]: !dark })}
          switchRole={changeRole}
        />

        <div
          className={
            printLayout +
            ' *:min-w-0 tablet:[&>section]:max-w-full tablet:[&>div]:max-w-full max-w-[1440px] my-0 mx-auto pt-8.5 ' +
            'pb-12.5 px-9.5 min-w-0 laptop:py-7 laptop:px-6 ' +
            'compact:py-5.5 compact:px-4 tablet:w-full tablet:max-w-full tablet:pt-6 ' +
            'tablet:pb-[max(40px,env(safe-area-inset-bottom))] tablet:px-5 ' +
            'phone:pt-5 phone:pb-[max(34px,env(safe-area-inset-bottom))] phone:px-[13px] ' +
            'phone:pl-[max(13px,env(safe-area-inset-left))] phone:pr-[max(13px,env(safe-area-inset-right))] ' +
            'desktop:max-w-[1800px] desktop:pt-4 desktop:pb-6 desktop:px-5.5 ' +
            'notebook:p-3.5'
          }
        >
          <section
            className={
              'print:hidden! workspace-sm:flex-wrap flex items-end justify-between gap-4 mb-6 ' +
              'desktop:mb-2.5 desktop:items-center tablet:gap-2.5 tablet:mb-5 ' +
              'compact:items-start compact:flex-col phone:mb-4 phone:gap-[5px] ' +
              'tablet:max-w-full'
            }
          >
            <div className="min-w-0">
              <h1 className="desktop:text-[25px] phone:text-[22px]">{activeGroup.label}</h1>
            </div>
            <span className={scopeBadgeStyle}>
              {scoped.role === 'student'
                ? '學生 ' + scoped.studentId
                : courseId
                  ? '班級分析'
                  : courses.length > 0
                    ? courses.length + ' 門正式 OOP 課程'
                    : '課程資料'}
            </span>
          </section>

          {courseRequest.error && <div className={errorNoticeStyle}>{courseRequest.error}</div>}

          {role === 'teacher' ? (
            <section className={filterBarStyle}>
              <label className={filterFieldStyle}>
                <span className={filterCaptionStyle}>分析課程</span>
                <select
                  className={filterSelectStyle}
                  value={courseId}
                  onChange={(e) => changeCourse(e.target.value)}
                >
                  <option value="">全部 OOP 課程</option>
                  {courses.map((c) => (
                    <option key={c.unit_id} value={c.unit_id}>
                      {c.course_name ?? '未命名課程'}
                    </option>
                  ))}
                </select>
              </label>
              <label className={filterFieldStyle}>
                <span className={filterCaptionStyle}>分析對象</span>
                <select
                  className={filterSelectStyle}
                  aria-label="分析對象"
                  disabled={!courseId || studentsRequest.loading || !!studentsRequest.error}
                  value={teacherStudentId}
                  onChange={(e) => chooseTeacherStudent(e.target.value)}
                >
                  <option value="">
                    {!courseId
                      ? '全部課程（請先選課程以篩選學生）'
                      : studentsRequest.loading
                        ? '載入中…'
                        : '全班學生'}
                  </option>
                  {(studentsRequest.data ?? []).map((s) => (
                    <option key={s.student_id} value={s.student_id}>
                      學生 {s.student_id}
                    </option>
                  ))}
                </select>
              </label>
              <div
                className={
                  'flex grow basis-full gap-2.5 flex-wrap items-center ' +
                  'justify-between max-w-none phone:items-start desktop:grow desktop:basis-[220px] desktop:justify-end ' +
                  'desktop:gap-[5px]'
                }
              >
                <span className="text-[12px] text-[#81738f] flex-1 min-w-25 text-left teacher:text-[#c2b4d7] desktop:text-[11px] desktop:leading-[1.4]">
                  {classOnlyPage
                    ? page === 'grades'
                      ? '全班成績清單 · 可點選學生檢視個人'
                      : '本分頁呈現班級統計'
                    : studentId
                      ? '正在分析：學生 ' + studentId + '（教師端）'
                      : courseId
                        ? '正在分析：全班學生'
                        : '正在分析：全部 OOP 課程'}
                </span>
                {studentId && (
                  <button className={profileButtonStyle} onClick={() => chooseTeacherStudent('')}>
                    返回全班
                  </button>
                )}
                {page !== 'grades' && (
                  <button className={profileButtonStyle} onClick={() => selectPage('grades')}>
                    查看學生成績
                  </button>
                )}
                {classOnlyPage && studentId && (
                  <button className={profileButtonStyle} onClick={() => selectPage('overview')}>
                    個人分析
                  </button>
                )}
              </div>
            </section>
          ) : (
            <section className={filterBarStyle}>
              <div className={profileFieldStyle}>
                <small className={profileCaptionStyle}>目前學習課程</small>
                <strong className={profileValueStyle}>
                  {selectedCourse?.course_name ?? '課程 ' + courseId}
                </strong>
              </div>
              <div className={profileFieldStyle}>
                <small className={profileCaptionStyle}>目前學生</small>
                <strong className={profileValueStyle}>學生 {studentId}</strong>
              </div>
            </section>
          )}
          {activeGroup.items.length > 1 && (
            <nav
              ref={tabs}
              className={
                'print:hidden! workspace-sm:max-w-full workspace-sm:overflow-auto flex items-center gap-1 overflow-x-auto whitespace-nowrap bg-white ' +
                'border border-[#e8e2f0] rounded-[10px] p-[5px] mt-0 mb-3 mx-0 ' +
                'scrollbar-thin teacher:bg-night-panel teacher:border-night-border ' +
                'tablet:flex tablet:mb-2.5 tablet:max-w-full'
              }
              aria-label={activeGroup.label + '分頁'}
            >
              {activeGroup.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-current={page === item.id ? 'page' : undefined}
                  className={
                    'shrink-0 min-h-9 border-0 rounded-md font-[650] text-[13px] py-[7px] px-3.5 tablet:min-h-10.5 tablet:py-2 tablet:px-3 ' +
                    (page === item.id
                      ? 'bg-[#ece4f7] text-[#684995] shadow-[inset_0_-2px_#9674c1] teacher:bg-[#47335e] teacher:text-[#f0e5ff] teacher:shadow-[inset_0_-2px_#b99add]'
                      : 'bg-transparent text-[#70647e] hover:bg-[#f4effa] teacher:text-[#c8bdd8] teacher:hover:bg-[#352a48]')
                  }
                  onClick={() => selectPage(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          )}
          {studentsRequest.error && <div className={errorNoticeStyle}>{studentsRequest.error}</div>}

          <Routes key={role + scopeKey + page}>
            <Route
              path="/overview"
              element={
                scoped.role === 'student' ? (
                  <StudentDashboard onNavigate={selectPage} />
                ) : (
                  <TeacherDashboard onNavigate={selectPage} />
                )
              }
            />
            <Route path="/courses" element={<Courses {...{ search, setSearch, selectPage }} />} />
            {role === 'teacher' && (
              <Route
                path="/grades"
                element={
                  <Gradebook
                    key={courseId}
                    courseId={courseId}
                    selectedStudent={teacherStudentId}
                    onInspect={inspectStudent}
                  />
                }
              />
            )}
            <Route path="/participation" element={<ParticipationPage key={scopeKey} {...scoped} />} />
            <Route
              path="/difficulty"
              element={<DifficultyPage key={courseId} role={role} courseId={courseId} />}
            />
            {detailIds.map((feature) => (
              <Route
                key={feature}
                path={'/' + feature}
                element={<LearningDetail key={feature + ':' + scopeKey} feature={feature} scope={scoped} />}
              />
            ))}
            {advancedIds.map((feature) => (
              <Route
                key={feature}
                path={'/' + feature}
                element={<AdvancedPage key={feature + ':' + scopeKey} feature={feature} {...scoped} />}
              />
            ))}
            {behaviorIds.map((feature) => (
              <Route
                key={feature}
                path={'/' + feature}
                element={<BehaviorPage key={feature + ':' + scopeKey} feature={feature} {...scoped} />}
              />
            ))}
          </Routes>
        </div>
      </main>
      {assistantOpen && (
        <button
          type="button"
          className={
            drawerBackdropStyle +
            ' tablet:top-(--nav-height) tablet:h-[calc(100dvh-var(--nav-height))] tablet:z-65'
          }
          aria-label="關閉 AI 助理"
          onClick={() => setAssistantOpen(false)}
        />
      )}
      {assistantOpen && (
        <Assistant
          key={role + ':' + scopeKey}
          width={width}
          setWidth={setWidth}
          scope={scoped}
          viewerRole={role}
          page={page}
          title={activeGroup.label + ' · ' + activeItem.label}
          onClose={() => setAssistantOpen(false)}
        />
      )}
    </div>
  )
}
