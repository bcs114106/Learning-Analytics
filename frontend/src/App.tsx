import { apiFetch, type Scope } from "./api"
import { useEffect, useRef, useState } from 'react'
import { ParticipationPage, DifficultyPage } from './AnalysisPages'
import { BehaviorPage, type BehaviorFeature } from './BehaviorPages'

import { AdvancedPage, type AdvancedFeature } from './AdvancedPages'
import { Assistant } from './Assistant'
import { Dashboard } from './Dashboard'
import { LearningDetail, type DetailFeature } from './LearningDetail'
import { Gradebook } from './Gradebook'

type Role = 'student' | 'teacher'
type Page = 'overview' | 'courses' | 'grades' | 'participation' | 'difficulty' | BehaviorFeature | AdvancedFeature | DetailFeature
type Item={id:Page;label:string}
type Group={id:string;label:string;symbol:string;items:Item[]}
const behaviorIds:BehaviorFeature[]=['errors','habits','deadlines','feedback','progress']
const advancedIds:AdvancedFeature[]=['clustering','diagnosis','recommendation','report']
const detailIds:DetailFeature[]=['solve','replay','weakchapters','stuck']
function getMenus(role:Role):Group[]{
 const student=role==='student'
 return [
  {id:'overview',label:student?'個人學習儀表板':'教師學習儀表板',symbol:'▦',items:[{id:'overview',label:student?'個人儀表板':'學習儀表板'},{id:'courses',label:student?'我的課程':'課程資料'}]},
  {id:'learning',label:'學習習慣與表現',symbol:'↗',items:[{id:'habits',label:'練習習慣'},{id:'participation',label:'章節表現'},{id:'progress',label:'進步趨勢'},{id:'deadlines',label:'期限觀察'},...(student?[{id:'clustering' as const,label:'學習行為分群'}]:[{id:'grades' as const,label:'學生成績與表現'}])]},
  {id:'solving',label:'解題與錯誤歷程',symbol:'⌘',items:[{id:'solve',label:'解題概況'},{id:'errors',label:'錯誤類型'},{id:'replay',label:'提交回放'},{id:'feedback',label:'回饋分析'},{id:'difficulty',label:'題目與章節難度'}]},
  {id:'diagnosis',label:'學習弱點診斷',symbol:'◎',items:student?[{id:'weakchapters',label:'待加強章節'},{id:'stuck',label:'卡關題目'},{id:'diagnosis',label:'關注提醒'}]:[{id:'weakchapters',label:'待加強章節'},{id:'diagnosis',label:'關注名單'},{id:'clustering',label:'學習行為分群'}]},
  {id:'recommend',label:student?'學習推薦與報告':'教學建議與報告',symbol:'▤',items:[{id:'recommendation',label:student?'練習清單':'題目教學建議'},{id:'report',label:student?'學習報告':'班級分析報告'}]},
 ]
}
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
  const [teacherStudentId, setTeacherStudentId] = useState('')
  // Verified in the supplied dataset: student 2090 has a course 64 enrollment.
  // Teacher selects the profile; student mode only shows that profile.
  const [profile, setProfile] = useState({courseId:'64',studentId:'2090'})
  const courseId = role==='teacher'?teacherCourseId:profile.courseId
  const studentId = role==='student'?profile.studentId:(teacherCourseId?teacherStudentId:'')
  // The navigation role controls appearance; the data scope controls API filters.
  const classOnlyPage = role==='teacher' && (page==='grades'||page==='courses'||page==='difficulty')
  const scoped:Scope={role:role==='student'||(!classOnlyPage&&!!studentId)?'student':'teacher',courseId,studentId:classOnlyPage?'':studentId}
  const scopeKey=scoped.role+':'+scoped.courseId+':'+scoped.studentId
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

  const courseRequest = useRemote<Course[]>('/api/courses?oop_only=true')
  const courses = courseRequest.data ?? []
  const selectedCourse = courses.find(c => String(c.unit_id) === courseId)
  const teacherRequest = useRemote<Overview>(
    scoped.role === 'teacher' && page === 'overview' ? '/api/dashboard' + (courseId ? '?unit_id=' + courseId : '') : null
  )
  const studentsRequest = useRemote<Student[]>(
    role === 'teacher' && courseId ? '/api/courses/' + courseId + '/students' : null
  )
  const studentRequest = useRemote<StudentOverview>(
    scoped.role === 'student' && page === 'overview' && courseId && studentId
      ? '/api/courses/' + courseId + '/students/' + studentId + '/overview' : null
  )
  const menus=getMenus(role)
  const activeGroup=menus.find(g=>g.items.some(item=>item.id===page))??menus[0]
  const activeItem=activeGroup.items.find(item=>item.id===page)??activeGroup.items[0]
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
    if(role==='teacher'){
      if(id!==teacherCourseId)setTeacherStudentId('')
      setTeacherCourseId(id)
    }
  }

  function chooseTeacherStudent(id:string){
    setTeacherStudentId(id)
    if(id&&teacherCourseId)setProfile({courseId:teacherCourseId,studentId:id})
  }
  function inspectStudent(id:string){
    chooseTeacherStudent(id)
    selectPage('overview')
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
        <div className="nav-section">{role==='student'?'學生學習分析':'教師教學分析'}</div>
        <nav aria-label="主要選單">
          {menus.map(group=><button key={group.id} type="button" className={'nav-item '+(activeGroup.id===group.id?'selected':'')} aria-current={activeGroup.id===group.id?'page':undefined} onClick={()=>selectPage(group.items[0].id)}><span className="nav-symbol" aria-hidden="true">{group.symbol}</span><span>{group.label}</span></button>)}
          <button className="nav-item assistant-nav" onClick={openAssistant}><span className="nav-symbol" aria-hidden="true">✦</span>{role==='student'?'AI 學習助理':'AI 教學助理'}</button>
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
              <h1>{activeGroup.label}</h1>
            </div>
            <span className="scope-label">{scoped.role==='student'?'學生 '+scoped.studentId:courseId?'班級分析':courses.length>0?courses.length+' 門正式 OOP 課程':'課程資料'}</span>
          </section>

          {courseRequest.error && <div className="notice error">{courseRequest.error}</div>}

          {role==='teacher'?<section className="filters">
            <label><span>分析課程</span><select value={courseId} onChange={e=>changeCourse(e.target.value)}>
              <option value="">全部 OOP 課程</option>
              {courses.map(c=><option key={c.unit_id} value={c.unit_id}>{c.course_name??'未命名課程'}</option>)}
            </select></label>
            <label><span>分析對象</span><select aria-label="分析對象" disabled={!courseId||studentsRequest.loading||!!studentsRequest.error} value={teacherStudentId} onChange={e=>chooseTeacherStudent(e.target.value)}>
              <option value="">{!courseId?'全部課程（請先選課程以篩選學生）':studentsRequest.loading?'載入中…':'全班學生'}</option>
              {(studentsRequest.data??[]).map(s=><option key={s.student_id} value={s.student_id}>學生 {s.student_id}</option>)}
            </select></label>
            <div className="profile-handoff teacher-scope-handoff"><span>{classOnlyPage?(page==='grades'?'全班成績清單 · 可點選學生檢視個人':'本分頁呈現班級統計'):studentId?'正在分析：學生 '+studentId+'（教師端）':courseId?'正在分析：全班學生':'正在分析：全部 OOP 課程'}</span>{studentId&&<button className="outline-button" onClick={()=>chooseTeacherStudent('')}>返回全班</button>}{page!=='grades'&&<button className="outline-button" onClick={()=>selectPage('grades')}>查看學生成績</button>}{classOnlyPage&&studentId&&<button className="outline-button" onClick={()=>selectPage('overview')}>個人分析</button>}</div>
          </section>:<section className="filters personal-scope">
            <div><small>目前學習課程</small><strong>{selectedCourse?.course_name??'課程 '+courseId}</strong></div>
            <div><small>目前學生</small><strong>學生 {studentId}</strong></div>
          </section>}
          {activeGroup.items.length>1&&<nav className="page-tabs" aria-label={activeGroup.label+'分頁'}>{activeGroup.items.map(item=><button key={item.id} type="button" aria-current={page===item.id?'page':undefined} className={page===item.id?'active':''} onClick={()=>selectPage(item.id)}>{item.label}</button>)}</nav>}
          {studentsRequest.error && <div className="notice error">{studentsRequest.error}</div>}

          {role==='teacher'&&page==='grades'?<Gradebook key={courseId} courseId={courseId} selectedStudent={teacherStudentId} onInspect={inspectStudent}/>:page==='participation'?<ParticipationPage key={scopeKey} {...scoped}/>:detailIds.includes(page as DetailFeature)?<LearningDetail key={page+':'+scopeKey} feature={page as DetailFeature} scope={scoped}/>:advancedIds.includes(page as AdvancedFeature)?<AdvancedPage key={page+':'+scopeKey} feature={page as AdvancedFeature} {...scoped}/>:behaviorIds.includes(page as BehaviorFeature)?<BehaviorPage key={page+':'+scopeKey} feature={page as BehaviorFeature} {...scoped}/>:page==='difficulty'?<DifficultyPage key={courseId} role={role} courseId={courseId}/>:page === 'courses' ? (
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
              {(scoped.role==='teacher'?teacherRequest.error:studentRequest.error)&&<div className="notice error">{scoped.role==='teacher'?teacherRequest.error:studentRequest.error}</div>}
              <Dashboard key={scopeKey} {...scoped} overview={summary} personal={personal} courses={courses} onNavigate={selectPage}/>
            </>
          )}
        </div>
      </main>
      {assistantOpen && <button type="button" className="mobile-backdrop assistant-backdrop" aria-label="關閉 AI 助理" onClick={()=>setAssistantOpen(false)}/>}
      {assistantOpen&&<Assistant scope={scoped} viewerRole={role} page={page} title={activeGroup.label+' · '+activeItem.label} onClose={()=>setAssistantOpen(false)}/>}
    </div>
  )
}

export default App
