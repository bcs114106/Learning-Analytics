import { apiFetch } from "./api"
import { useEffect, useRef, useState } from 'react'
import { ParticipationPage, DifficultyPage } from './AnalysisPages'
import { BehaviorPage, type BehaviorFeature } from './BehaviorPages'

import { AdvancedPage, advancedMenus, type AdvancedFeature } from './AdvancedPages'
import { Assistant } from './Assistant'
import { Dashboard } from './Dashboard'

type Role = 'student' | 'teacher'
type Page = 'overview' | 'courses' | 'participation' | 'difficulty' | BehaviorFeature | AdvancedFeature
const behaviorMenus: {id:BehaviorFeature; label:string; hint:string}[] = [
  {id:'errors',label:'解題錯誤歷程',hint:'分析提交錯誤、重複失敗與錯誤修正。'},
  {id:'habits',label:'學習習慣分析',hint:'檢視學習頻率、時段與活躍度。'},
  {id:'deadlines',label:'作業期限行為',hint:'比較提交時間與期限、準時與逾期情況。'},
  {id:'feedback',label:'評測回饋使用',hint:'比較評測紀錄查看與後續重試表現。'},
  {id:'progress',label:'學習進展追蹤',hint:'檢視每週新增通過、累計通過與錯誤率。'},
]
type Course = { unit_id: number; course_name: string | null; student_count: number }
type Student = { student_id: number }
type Overview = {
  total_courses: number
  total_students: number
  total_enrollments: number
  total_problems: number
  total_submissions: number
  total_actions: number
}
type StudentOverview = {
  submissions: number
  attempted_problems: number
  total_problems: number
  actions: number
}
type Remote<T> = { url: string | null; data: T | null; error: string; loading: boolean }

function useRemote<T>(url: string | null) {
  const [state, setState] = useState<Remote<T>>({
    url: null, data: null, error: '', loading: false,
  })
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    setState({ url, data: null, error: '', loading: true })
    apiFetch(url, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('HTTP ' + response.status)
        return response.json() as Promise<T>
      })
      .then(data => {
        if (!controller.signal.aborted) setState({ url, data, error: '', loading: false })
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setState({ url, data: null, error: '資料載入失敗，請確認分析資料或後端服務。', loading: false })
      })
    return () => controller.abort()
  }, [url])
  return state.url === url
    ? state
    : { url, data: null, error: '', loading: !!url }
}

const fmt = (value: number | null | undefined) =>
  value == null ? '—' : value.toLocaleString('zh-TW')

function App() {
  const [role, setRole] = useState<Role>('teacher')
  const [page, setPage] = useState<Page>('overview')
  const [teacherCourseId, setTeacherCourseId] = useState('')
  // Verified in the supplied dataset: student 2090 has a course 64 enrollment.
  // Teacher selects the profile; student mode only shows that profile.
  const [profile, setProfile] = useState({courseId:'64',studentId:'2090'})
  const courseId = role==='teacher'?teacherCourseId:profile.courseId
  const studentId = role==='student'?profile.studentId:''
  const [search, setSearch] = useState('')
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  // Keep role and appearance in sync, including the mobile browser chrome.
  useEffect(() => {
    document.documentElement.dataset.learningRole = role
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    theme?.setAttribute('content', role === 'teacher' ? '#211b2e' : '#7962a4')
    return () => {
      delete document.documentElement.dataset.learningRole
      theme?.setAttribute('content', '#7962a4')
    }
  }, [role])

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
      else if (menuOpen) { setMenuOpen(false); menuButton.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = original
      mq.removeEventListener('change', sync)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen, assistantOpen])

  function selectPage(next: Page) {
    setPage(next)
    setMenuOpen(false)
    if (window.matchMedia('(max-width: 900px)').matches) window.scrollTo(0, 0)
  }

  function closeMenu() {
    setMenuOpen(false)
    menuButton.current?.focus()
  }

  function openAssistant() {
    setMenuOpen(false)
    setAssistantOpen(true)
  }

  const courseRequest = useRemote<Course[]>('/api/courses?oop_only=true')
  const courses = courseRequest.data ?? []
  const selectedCourse = courses.find(c => String(c.unit_id) === courseId)
  const profileCourse = courses.find(c=>String(c.unit_id)===profile.courseId)
  const teacherRequest = useRemote<Overview>(
    role === 'teacher' && page === 'overview' ? '/api/dashboard' + (courseId ? '?unit_id=' + courseId : '') : null
  )
  const studentsRequest = useRemote<Student[]>(
    role === 'teacher' && courseId ? '/api/courses/' + courseId + '/students' : null
  )
  const studentRequest = useRemote<StudentOverview>(
    role === 'student' && page === 'overview' && courseId && studentId
      ? '/api/courses/' + courseId + '/students/' + studentId + '/overview' : null
  )
  const activeAdvanced = advancedMenus.find(item => item.id === page)
  const activeBehavior = behaviorMenus.find(item => item.id === page)
  const summary = teacherRequest.data
  const personal = studentRequest.data
  const filteredCourses = courses.filter(c =>
    (role==='teacher'||String(c.unit_id)===profile.courseId) && (c.course_name ?? '').toLowerCase().includes(search.trim().toLowerCase())
  )
  function switchRole(next: Role) {
    if (next === role) return
    setRole(next)
    selectPage('overview')
    setSearch('')
  }

  function changeCourse(id: string) {
    if(role==='teacher')setTeacherCourseId(id)
  }

  return (
    <div className={'shell role-'+role}>
      {menuOpen && <button type="button" className="mobile-backdrop" aria-label="關閉功能選單" onClick={closeMenu}/>}
      <aside id="main-sidebar" className={'sidebar'+(menuOpen?' menu-open':'')}>
        <div className="mobile-drawer-heading"><strong>功能選單</strong><button type="button" className="mobile-drawer-close" onClick={closeMenu} aria-label="關閉功能選單">×</button></div>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>
          <div><strong>Learning Analytics</strong><small>程式設計學習分析</small></div>
        </div>
        <div className="nav-section">分析總覽</div>
        <nav aria-label="主要選單">
          <button className={'nav-item ' + (page === 'overview' ? 'selected' : '')}
            aria-current={page==='overview'?'page':undefined} onClick={() => selectPage('overview')}>
            <span className="nav-symbol" aria-hidden="true">▦</span>
            {role === 'teacher' ? '教師儀表板' : '個人儀表板'}
          </button>
          <button className={'nav-item ' + (page === 'courses' ? 'selected' : '')}
            onClick={() => selectPage('courses')}>
            <span className="nav-symbol" aria-hidden="true">≡</span>
            {role === 'teacher' ? '課程資料' : '我的課程'}
          </button>
          <div className="nav-section analysis-nav-label">學習分析</div>
          <button className={'nav-item ' + (page === 'participation' ? 'selected' : '')}
            onClick={() => selectPage('participation')}>
            <span className="nav-symbol" aria-hidden="true">▤</span>
            {role === 'teacher' ? '課程參與與完成' : '個人學習進度'}
          </button>
          <button className={'nav-item ' + (page === 'difficulty' ? 'selected' : '')}
            onClick={() => selectPage('difficulty')}>
            <span className="nav-symbol" aria-hidden="true">▥</span>
            題目與章節難度
          </button>
          {behaviorMenus.map(item => <button key={item.id}
            className={'nav-item ' + (page === item.id ? 'selected' : '')}
            onClick={() => selectPage(item.id)}>
            <span className="nav-symbol" aria-hidden="true">▥</span>{item.label}
          </button>)}
          <div className="nav-section analysis-nav-label">智慧分析</div>
          {advancedMenus.map(item => <button key={item.id} className={'nav-item '+(page===item.id?'selected':'')} onClick={()=>selectPage(item.id)}><span className="nav-symbol">◇</span>{item.id==='recommendation'&&role==='teacher'?'題目教學建議':item.id==='report'?(role==='teacher'?'班級分析報告':'個人分析報告'):item.label}</button>)}
          <button className="nav-item" onClick={openAssistant}><span className="nav-symbol">✦</span>{role==='student'?'AI 學習助理':'AI 教學助理'}</button>
        </nav>
        <div className="sidebar-footer">
          <span className="connection-dot" />
          <span>{courseRequest.error ? '資料連線異常' : courseRequest.loading ? '連線中' : (import.meta.env.PROD?'分析資料已載入':'資料服務已連線')}</span>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div className="topbar-brand">
            <button type="button" ref={menuButton} className="mobile-menu-toggle" aria-label="開啟功能選單" aria-expanded={menuOpen} aria-controls="main-sidebar" onClick={()=>setMenuOpen(v=>!v)}><span aria-hidden="true">☰</span></button>
            <div className="topbar-title">AI 智慧程式設計學習分析系統</div>
          </div>
          <div className="header-actions"><button className="assistant-toggle" onClick={()=>{setMenuOpen(false);setAssistantOpen(v=>!v)}}>✦ {role==='student'?'AI 學習助理':'AI 教學助理'}</button><div className="role-control" aria-label="身分切換">
            <button aria-pressed={role === 'student'} className={role === 'student' ? 'active' : ''}
              onClick={() => switchRole('student')}>學生端</button>
            <button aria-pressed={role === 'teacher'} className={role === 'teacher' ? 'active' : ''}
              onClick={() => switchRole('teacher')}>教師端</button>
          </div></div>
        </header>

        <div className="content">
          <section className="page-heading">
            <div>
              <p className="eyebrow">物件導向程式設計</p>
              <h1>{activeAdvanced ? (activeAdvanced.id==='recommendation'&&role==='teacher'?'題目教學建議':activeAdvanced.label) : activeBehavior ? activeBehavior.label : page === 'participation' ? (role === 'teacher' ? '課程參與與完成情況' : '個人學習進度') : page === 'difficulty' ? '題目與章節難度' : page === 'courses' ? (role==='teacher'?'課程資料':'我的課程') : role === 'teacher' ? '教師學習儀表板' : '個人學習儀表板'}</h1>
              <p className="subtitle">
                {activeAdvanced ? activeAdvanced.hint : activeBehavior ? activeBehavior.hint : page === 'participation' ? '檢視修課參與、題目完成及章節進度。' : page === 'difficulty' ? '比較首次通過率、期間通過率及平均提交次數。' : role === 'teacher' ? '掌握課程參與情況與整體學習活動。' : '查閱個人學習紀錄、完成進度與班級整體統計。'}
              </p>
            </div>
            <span className="scope-label">{role==='student'?'學生 '+studentId:courses.length>0?courses.length+' 門正式 OOP 課程':'課程資料'}</span>
          </section>

          {courseRequest.error && <div className="notice error">{courseRequest.error}</div>}

          {role==='teacher'?<section className="filters">
            <label><span>分析課程</span><select value={courseId} onChange={e=>changeCourse(e.target.value)}>
              <option value="">全部 OOP 課程</option>
              {courses.map(c=><option key={c.unit_id} value={c.unit_id}>{c.course_name??'未命名課程'}</option>)}
            </select></label>
            <label><span>設定個人檢視對象（教師端）</span><select disabled={!courseId||studentsRequest.loading} value={profile.courseId===courseId?profile.studentId:''} onChange={e=>{if(e.target.value)setProfile({courseId,studentId:e.target.value})}}>
              <option value="">{!courseId?'請先選擇課程':studentsRequest.loading?'載入中…':'選擇學生'}</option>
              {(studentsRequest.data??[]).map(s=><option key={s.student_id} value={s.student_id}>學生 {s.student_id}</option>)}
            </select></label>
            <div className="profile-handoff"><span>目前個人檢視：學生 {profile.studentId} · {profileCourse?.course_name??'課程 '+profile.courseId}</span><button className="outline-button" onClick={()=>switchRole('student')}>查看個人儀表板</button></div>
          </section>:<section className="filters personal-scope">
            <div><small>目前學習課程</small><strong>{selectedCourse?.course_name??'課程 '+courseId}</strong></div>
            <div><small>目前學生</small><strong>學生 {studentId}</strong></div>
          </section>}
          {studentsRequest.error && <div className="notice error">{studentsRequest.error}</div>}

          {activeAdvanced ? <AdvancedPage key={activeAdvanced.id} feature={activeAdvanced.id} role={role} courseId={courseId} studentId={studentId}/> : activeBehavior ? <BehaviorPage key={activeBehavior.id} feature={activeBehavior.id} role={role} courseId={courseId} studentId={studentId}/> : page === 'participation' ? <ParticipationPage role={role} courseId={courseId} studentId={studentId}/> : page === 'difficulty' ? <DifficultyPage role={role} courseId={courseId}/> : page === 'courses' ? (
            <section className="panel">
              <div className="panel-heading">
                <div><h2>{role==='teacher'?'課程清單':'我的修課資料'}</h2><p>{role==='teacher'?'依正式 OOP 課程篩選':'目前個人檢視所屬課程'}</p></div>
                <input type="search" aria-label="搜尋課程" placeholder="搜尋課程名稱"
                  value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <div className="table-scroll">
                <table>
                  <thead><tr><th>課程 ID</th><th>課程名稱</th><th>{role==='teacher'?'修課學生 ID 數':'學生 ID'}</th><th>操作</th></tr></thead>
                  <tbody>{filteredCourses.map(c => <tr key={c.unit_id}>
                    <td>{c.unit_id}</td><td>{c.course_name}</td><td>{role==='teacher'?fmt(c.student_count):studentId}</td>
                    <td><button className="text-button" onClick={() => {
                      changeCourse(String(c.unit_id)); selectPage('overview')
                    }}>查看</button></td>
                  </tr>)}</tbody>
                </table>
              </div>
              {!courseRequest.loading && !filteredCourses.length && <p className="empty">沒有符合的課程。</p>}
            </section>
          ) : (
            <>
              {(role==='teacher'?teacherRequest.error:studentRequest.error)&&<div className="notice error">{role==='teacher'?teacherRequest.error:studentRequest.error}</div>}
              <Dashboard role={role} courseId={courseId} studentId={studentId} overview={summary} personal={personal} courses={courses} onCourses={()=>selectPage('courses')}/>
            </>
          )}
        </div>
      </main>
      {assistantOpen && <button type="button" className="mobile-backdrop assistant-backdrop" aria-label="關閉 AI 助理" onClick={()=>setAssistantOpen(false)}/>}
      {assistantOpen&&<Assistant scope={{role,courseId,studentId}} page={page} title={activeAdvanced?.label||activeBehavior?.label||(page==='overview'?'學習總覽':page==='participation'?'課程參與與完成':page==='difficulty'?'題目與章節難度':'課程資料')} onClose={()=>setAssistantOpen(false)}/>}
    </div>
  )
}

export default App
