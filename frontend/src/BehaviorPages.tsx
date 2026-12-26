import { apiFetch } from "./api"
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

export type BehaviorFeature = 'errors' | 'habits' | 'deadlines' | 'feedback' | 'progress'
type Row = Record<string, string | number | boolean | null | undefined>
type Data = {
  summary: Row; categories?: Row[]; transitions?: Row[]; timeline?: Row[];
  heatmap?: number[][]; daily?: Row[]; students?: Row[]; iqr?: Row;
  buckets?: Row[]; overdue_students?: Row[]; rows?: Row[]; cutoff_by_course?: Row[];
  groups?: Row[]; weeks?: Row[]
}
type Column = {key: string; title: string; format?: 'number'|'percent'|'date'|'status'|'boolean'|'group'}
const fmt = (v: Row[string]) => v == null ? '—' : typeof v === 'number' ? v.toLocaleString('zh-TW',{maximumFractionDigits:2}) : String(v)
const pct = (v: Row[string]) => v == null ? '—' : Number(v).toFixed(1)+'%'
const statuses: Record<string,string> = {on_time:'準時提交',late:'逾期提交',overdue:'觀察期已到期未提交',not_due_or_unknown:'未到期或觀察期不明',unknown_time:'提交時間缺失'}
function cell(v: Row[string], f?: Column['format']) {
  if(v==null)return '—'
  if(f==='percent')return pct(v)
  if(f==='date')return String(v).replace('T',' ').slice(0,16)
  if(f==='status')return statuses[String(v)]??String(v)
  if(f==='boolean')return v?'是':'否'
  if(f==='group')return v==='viewed'?'有查看評測紀錄':'未觀察到查看'
  return fmt(v)
}
function Metric({label,value,detail,tone='lavender'}:{label:string;value:string;detail:string;tone?:string}){
  return <article className={'metric '+tone}><div className="metric-label">{label}<span className="metric-mark"/></div><strong>{value}</strong><small>{detail}</small></article>
}
function Panel({title,detail,children}:{title:string;detail?:string;children:ReactNode}){
  return <section className="panel analysis-panel"><div className="panel-heading"><div><h2>{title}</h2>{detail&&<p>{detail}</p>}</div></div>{children}</section>
}
function Table({rows,columns}:{rows:Row[];columns:Column[]}){
  const [limit,setLimit]=useState(50)
  return <><div className="table-scroll bounded-table"><table><thead><tr>{columns.map(c=><th key={c.key}>{c.title}</th>)}</tr></thead><tbody>
    {rows.slice(0,limit).map((r,i)=><tr key={i}>{columns.map(c=><td key={c.key}>{cell(r[c.key],c.format)}</td>)}</tr>)}
  </tbody></table></div>{!rows.length&&<p className="empty">目前沒有符合分析條件的紀錄。</p>}
  <div className="table-footer"><span>顯示 {Math.min(limit,rows.length)} / {rows.length} 筆</span>{limit<rows.length&&<button className="outline-button" onClick={()=>setLimit(v=>v+50)}>顯示更多</button>}</div></>
}
function Bars({rows,labelKey='name',valueKey='count'}:{rows:Row[];labelKey?:string;valueKey?:string}){
  const max=Math.max(1,...rows.map(r=>Number(r[valueKey]??0)))
  return <div className="bars">{rows.map((r,i)=><div className="bar-row" key={i}><span title={fmt(r[labelKey])}>{fmt(r[labelKey])}</span><div className="bar-track"><div style={{width:(100*Number(r[valueKey]??0)/max)+'%'}}/></div><strong>{fmt(r[valueKey])}</strong></div>)}</div>
}
function Heatmap({matrix}:{matrix:number[][]}){
  const max=Math.max(1,...matrix.flat())
  return <div className="heat-scroll"><div className="heat-grid">
    <span/>{Array.from({length:24},(_,h)=><span key={h} className="heat-hour">{h%3===0?String(h).padStart(2,'0'):''}</span>)}
    {matrix.map((row,i)=><div className="heat-row" key={i}><span className="heat-day">{['週一','週二','週三','週四','週五','週六','週日'][i]}</span>
      {row.map((v,h)=><span key={h} className="heat-cell" style={{background:v?'rgba(var(--heat-ink, 121,98,167),'+(.18+.82*v/max)+')':'var(--heat-empty, #f1edf5)'}} title={'週'+['一','二','三','四','五','六','日'][i]+' '+h+':00：'+v+' 次提交'}/>)}
    </div>)}
  </div><p className="heat-legend">顏色越明顯表示該時段的提交紀錄越多。</p></div>
}
function Matrix({categories,rows}:{categories:Row[];rows:Row[]}){
  const names=categories.filter(r=>r.name!=='未判定').map(r=>String(r.name))
  const values=new Map(rows.map(r=>[String(r.from)+'|'+String(r.to),Number(r.count)]))
  const max=Math.max(1,...rows.map(r=>Number(r.count)))
  return <div className="table-scroll"><table className="transition-table"><thead><tr><th>前次 → 下次</th>{names.map(a=><th key={a}>{a}</th>)}</tr></thead><tbody>{names.map(a=><tr key={a}><th>{a}</th>{names.map(b=>{const v=values.get(a+'|'+b)??0;return <td key={b} style={{background:v?'rgba(var(--matrix-ink, 169,143,206),'+(.15+.6*v/max)+')':'var(--matrix-empty, #faf9fd)'}}>{v.toLocaleString()}</td>})}</tr>)}</tbody></table></div>
}
function Trend({rows,field,title,asPercent=false}:{rows:Row[];field:string;title:string;asPercent?:boolean}){
  const r=rows.slice(-16).filter(row=>row[field]!=null)
  const maximum=asPercent?100:Math.max(1,...r.map(row=>Number(row[field])))
  const coords=r.map((row,i)=>[42+(r.length<=1?270:i*534/(r.length-1)),130-108*Number(row[field])/maximum])
  return <div className="trend-chart"><h3>{title}</h3>{!r.length?<p className="empty">沒有可繪製的週資料。</p>:<svg viewBox="0 0 600 168" role="img" aria-label={title}>
    {[0,.5,1].map(v=><g key={v}><line x1="42" x2="576" y1={130-108*v} y2={130-108*v} stroke="#e7e1ef"/><text x="35" y={134-108*v} textAnchor="end" fontSize="11" fill="#81758e">{Math.round(maximum*v)}{asPercent?'%':''}</text></g>)}
    <polyline points={coords.map(p=>p.join(',')).join(' ')} fill="none" stroke="#9075bc" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
    {coords.map((p,i)=><circle key={i} cx={p[0]} cy={p[1]} r="4" fill="#9075bc"><title>{String(r[i].week)}：{asPercent?pct(r[i][field]):fmt(r[i][field])}</title></circle>)}
    <text x="42" y="153" fontSize="11" fill="#81758e">{String(r[0].week)}</text><text x="576" y="153" textAnchor="end" fontSize="11" fill="#81758e">{String(r[r.length-1].week)}</text>
  </svg>}</div>
}

export function BehaviorPage({feature,role,courseId,studentId}:{feature:BehaviorFeature;role:'student'|'teacher';courseId:string;studentId:string}){
  const [state,setState]=useState<{url:string;data:Data|null;error:string}>({url:'',data:null,error:''})
  const allowed=role==='teacher'||(!!courseId&&!!studentId)
  const query=new URLSearchParams()
  if(courseId)query.set('unit_id',courseId)
  if(role==='student'&&studentId)query.set('student_id',studentId)
  const url=allowed?'/api/behavior/'+feature+'?'+query.toString():''
  useEffect(()=>{
    if(!url)return
    const ctrl=new AbortController()
    const timer=window.setTimeout(()=>{ctrl.abort();setState({url,data:null,error:'分析請求超時，請確認行為分析快取已完成。'})},25000)
    apiFetch(url,{signal:ctrl.signal}).then(async res=>{
      if(!res.ok){const body=await res.json().catch(()=>null);throw new Error(typeof body?.detail==='string'?body.detail:'HTTP '+res.status)}
      return res.json() as Promise<Data>
    }).then(data=>{if(!ctrl.signal.aborted)setState({url,data,error:''})})
      .catch((error:Error)=>{if(!ctrl.signal.aborted)setState({url,data:null,error:error.message})})
      .finally(()=>window.clearTimeout(timer))
    return()=>{window.clearTimeout(timer);ctrl.abort()}
  },[url])
  if(!allowed)return <section className="panel choose-panel"><div className="choose-icon">≡</div><h2>請選擇課程及學生 ID</h2><p>選擇後即可查閱個人分析結果。</p></section>
  if(state.url===url&&state.error)return <div className="notice error">{state.error}</div>
  if(state.url!==url||!state.data)return <section className="panel choose-panel"><h2>正在載入分析資料</h2><p>讀取已計算的學習行為結果。</p></section>
  const d=state.data,s=d.summary,personal=role==='student'
  if(feature==='errors')return <>
    <section className="metrics">
      <Metric label="提交紀錄" value={fmt(s.submissions)} detail="納入題目的提交資料"/>
      <Metric label="明確失敗" value={fmt(s.failed)} detail="有明確錯誤或未通過狀態" tone="rose"/>
      <Metric label="錯誤率" value={pct(s.error_rate)} detail="失敗 ÷ 明確評測" tone="sand"/>
      <Metric label="錯誤修正成功" value={fmt(s.repair_pairs)} detail="相鄰失敗後下一筆通過"/>
      <Metric label="下一次修正率" value={pct(s.repair_rate)} detail="修正成功 ÷ 可判斷的失敗後重試" tone="rose"/>
      <Metric label="連續失敗組合" value={fmt(s.repeat_failure_pairs)} detail="曾有相鄰兩次失敗的學生題目組合" tone="sand"/>
    </section>
    <Panel title="評測狀態分布" detail="保留無法明確判定的狀態"><Bars rows={d.categories??[]}/></Panel>
    <Panel title="錯誤轉移矩陣" detail="同一學生、同一題目，相鄰兩筆明確判定的提交"><Matrix categories={d.categories??[]} rows={d.transitions??[]}/></Panel>
    {personal&&<Panel title="近期提交歷程"><Table rows={d.timeline??[]} columns={[{key:'time',title:'提交時間',format:'date'},{key:'problem',title:'題目'},{key:'attempt',title:'提交序號'},{key:'category',title:'評測狀態'}]}/></Panel>}
    <p className="analysis-note">錯誤分類採明確評測狀態；未判定記錄不進入錯誤率或相鄰修正率分母。</p>
  </>
  if(feature==='habits')return <>
    <section className="metrics">
      <Metric label={personal?'活躍天數':'平均活躍天數'} value={fmt(s.average_active_days)} detail="有提交或學習操作的一天"/>
      <Metric label="有效時間提交" value={fmt(s.dated_submissions)} detail="有有效提交時間的紀錄" tone="rose"/>
      <Metric label="操作紀錄" value={fmt(s.action_records)} detail="可對應課程及修課學生" tone="sand"/>
      <Metric label="單日提交集中率" value={pct(s.peak_day_share)} detail="最高提交日 ÷ 有時間提交數"/>
      <Metric label="記錄編輯分鐘" value={Number(s.editing_records)>0?fmt(s.editing_minutes):'—'} detail="有效 endCodeEditing 紀錄加總" tone="rose"/>
      <Metric label="編輯紀錄數" value={fmt(s.editing_records)} detail="0 至 24 小時內的有效時長" tone="sand"/>
    </section>
    <Panel title="學習時段熱力圖" detail="以臺灣時間統計每週各日、各小時的提交次數"><Heatmap matrix={d.heatmap??[]}/></Panel>
    <Panel title="近期提交頻率" detail="最近 14 個有提交紀錄的日期"><Bars rows={(d.daily??[]).slice(-14)} labelKey="date"/></Panel>
    {!personal&&<Panel title="學習活躍度比較（IQR）" detail={'活躍天數分布的 1.5 倍 IQR 界線：'+fmt(d.iqr?.lower)+' ～ '+fmt(d.iqr?.upper)}>
      <Table rows={d.students??[]} columns={[{key:'student_id',title:'學生 ID'},{key:'course_name',title:'課程'},{key:'active_days',title:'活躍天數'},{key:'submissions',title:'提交紀錄'},{key:'peak_day_share',title:'單日集中率',format:'percent'},{key:'iqr_flag',title:'活躍分布'}]}/>
    </Panel>}
    <p className="analysis-note">編輯時間是操作紀錄的觀察值，不能視為完整學習時間；IQR 僅表示與本分析範圍分布的差異。</p>
  </>
  if(feature==='deadlines')return <>
    <section className="metrics">
      <Metric label="有效期限組合" value={fmt(s.eligible)} detail="有明確期限的學生題目組合"/>
      <Metric label="準時首次提交" value={fmt(s.on_time)} detail="首次有效提交時間不晚於期限" tone="rose"/>
      <Metric label="逾期首次提交" value={fmt(s.late)} detail="首次有效提交晚於期限" tone="sand"/>
      <Metric label="準時提交率" value={pct(s.on_time_rate)} detail="準時 ÷ 有有效首次提交時間"/>
      <Metric label="到期未提交" value={fmt(s.overdue)} detail="期限前後均未觀察到提交" tone="rose"/>
      <Metric label="期限內通過" value={fmt(s.timely_pass)} detail="期限內有明確全部通過紀錄" tone="sand"/>
    </section>
    <Panel title="首次提交時間與截止日差距" detail="排除時間缺失及不明期限"><Bars rows={d.buckets??[]}/></Panel>
    {personal?<Panel title="題目期限與提交狀態"><Table rows={d.rows??[]} columns={[{key:'problem',title:'題目'},{key:'deadline',title:'期限',format:'date'},{key:'first_submission',title:'首次提交',format:'date'},{key:'status',title:'狀態',format:'status'},{key:'timely_pass',title:'期限內通過',format:'boolean'}]}/></Panel>:
    <Panel title="到期未提交關注名單" detail="依逾期未提交題目數排序"><Table rows={d.overdue_students??[]} columns={[{key:'student_id',title:'學生 ID'},{key:'course_name',title:'課程'},{key:'overdue',title:'到期未提交題數'}]}/></Panel>}
    <Panel title="觀察期間截止日" detail="依各課程最後有效活動時間判斷是否已到期"><Table rows={d.cutoff_by_course??[]} columns={[{key:'unit_id',title:'課程 ID'},{key:'cutoff',title:'最後觀察時間',format:'date'}]}/></Panel>
    <p className="analysis-note">0、2147483647、無效時間及同一題目相衝突的期限不納入。尚未到期或觀察期間不足的組合共 {fmt(s.not_due_or_unknown)} 筆；有提交但時間缺失 {fmt(s.unknown_time)} 筆。</p>
  </>
  if(feature==='feedback')return <>
    <section className="metrics student-metrics">
      <Metric label="評測紀錄查看次數" value={fmt(s.view_events)} detail="viewGradingLog 操作"/>
      <Metric label="可連結查看紀錄" value={fmt(s.linked_events)} detail="包含 result_id 的紀錄" tone="rose"/>
      <Metric label="可比較重試組合" value={fmt(s.eligible_pairs)} detail="前次失敗、有效時間、下次有明確評測" tone="sand"/>
      <Metric label="有操作紀錄修課關聯" value={fmt(s.covered_enrollments)} detail="具觀察到的操作紀錄"/>
    </section>
    <Panel title="查看評測回饋與下次通過率" detail="僅比較有操作紀錄且可依時間與 result_id 配對的相鄰提交">
      <div className="feedback-compare">{(d.groups??[]).map(r=><div className="feedback-card" key={String(r.group)}><h3>{cell(r.group,'group')}</h3><strong>{pct(r.next_pass_rate)}</strong><div className="tiny-track feedback-track"><div style={{width:(Number(r.next_pass_rate??0))+'%'}}/></div><p>下次通過 {fmt(r.next_passed)} / {fmt(r.pairs)} 組</p><p>重試間隔中位數：{fmt(r.median_minutes)} 分鐘</p></div>)}</div>
    </Panel>
    <Panel title="評測回饋比較明細"><Table rows={d.groups??[]} columns={[{key:'group',title:'查看紀錄',format:'group'},{key:'pairs',title:'可比較組數'},{key:'next_passed',title:'下次通過'},{key:'next_pass_rate',title:'下次通過率',format:'percent'},{key:'median_minutes',title:'重試間隔中位數（分鐘）'}]}/></Panel>
    {personal&&<Panel title="評測回饋與重試歷程"><Table rows={d.timeline??[]} columns={[{key:'problem',title:'題目'},{key:'previous',title:'前次提交',format:'date'},{key:'viewed',title:'觀察到查看',format:'boolean'},{key:'next',title:'下次提交',format:'date'},{key:'next_category',title:'下次評測'},{key:'minutes',title:'間隔（分鐘）'}]}/></Panel>}
    <p className="analysis-note">未觀察到查看不代表學生一定沒有查看；兩組結果是觀察性比較，不能直接推論查看回饋造成通過率提升。</p>
  </>
  return <>
    <section className="metrics student-metrics">
      <Metric label="有提交週數" value={fmt(s.weeks)} detail="有有效提交時間的週"/>
      <Metric label="累計通過組合" value={fmt(s.dated_passed_pairs)} detail={personal?'首次具時間的通過題目':'首次具時間的通過學生題目組合'} tone="rose"/>
      <Metric label="最近活動週新增通過" value={fmt(s.latest_new_passed)} detail={fmt(s.latest_week)} tone="sand"/>
      <Metric label="前一活動週新增通過" value={fmt(s.previous_new_passed)} detail="前一個有提交紀錄的週"/>
    </section>
    <Panel title="每週學習表現" detail="最近 16 個有提交紀錄的週，以週一為起始"><div className="trend-grid"><Trend rows={d.weeks??[]} field="new_passed" title="每週新增通過"/><Trend rows={d.weeks??[]} field="cumulative_passed" title="累計通過"/><Trend rows={d.weeks??[]} field="error_rate" title="每週錯誤率" asPercent/></div></Panel>
    <Panel title="完整週次統計"><Table rows={[...(d.weeks??[])].reverse()} columns={[{key:'week',title:'週起始日'},{key:'submissions',title:'提交紀錄'},{key:'new_passed',title:'新增通過'},{key:'cumulative_passed',title:'累計通過'},{key:'failed',title:'失敗紀錄'},{key:'error_rate',title:'錯誤率',format:'percent'}]}/></Panel>
    <p className="analysis-note">每個學生題目組合首次具有效時間的全部通過計為一次新增；時間缺失紀錄不納入時序分析。跨週間隔可能不連續。</p>
  </>
}
