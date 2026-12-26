import {useEffect,useRef,useState,type ReactNode} from 'react'
import {getData,type Scope} from './api'
type Course={unit_id:number;course_name:string|null;student_count:number}
type Overview={total_courses:number;total_students:number;total_enrollments:number;total_problems:number;total_submissions:number;total_actions:number}
type Personal={submissions:number;attempted_problems:number;total_problems:number;actions:number}
type Section={name:string;path:string;cohort?:boolean}
const sections:Section[]=[
 {name:'participation',path:'analytics/participation'},
 {name:'difficulty',path:'analytics/difficulty'},
 {name:'errors',path:'behavior/errors'},
 {name:'habits',path:'behavior/habits'},
 {name:'deadlines',path:'behavior/deadlines'},
 {name:'progress',path:'behavior/progress'},
]
const fmt=(v:number|null|undefined)=>v==null?'—':v.toLocaleString('zh-TW',{maximumFractionDigits:1})
const pct=(v:number|null|undefined)=>v==null?'—':fmt(v)+'%'
const ratio=(n:number|undefined,d:number|undefined)=>n!=null&&d!=null&&d>0?100*n/d:null
const bounds=(v:number|null|undefined)=>v==null?0:Math.min(100,Math.max(0,v))
const palette=['#9875c5','#d595b1','#d1ac6f','#82ae9c','#a699d8','#c5a28d']
type State={key:string;data:Record<string,any>;errors:string[];loading:boolean}
function Panel({title,desc,children,extra='',action}:{title:string;desc?:string;children:ReactNode;extra?:string;action?:()=>void}){
 return <section className={'panel dashboard-panel '+extra}><div className="panel-heading"><div><h2>{title}</h2>{desc&&<p>{desc}</p>}</div>{action&&<button className="dash-link" onClick={action}>查看明細 →</button>}</div>{children}</section>
}
function Empty({text='目前沒有足夠資料'}:{text?:string}){return <div className="dashboard-empty"><p>{text}</p></div>}
function Ring({label,value,detail,tone,primary,primaryLabel}:{label:string;value:number|null|undefined;detail:string;tone:string;primary:string;primaryLabel:string}){
 const amount=bounds(value)
 return <article className={'metric dashboard-ring-card '+tone}><div className="ring-copy"><h3>{primaryLabel}</h3><strong className="dashboard-main-number">{primary}</strong><p>{detail}</p></div><div className="dashboard-ring-group"><div className="dashboard-ring" style={{background:value==null?'var(--dash-track)':'conic-gradient(var(--ring-color) '+amount+'%,var(--dash-track) '+amount+'% 100%)'}} role="img" aria-label={label+' '+pct(value)}><div><strong>{pct(value)}</strong></div></div><span>{label}</span></div></article>
}
function WeekChart({weeks}:{weeks:any[]}){
 const container=useRef<HTMLDivElement>(null)
 const [width,setWidth]=useState(570)
 useEffect(()=>{
   const element=container.current
   if(!element)return
   const sync=()=>setWidth(Math.max(250,Math.round(element.getBoundingClientRect().width)))
   sync()
   if(typeof ResizeObserver==='undefined')return
   const observer=new ResizeObserver(sync);observer.observe(element)
   return()=>observer.disconnect()
 },[])
 const shown=weeks.slice(-10),n=shown.length
 const max=Math.max(4,Math.ceil(Math.max(0,...shown.flatMap(r=>[r.submissions||0,r.new_passed||0]))/4)*4)
 const left=42,right=width-17,x=(i:number)=>left+(n===1?(right-left)/2:i*(right-left)/Math.max(1,n-1)),y=(v:number)=>142-111*v/max
 const series=(key:string)=>shown.map((r,i)=>x(i)+','+y(Number(r[key]||0))).join(' ')
 return <div ref={container} className="dash-week">{!shown.length?<Empty text="尚無具有效日期的提交紀錄"/>:<><div className="dash-chart-legend"><span><i className="swatch purple"/>提交次數</span><span><i className="swatch pink"/>新增通過題目組合</span></div><svg className="dashboard-line" viewBox={'0 0 '+width+' 168'} role="img" aria-label="最近十個有提交紀錄的週之提交及新增通過趨勢">
 {Array.from({length:5},(_,i)=>i/4).map(v=><g key={v}><line x1={left} x2={right} y1={y(max*v)} y2={y(max*v)} className="dash-gridline"/><text x={left-6} y={y(max*v)+4} textAnchor="end" className="dash-axis">{fmt(Math.round(max*v))}</text></g>)}
 <polygon points={x(0)+',142 '+series('submissions')+' '+x(n-1)+',142'} fill="#9875c5" opacity=".10"/>
 <polyline points={series('submissions')} fill="none" stroke="#9875c5" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/>
 <polyline points={series('new_passed')} fill="none" stroke="#d595b1" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/>
 {shown.map((r,i)=><g key={String(r.week)+i}><circle cx={x(i)} cy={y(r.submissions||0)} r="3.5" fill="#9875c5"><title>{r.week} · 提交 {r.submissions} 次</title></circle><circle cx={x(i)} cy={y(r.new_passed||0)} r="3.5" fill="#d595b1"><title>{r.week} · 新增通過 {r.new_passed}</title></circle>{(i===0||i===n-1||i%Math.max(1,Math.ceil(n/(width<430?4:8)))===0)&&<text x={x(i)} y="160" textAnchor="middle" className="dash-axis">{String(r.week).slice(5)}</text>}</g>)}
 </svg></>}</div>
}
function ChapterChart({rows,cohort,student}:{rows:any[];cohort:any[];student:boolean}){
 const ordered=rows.filter(r=>r.completion_rate!=null).slice(0,6)
 const averages=new Map(cohort.map(r=>[String(r.chapter_id)+':'+String(r.unit_id),r.completion_rate]))
 if(!ordered.length)return <Empty text="沒有可比較的章節完成紀錄"/>
 return <><div className="dash-chart-legend"><span><i className="swatch purple"/>{student?'個人完成率':'章節完成率'}</span>{student&&cohort.length>0&&<span><i className="swatch pink"/>班級整體</span>}</div><div className="dash-chapters">{ordered.map((r,i)=>{
  const avg=averages.get(String(r.chapter_id)+':'+String(r.unit_id))
  return <div className="dash-chapter" key={String(r.unit_id)+':'+String(r.chapter_id)+':'+i}><div className="dash-chapter-label"><span title={r.chapter_name}>{r.chapter_name||'章節 '+r.chapter_id}</span><strong>{pct(r.completion_rate)}</strong></div><div className="bar-track"><div style={{width:bounds(r.completion_rate)+'%'}}/></div>{student&&avg!=null&&<div className="dash-compare-row"><div className="bar-track"><div style={{width:bounds(avg)+'%',background:'#d595b1'}}/></div><span>{pct(avg)}</span></div>}</div>
 })}</div></>
}
function ErrorChart({categories}:{categories:any[]}){
 const rows=categories.filter(r=>!['全部通過','未判定'].includes(r.name)&&Number(r.count)>0)
 const total=rows.reduce((sum,r)=>sum+Number(r.count),0)
 if(!total)return <Empty text="目前沒有明確失敗紀錄"/>
 let from=0
 const segments=rows.map((r,i)=>{const to=from+100*Number(r.count)/total;const part=palette[i%palette.length]+' '+from+'% '+to+'%';from=to;return part})
 return <div className="dash-error-layout"><div className="dash-error-donut" role="img" aria-label={'明確失敗紀錄 '+total+' 筆'} style={{background:'conic-gradient('+segments.join(',')+')'}}><div><strong>{fmt(total)}</strong><span>明確失敗</span></div></div><div className="dash-error-legend">{rows.map((r,i)=><div key={r.name}><span><i style={{background:palette[i%palette.length]}}/>{r.name}</span><b>{fmt(r.count)}</b></div>)}</div></div>
}
type DashboardPage='courses'|'progress'|'participation'|'errors'|'habits'|'replay'|'recommendation'|'diagnosis'
export function Dashboard({role,courseId,studentId,overview,personal,courses,onNavigate}:{role:Scope['role'];courseId:string;studentId:string;overview:Overview|null;personal:Personal|null;courses:Course[];onNavigate:(page:DashboardPage)=>void}){
 const student=role==='student',ready=!student||!!(courseId&&studentId)
 const key=role+':'+courseId+':'+studentId
 const [state,setState]=useState<State>({key:'',data:{},errors:[],loading:true})
 useEffect(()=>{
  if(!ready)return
  const ctrl=new AbortController()
  setState({key,data:{},errors:[],loading:true})
  const requests:Section[]=student?[...sections.filter(x=>x.name!=='difficulty'),{name:'cohort',path:'analytics/participation',cohort:true}]:sections
  Promise.allSettled(requests.map(async spec=>{
    const scope:Scope={role:spec.cohort?'teacher':role,courseId,studentId:spec.cohort?'':studentId}
    const raw=await getData(spec.path,scope,ctrl.signal)
    // Keep only aggregate course data for comparison; never render another student's records.
    return [spec.name,spec.cohort?{summary:raw.summary,chapters:raw.chapters}:raw] as const
  })).then(results=>{
    if(ctrl.signal.aborted)return
    const data:Record<string,any>={},errors:string[]=[]
    results.forEach((r,i)=>{if(r.status==='fulfilled')data[r.value[0]]=r.value[1];else errors.push(requests[i].name)})
    setState({key,data,errors,loading:false})
  })
  return()=>ctrl.abort()
 },[key,ready,student,role,courseId,studentId])
 if(!ready)return <Panel title="請先設定個人檢視"><Empty text="由教師端選擇課程及學生後，即可查看個人學習儀表板。"/></Panel>
 const active:State=state.key===key?state:{key,data:{},errors:[],loading:true}
 const d=active.data,p=d.participation?.summary,person=d.participation?.students?.[0],e=d.errors?.summary,dl=d.deadlines?.summary
 const classSummary=d.cohort?.summary
 const cohortAllowed=student&&Number(classSummary?.applicable_enrollments||0)>=5
 const personalAttempt=ratio(person?.attempted,person?.required)
 const judgedPass=e?.judged>0?100-e.error_rate:null
 const classRate=cohortAllowed?classSummary.completion_rate:null
 const cards=student?[
  {primaryLabel:'提交紀錄',primary:fmt(personal?.submissions),label:'明確評測通過率',value:judgedPass,detail:'明確評測 '+fmt(e?.judged)+' 次',tone:'lavender'},
  {primaryLabel:'已通過題目',primary:fmt(person?.passed),label:'題目完成率',value:p?.completion_rate,detail:'納入 '+fmt(person?.required)+' 題'+(cohortAllowed?' · 班級 '+pct(classRate):''),tone:'rose'},
  {primaryLabel:'曾作答題目',primary:fmt(person?.attempted),label:'作答覆蓋率',value:personalAttempt,detail:'課程題目 '+fmt(personal?.total_problems),tone:'sand'},
  {primaryLabel:'活躍天數',primary:fmt(d.habits?.summary?.average_active_days),label:'準時提交率',value:dl?.on_time_rate,detail:'操作紀錄 '+fmt(personal?.actions)+' 筆',tone:'lavender'}
 ]:[
  {primaryLabel:'學生 ID 數',primary:fmt(overview?.total_students),label:'課程參與率',value:p?.participation_rate,detail:'修課紀錄 '+fmt(overview?.total_enrollments),tone:'lavender'},
  {primaryLabel:'課程題目數',primary:fmt(overview?.total_problems),label:'題目完成率',value:p?.completion_rate,detail:'正式 OOP 課程 '+fmt(overview?.total_courses)+' 門',tone:'rose'},
  {primaryLabel:'提交紀錄',primary:fmt(overview?.total_submissions),label:'首次通過率',value:d.difficulty?.summary?.first_pass_rate,detail:'以首筆明確評測組合計算',tone:'sand'},
  {primaryLabel:'操作紀錄',primary:fmt(overview?.total_actions),label:'準時提交率',value:dl?.on_time_rate,detail:'準時首次提交 ÷ 有效首次提交',tone:'lavender'}
 ]
 const ranked=[...courses].sort((a,b)=>b.student_count-a.student_count).filter(c=>!courseId||String(c.unit_id)===courseId).slice(0,6)
 const recent=(d.errors?.timeline??[]).slice(0,4)
 return <div className="dashboard">
  {active.loading?<p className="dashboard-status" role="status">正在讀取分析結果…</p>:active.errors.length>0?<p className="notice error">部分分析結果尚未載入，已保留可取得的指標。</p>:null}
  <div className="dashboard-rings">{cards.map(card=><Ring key={card.primaryLabel} {...card}/>)}</div>
  <div className="dashboard-primary">
   <Panel title="學習活動趨勢" desc="最近 10 個有提交紀錄的週" action={()=>onNavigate('progress')}><WeekChart weeks={d.progress?.weeks??[]}/></Panel>
   <Panel title={student?'章節練習進度':'各章節完成情況'} desc={student?(cohortAllowed?'個人與含本人之班級整體統計':'班級有效樣本不足 5 人次時不顯示比較'):'依章節學生與題目組合計算'} action={()=>onNavigate('participation')}><ChapterChart rows={d.participation?.chapters??[]} cohort={cohortAllowed?d.cohort?.chapters??[]:[]} student={student}/></Panel>
  </div>
  <div className={'dashboard-secondary '+(student?'dashboard-personal-bottom':'')}>
   {student?<Panel title="最近提交紀錄" action={()=>onNavigate('replay')}><div className="table-scroll dash-recent"><table><thead><tr><th>提交時間</th><th>題目</th><th>評測狀態</th></tr></thead><tbody>{recent.map((r:any,i:number)=><tr key={i}><td>{String(r.time).replace('T',' ').slice(0,16)}</td><td title={r.problem}>{r.problem}</td><td><span className={'dash-status-tag '+(r.category==='全部通過'?'passed':'')}>{r.category}</span></td></tr>)}</tbody></table>{!recent.length&&<p className="empty">尚無具有效時間的提交紀錄。</p>}</div></Panel>:<Panel title="課程參與概況" desc="各課程不重複修課學生 ID 數" action={()=>onNavigate('courses')}><div className="bars">{ranked.map(c=><div className="bar-row" key={c.unit_id}><span title={c.course_name??''}>{c.course_name}</span><div className="bar-track"><div style={{width:100*c.student_count/Math.max(1,...ranked.map(x=>x.student_count))+'%'}}/></div><strong>{fmt(c.student_count)}</strong></div>)}</div></Panel>}
   <Panel title="錯誤類型分布" desc="明確失敗評測" action={()=>onNavigate('errors')}><ErrorChart categories={d.errors?.categories??[]}/></Panel>
   <Panel title={student?'下一步練習':'教學關注重點'} action={()=>onNavigate(student?'recommendation':'diagnosis')}><div className="dashboard-habit-stats">{[['反覆失敗組合',e?.repeat_failure_pairs],['逾期未提交',dl?.overdue],['錯誤修正率',pct(e?.repair_rate)],['平均活躍天數',d.habits?.summary?.average_active_days]].map(([label,v])=><div key={String(label)}><span>{label}</span><strong>{typeof v==='string'?v:fmt(v as number|null|undefined)}</strong></div>)}</div></Panel>
  </div>
  <p className="dashboard-footnote">「—」代表尚無足夠資料；百分比依各指標的有效分母計算。首頁顯示前 6 個有效章節，完整結果請查看明細。</p>
 </div>
}
