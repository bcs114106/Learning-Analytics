import { apiFetch } from "./api"
import { useEffect, useState } from 'react'

type Role = 'student' | 'teacher'
type ParticipationRow = {
  unit_id: number; course_name: string; student_id: number
  required: number; attempted: number; passed: number; uncompleted: number
  completion_rate: number | null
}
type ChapterParticipation = {
  unit_id: number; chapter_id: number; chapter_name: string
  required_problems: number; expected: number; attempted: number; passed: number
  completion_rate: number | null; attempt_rate: number | null
}
type ParticipationData = {
  summary: {
    enrollments: number; applicable_enrollments: number; participating: number
    not_submitted: number; complete: number; incomplete: number
    participation_rate: number | null; completion_rate: number | null
  }
  students: ParticipationRow[]
  chapters: ChapterParticipation[]
}
type DifficultyRow = {
  unit_id: number; course_name?: string; pid?: number; problem_name?: string
  chapter_id?: number; chapter_name?: string; problem_count?: number
  attempted_students: number; assessed: number; passed: number
  first_pass_rate: number | null; pass_rate: number | null; avg_submissions: number | null
}
type DifficultyData = {
  summary: {
    problem_count: number; assessed_pairs: number; pass_rate: number | null
    first_pass_rate: number | null; avg_submissions: number | null
  }
  problems: DifficultyRow[]
  chapters: DifficultyRow[]
}
type LoadState<T> = { url: string | null; data: T | null; loading: boolean; error: string }

function useAnalysis<T>(url: string | null) {
  const [state, setState] = useState<LoadState<T>>({url: null, data: null, loading: false, error: ''})
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    setState({url, data: null, loading: true, error: ''})
    const timeout = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        controller.abort()
        setState({url, data: null, loading: false, error: '分析請求超時。請確認已完成本機分析快取，並重新開啟此頁。'})
      }
    }, 25000)
    apiFetch(url, {signal: controller.signal})
      .then(async response => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(typeof payload?.detail === 'string' ? payload.detail : 'HTTP ' + response.status)
        }
        return response.json() as Promise<T>
      })
      .then(data => { if (!controller.signal.aborted) setState({url, data, loading: false, error: ''}) })
      .catch((error: Error) => { if (!controller.signal.aborted) setState({
        url, data: null, loading: false, error: '無法載入分析結果：' + error.message,
      }) })
      .finally(() => window.clearTimeout(timeout))
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [url])
  return state.url === url ? state : {url, data: null, loading: !!url, error: ''}
}
const n = (v: number | null | undefined) => v == null ? '—' : v.toLocaleString('zh-TW')
const rate = (v: number | null | undefined) => v == null ? '—' : v.toFixed(1) + '%'
const mean = (v: number | null | undefined) => v == null ? '—' : v.toFixed(2)

function KPI({ label, value, detail, tone }: {label: string; value: string; detail: string; tone: string}) {
  return <article className={'metric ' + tone}>
    <div className="metric-label">{label}<span className="metric-mark" /></div>
    <strong>{value}</strong><small>{detail}</small>
  </article>
}
function RateBar({value}: {value: number | null}) {
  return <div className="rate-cell">
    <div className="tiny-track"><div style={{width: Math.max(0, Math.min(100, value ?? 0)) + '%'}}/></div>
    <span>{rate(value)}</span>
  </div>
}

export function ParticipationPage({role, courseId, studentId}: {role: Role; courseId: string; studentId: string}) {
  const [filter, setFilter] = useState('incomplete')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(50)
  const permitted = role === 'teacher' || (!!courseId && !!studentId)
  const params = new URLSearchParams()
  if (courseId) params.set('unit_id', courseId)
  if (role === 'student' && studentId) params.set('student_id', studentId)
  const request = useAnalysis<ParticipationData>(permitted ? '/api/analytics/participation?' + params.toString() : null)
  const data = request.data
  const summary = data?.summary
  const individual = role === 'student' ? data?.students[0] : undefined
  const rows = (data?.students ?? []).filter(row => {
    if (filter === 'incomplete' && (!row.required || row.uncompleted === 0)) return false
    if (filter === 'not_submitted' && (!row.required || row.attempted > 0)) return false
    const needle = search.trim().toLowerCase()
    return !needle || String(row.student_id).includes(needle) || row.course_name.toLowerCase().includes(needle)
  })
  if (!permitted) return <section className="panel choose-panel"><div className="choose-icon">≡</div><h2>請選擇課程及學生 ID</h2><p>選擇後可查看個人完成進度。</p></section>
  if (request.error) return <div className="notice error">{request.error}</div>
  if (request.loading || !data) return <section className="panel choose-panel"><h2>正在載入課程參與結果</h2><p>讀取已計算的課程分析資料。</p></section>

  return <>
    <section className="metrics">
      {role === 'teacher' ? <>
        <KPI label="修課關聯數" value={n(summary?.enrollments)} tone="lavender" detail="每個課程與學生 ID 組合"/>
        <KPI label="有提交人次" value={n(summary?.participating)} tone="rose" detail="至少提交一題納入題目"/>
        <KPI label="未提交人次" value={n(summary?.not_submitted)} tone="sand" detail="未提交任何納入題目"/>
        <KPI label="參與率" value={rate(summary?.participation_rate)} tone="lavender" detail="有提交 ÷ 有納入題目的修課關聯"/>
        <KPI label="整體完成率" value={rate(summary?.completion_rate)} tone="rose" detail="通過的學生題目組合 ÷ 應作答組合"/>
        <KPI label="未完成人次" value={n(summary?.incomplete)} tone="sand" detail="仍有納入題目未通過"/>
      </> : <>
        <KPI label="納入題目" value={n(individual?.required)} tone="lavender" detail="有效、可提交、影響進度"/>
        <KPI label="已作答題目" value={n(individual?.attempted)} tone="rose" detail="至少有一筆提交"/>
        <KPI label="已通過題目" value={n(individual?.passed)} tone="sand" detail="曾出現明確全部通過"/>
        <KPI label="尚未作答" value={n(individual ? individual.required - individual.attempted : null)} tone="sand" detail="未曾提交的納入題目"/>
        <KPI label="尚未完成" value={n(individual?.uncompleted)} tone="rose" detail="仍未有明確全部通過"/>
        <KPI label="個人完成率" value={rate(individual?.completion_rate)} tone="lavender" detail="已通過 ÷ 納入題目數"/>
      </>}
    </section>
    <section className="panel analysis-panel">
      <div className="panel-heading"><div><h2>章節完成進度</h2><p>{role === 'teacher' ? '依每章應作答的學生題目組合計算' : '依每章納入題目計算個人進度'}</p></div></div>
      <div className="table-scroll bounded-table"><table>
        <thead><tr><th>章節</th>{!courseId && <th>課程 ID</th>}<th>{role === 'teacher' ? '應作答組合' : '題數'}</th><th>已作答</th><th>已通過</th><th>完成率</th></tr></thead>
        <tbody>{data.chapters.map(c => <tr key={c.unit_id + ':' + c.chapter_id}>
          <td>{c.chapter_name}</td>{!courseId && <td>{c.unit_id}</td>}<td>{n(c.expected)}</td><td>{n(c.attempted)}</td><td>{n(c.passed)}</td><td><RateBar value={c.completion_rate}/></td>
        </tr>)}</tbody>
      </table>{!data.chapters.length && <p className="empty">此範圍沒有可分析的章節。</p>}</div>
    </section>
    {role === 'teacher' && <section className="panel analysis-panel">
      <div className="panel-heading">
        <div><h2>修課與完成情況</h2><p>依完成率由低至高排列</p></div>
        <div className="tool-row">
          <select value={filter} onChange={e => {setFilter(e.target.value); setLimit(50)}}>
            <option value="incomplete">未完成</option><option value="not_submitted">未提交</option><option value="all">全部修課關聯</option>
          </select>
          <input aria-label="搜尋學生 ID 或課程" placeholder="搜尋學生 ID 或課程" value={search} onChange={e => {setSearch(e.target.value);setLimit(50)}}/>
        </div>
      </div>
      <div className="table-scroll"><table>
        <thead><tr><th>學生 ID</th><th>課程</th><th>納入題目</th><th>已作答</th><th>已通過</th><th>未完成</th><th>完成率</th></tr></thead>
        <tbody>{rows.slice(0,limit).map(r => <tr key={r.unit_id+':'+r.student_id}>
          <td>{r.student_id}</td><td>{r.course_name}</td><td>{r.required}</td><td>{r.attempted}</td><td>{r.passed}</td><td>{r.uncompleted}</td><td><RateBar value={r.completion_rate}/></td>
        </tr>)}</tbody>
      </table></div>
      {!rows.length && <p className="empty">沒有符合條件的修課紀錄。</p>}
      <div className="table-footer"><span>顯示 {Math.min(limit, rows.length)} / {rows.length} 筆</span>{limit < rows.length && <button className="outline-button" onClick={() => setLimit(v=>v+50)}>顯示更多</button>}</div>
    </section>}
    <div className="analysis-note">納入題目依有效章節、有效題目、可提交、未隱藏及影響進度的章節題目設定篩選。完成以明確全部通過紀錄判定；現有設定未必等同每學期當時的開放範圍。</div>
  </>
}

function median(values: number[]) {
  if (!values.length) return 0
  const s = [...values].sort((a,b)=>a-b)
  const middle = Math.floor(s.length/2)
  return s.length % 2 ? s[middle] : (s[middle-1]+s[middle])/2
}
function Quadrant({problems, minSample}: {problems: DifficultyRow[]; minSample: number}) {
  const rows = problems.filter(p=>p.assessed>=Math.max(1,minSample) && p.pass_rate!==null && p.avg_submissions!==null)
  const medX = median(rows.map(p=>p.pass_rate!))
  const medY = median(rows.map(p=>p.avg_submissions!))
  const maxY = Math.max(1, ...rows.map(p=>p.avg_submissions!))
  if (!rows.length) return <p className="empty">符合樣本門檻的題目不足。</p>
  return <div className="quadrant">
    <div className="quadrant-axis-y">平均提交次數</div>
    <div className="plot-area" role="img" aria-label="題目通過率與平均提交次數四象限散布圖">
      <span className="plot-vertical" style={{left:medX+'%'}}/>
      <span className="plot-horizontal" style={{bottom:(100*medY/maxY)+'%'}}/>
      {rows.map(p=><span key={p.unit_id+':'+p.pid} className={'plot-dot '+(p.pass_rate!<medX && p.avg_submissions!>=medY?'focus':'')}
        style={{left:(1+98*p.pass_rate!/100)+'%',bottom:(1+98*p.avg_submissions!/maxY)+'%'}}
        title={(p.problem_name??'未命名題目')+'｜通過率 '+rate(p.pass_rate)+'｜平均提交 '+mean(p.avg_submissions)}/>)}
    </div>
    <div className="plot-ticks"><span>0%</span><span>期間通過率</span><span>100%</span></div>
    <div className="quadrant-legend"><span><i className="legend-dot focus"/>低通過率、高提交次數</span><span>中位數分界：{rate(medX)}、{mean(medY)} 次</span><span>{rows.length} 題</span></div>
  </div>
}

export function DifficultyPage({role, courseId}: {role:Role;courseId:string}) {
  const [search,setSearch]=useState('')
  const [minSample,setMinSample]=useState(5)
  const [limit,setLimit]=useState(30)
  const request=useAnalysis<DifficultyData>(role==='teacher'||courseId ? '/api/analytics/difficulty'+(courseId?'?unit_id='+courseId:'') : null)
  const data=request.data
  if(role==='student'&&!courseId) return <section className="panel choose-panel"><div className="choose-icon">≡</div><h2>請選擇課程</h2><p>查看課程整體的題目及章節難度。</p></section>
  if(request.error) return <div className="notice error">{request.error}</div>
  if(request.loading||!data) return <section className="panel choose-panel"><h2>正在載入題目難度</h2><p>讀取已計算的題目難度資料。</p></section>
  const summary=data.summary
  const rows=data.problems.filter(p=>p.assessed>=minSample && (p.problem_name??'').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b)=>(a.pass_rate??101)-(b.pass_rate??101)||(b.avg_submissions??0)-(a.avg_submissions??0))
  return <>
    <div className="section-heading"><h2>難度統計</h2><span>課程整體表現</span></div>
    <section className="metrics student-metrics">
      <KPI label="分析題目數" value={n(summary.problem_count)} tone="lavender" detail="有效且影響進度的可提交題目"/>
      <KPI label="首次通過率" value={rate(summary.first_pass_rate)} tone="rose" detail="首筆有明確判定的學生題目組合"/>
      <KPI label="期間通過率" value={rate(summary.pass_rate)} tone="sand" detail="曾通過 ÷ 有明確判定的組合"/>
      <KPI label="平均提交次數" value={mean(summary.avg_submissions)} tone="lavender" detail="每個有提交紀錄的學生題目組合"/>
    </section>
    <section className="panel analysis-panel">
      <div className="panel-heading"><div><h2>難度四象限</h2><p>以觀察樣本中位數建立分界，突出低通過率且高提交次數的題目</p></div>
        <label className="inline-label">最低判定樣本 <select value={minSample} onChange={e=>{setMinSample(Number(e.target.value));setLimit(30)}}><option value={1}>1</option><option value={5}>5</option><option value={10}>10</option></select></label>
      </div>
      <Quadrant problems={data.problems} minSample={minSample}/>
    </section>
    <section className="panel analysis-panel">
      <div className="panel-heading"><div><h2>題目難度排行</h2><p>期間通過率由低至高排列，並列時平均提交次數由高至低</p></div><input aria-label="搜尋題目" placeholder="搜尋題目名稱" value={search} onChange={e=>{setSearch(e.target.value);setLimit(30)}}/></div>
      <div className="table-scroll"><table>
        <thead><tr><th>題目</th>{!courseId&&<th>課程</th>}<th>有效判定樣本</th><th>首次通過率</th><th>期間通過率</th><th>平均提交</th></tr></thead>
        <tbody>{rows.slice(0,limit).map(p=><tr key={p.unit_id+':'+p.pid}>
          <td>{p.problem_name??'未命名題目'}</td>{!courseId&&<td>{p.course_name}</td>}<td>{p.assessed}</td><td>{rate(p.first_pass_rate)}</td><td><RateBar value={p.pass_rate}/></td><td>{mean(p.avg_submissions)}</td>
        </tr>)}</tbody>
      </table></div>
      {!rows.length&&<p className="empty">沒有符合搜尋或樣本條件的題目。</p>}
      <div className="table-footer"><span>顯示 {Math.min(limit,rows.length)} / {rows.length} 題</span>{limit<rows.length&&<button className="outline-button" onClick={()=>setLimit(v=>v+30)}>顯示更多</button>}</div>
    </section>
    <section className="panel analysis-panel">
      <div className="panel-heading"><div><h2>章節難度比較</h2><p>以各章學生題目組合彙整，不直接平均題目通過率</p></div></div>
      <div className="table-scroll bounded-table"><table>
        <thead><tr><th>章節</th>{!courseId&&<th>課程 ID</th>}<th>題數</th><th>判定組合</th><th>首次通過率</th><th>期間通過率</th><th>平均提交</th></tr></thead>
        <tbody>{[...data.chapters].sort((a,b)=>(a.pass_rate??101)-(b.pass_rate??101)).map(c=><tr key={c.unit_id+':'+c.chapter_id}>
          <td>{c.chapter_name}</td>{!courseId&&<td>{c.unit_id}</td>}<td>{c.problem_count}</td><td>{c.assessed}</td><td>{rate(c.first_pass_rate)}</td><td><RateBar value={c.pass_rate}/></td><td>{mean(c.avg_submissions)}</td>
        </tr>)}</tbody>
      </table></div>
    </section>
    <div className="analysis-note">當首筆提交的狀態不明，該學生題目組合不納入首次通過率。期間通過率僅使用有明確成功或失敗判定的組合。平均提交次數使用實際提交資料列數；排名及四象限均遵循選定的樣本門檻。</div>
  </>
}
