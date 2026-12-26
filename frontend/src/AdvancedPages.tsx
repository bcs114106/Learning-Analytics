import {useEffect,useState,type ReactNode} from 'react'
import {getData,getContext,type Scope} from './api'
import {askAssistant,localAnswer} from './assistantService'
import {ProblemReader,type RecommendedProblem} from './ProblemReader'
export type AdvancedFeature='clustering'|'diagnosis'|'recommendation'|'report'
export const advancedMenus:{id:AdvancedFeature;label:string;hint:string}[]=[
 {id:'clustering',label:'學習行為分群',hint:'依學習行為特徵，找出不同學習群組。'},
 {id:'diagnosis',label:'學習弱點與關注提醒',hint:'依可調整條件找出值得關注的學習情況。'},
 {id:'recommendation',label:'個人化題目推薦',hint:'依未通過題目、章節進度及歷史評測提供練習與教學建議。'},
 {id:'report',label:'學習分析報告',hint:'整合分析指標、診斷與改善建議，預覽及下載報告。'},
]
const n=(v:any)=>v==null?'—':Number(v).toLocaleString('zh-TW',{maximumFractionDigits:2})
const pc=(v:any)=>v==null?'—':n(v)+'%'
const keys=[['attempt_rate','作答率'],['completion_rate','完成率'],['avg_attempts','平均提交'],['error_rate','錯誤率'],['active_days','活躍天數']]
const colors=['#8e74b7','#db9ab1','#d7b56d','#82b5a4','#91a3ce','#c2a48b']
function fmt(k:string,v:any){return k.endsWith('_rate')?pc(v):n(v)}
function Table({headers,rows}:{headers:string[];rows:any[][]}){return <div className="table-scroll bounded-table"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v??'—'}</td>)}</tr>)}</tbody></table>{!rows.length&&<p className="empty">目前沒有符合條件的紀錄。</p>}</div>}
function Panel({title,desc,children}:{title:string;desc?:string;children?:ReactNode}){return <section className="panel analysis-panel"><div className="panel-heading"><div><h2>{title}</h2>{desc&&<p>{desc}</p>}</div></div>{children}</section>}
function Cluster({d,role}:{d:any;role:Scope['role']}){
 const c=d.clustering, map=new Map<string,string>(c.assignments.map((r:any)=>[r.unit_id+':'+r.student_id,r.group]))
 const [group,setGroup]=useState('')
 const groups=c.groups as any[]
 return <><div className="metrics"><article className="metric lavender"><span>納入分群樣本</span><strong>{n(c.sample_count)}</strong><small>有作答及明確評測的修課紀錄</small></article><article className="metric rose"><span>最佳 K</span><strong>{n(c.selected_k)}</strong><small>依候選 K 的 Silhouette 最大值選擇</small></article><article className="metric sand"><span>{role==='student'?'個人所屬群組':'未納入有效分群'}</span><strong>{role==='student'?c.personal_group:n(d.features.length-c.sample_count)}</strong><small>{role==='student'?'以所選課程群組比較':'無作答或評測資料不足'}</small></article></div>
 <Panel title="分群特徵" desc="StandardScaler 標準化 · K-means · random_state=42 · Elbow 與 Silhouette 評估"><div className="cluster-groups">{groups.map((g,i)=><div className="cluster-card" key={g.group}><h3><i style={{background:colors[i]}}/>{g.group} · {g.count} 人次</h3>{keys.map(([k,label])=><div className="split-row" key={k}><span>{label}</span><b>{fmt(k,g[k])}</b></div>)}</div>)}</div>{!groups.length&&<p className="empty">有效樣本或差異不足，暫無分群結果。</p>}</Panel>
 <Panel title="K 值評估" desc="SSE 越低代表群內距離越小；Silhouette 越接近 1，群組區隔越清楚。"><div className="k-charts">{[["inertia","Elbow · SSE"],["silhouette","Silhouette"]].map(([key,label])=><div key={key}><h3>{label}</h3>{c.candidates.filter((r:any)=>r[key]!=null).map((r:any)=><div className="k-row" key={r.k}><span>K={r.k}</span><div className="bar-track"><div style={{width:Math.max(0,100*r[key]/Math.max(0.001,...c.candidates.map((x:any)=>x[key]??0)))+"%"}}/></div><b>{n(r[key])}</b></div>)}</div>)}</div><Table headers={['K','SSE（Inertia）','Silhouette','結果']} rows={c.candidates.map((r:any)=>[r.k,n(r.inertia),r.silhouette??'不適用',r.k===c.selected_k?'採用':''])}/></Panel>
 {role==='teacher'&&<><Panel title="學習行為分布" desc="橫軸作答率、縱軸完成率，每個點代表一筆修課紀錄。"><div className="scatter"><span className="scatter-y">完成率</span><svg viewBox="0 0 550 240" role="img" aria-label="學生作答率與完成率散布圖">{[0,25,50,75,100].map(v=><g key={v}><line x1="40" y1={210-v*1.9} x2="530" y2={210-v*1.9} stroke="#e9e6ed"/><text x="4" y={214-v*1.9} fontSize="10">{v}%</text><text x={37+v*4.9} y="229" fontSize="10">{v}%</text></g>)}{d.features.filter((r:any)=>r.attempted&&r.judged).map((r:any,i:number)=><circle key={i} cx={40+(r.attempt_rate||0)*4.9} cy={210-(r.completion_rate||0)*1.9} r="4" fill={colors[groups.findIndex(g=>g.group===map.get(r.unit_id+':'+r.student_id))]||'#aaa'} opacity=".72"><title>{r.student_id} · {map.get(r.unit_id+':'+r.student_id)}</title></circle>)}</svg><span className="scatter-x">作答率</span></div></Panel>
 <Panel title="群組學生名單"><select value={group} onChange={e=>setGroup(e.target.value)}><option value="">全部群組</option>{[...new Set(c.assignments.map((r:any)=>String(r.group)))].map(g=><option key={String(g)} value={String(g)}>{String(g)}</option>)}</select><Table headers={['課程','學生 ID','群組',...keys.map(k=>k[1])]} rows={d.features.filter((r:any)=>!group||map.get(r.unit_id+':'+r.student_id)===group).map((r:any)=>[r.course_name,r.student_id,map.get(r.unit_id+':'+r.student_id),...keys.map(([k])=>fmt(k,r[k]))])}/></Panel></>}
 </>}
function Diagnose({d,role}:{d:any;role:Scope['role']}){
 const [limits,setLimits]=useState({completion:40,error:50,active:3,repeat:3})
 function flags(r:any){const f:string[]=[];if(!r.required)return f;if(!r.attempted)f.push('尚無作答紀錄');else{if(r.completion_rate<limits.completion)f.push('完成率偏低');if(r.judged>=5&&r.error_rate>=limits.error)f.push('錯誤率偏高');if(r.active_days<=limits.active)f.push('活躍天數偏少');if(r.repeat_problems>=limits.repeat)f.push('多題反覆失敗')}if(r.overdue)f.push('存在逾期未提交題目');return f}
 const rows=d.features.map((r:any)=>({...r,flags:flags(r)})).filter((r:any)=>r.flags.length).sort((a:any,b:any)=>b.flags.length-a.flags.length)
 const advice:Record<string,string>={'尚無作答紀錄':'先完成入門章節的一道題目，建立學習起點。','完成率偏低':'優先完成較弱章節並逐步增加通過題數。','錯誤率偏高':'查看評測回饋，分類錯誤後再重試。','活躍天數偏少':'安排固定練習日，避免集中在單次長時間練習。','多題反覆失敗':'依錯誤類型檢查程式邏輯，必要時尋求提示。','存在逾期未提交題目':'先檢視有期限的未完成題目並安排補練。'}
 return <><Panel title="診斷條件" desc="可即時調整門檻；結果為課程學習提醒，須依資料涵蓋期間判讀。"><div className="thresholds">{([['completion','完成率低於（%）',100],['error','錯誤率至少（%）',100],['active','活躍天數至多',365],['repeat','反覆失敗未通過題數至少',100]] as const).map(([k,label,max])=><label key={k}>{label}<input type="number" min={k==='repeat'?1:0} max={max} value={limits[k]} onChange={e=>setLimits({...limits,[k]:Math.min(max,Math.max(k==='repeat'?1:0,Number(e.target.value)))})}/></label>)}</div><button className="outline-button" onClick={()=>setLimits({completion:40,error:50,active:3,repeat:3})}>恢復預設</button><p className="muted">錯誤率須至少 5 筆明確評測；反覆失敗指同題明確失敗至少 3 次且尚未通過。</p></Panel>
 <div className="metrics"><article className="metric lavender"><span>分析修課紀錄</span><strong>{d.features.length}</strong></article><article className="metric rose"><span>{role==='teacher'?'需關注人次':'需改善項目'}</span><strong>{role==='teacher'?rows.length:rows[0]?.flags.length||0}</strong></article></div>
 <Panel title={role==='student'?'個人學習診斷':'教師關注名單'}>{role==='student'?rows.length?rows[0].flags.map((f:string)=><div className="advice" key={f}><b>{f}</b><p>{advice[f]}</p></div>):<p>目前未觸發診斷條件。</p>:<Table headers={['課程','學生 ID','完成率','錯誤率','活躍天數','診斷原因']} rows={rows.map((r:any)=>[r.course_name,r.student_id,pc(r.completion_rate),pc(r.error_rate),r.active_days,r.flags.join('、')])}/>}</Panel></>
}
function Recs({d,role}:{d:any;role:Scope['role']}){
 const [selected,setSelected]=useState<RecommendedProblem|null>(null)
 const recommendations=(d.recommendations??[]) as RecommendedProblem[]
 return <Panel title={role==='student'?'推薦練習題目':'建議優先檢視題目'} desc={role==='student'?'由尚未通過題目中排序，優先處理反覆失敗及較弱章節。':'依至少五名學生有明確評測的題目，按期間通過率排序。'}>
  <div className="recommendation-grid">{recommendations.map((r,i)=><article className="rec-card compact-rec-card" key={r.unit_id+':'+r.pid}>
   <div className="rec-header"><div><span className="rec-index">{i+1}</span><b>{r.problem_name||'題目 '+r.pid}</b></div><span className="scope-label">題目 {r.pid}</span></div>
   <p className="rec-chapter">{r.chapter||'章節資料'}</p>
   <div className="rec-facts"><div><span>期間通過率</span><strong>{pc(r.pass_rate)}</strong></div><div><span>明確評測學生</span><strong>{n(r.assessed)}</strong></div>{role==='student'&&<div><span>本人失敗 / 提交</span><strong>{n(r.failures)} / {n(r.attempts)}</strong></div>}</div>
   <p className="rec-reason">{r.reason}</p><button className="outline-button rec-open" type="button" onClick={()=>setSelected(r)}>查看題目內容 <span aria-hidden="true">↗</span></button>
  </article>)}</div>
  {!recommendations.length&&<p className="empty">沒有符合推薦條件的題目。</p>}
  {selected&&<ProblemReader problem={selected} onClose={()=>setSelected(null)}/>}
 </Panel>
}
const escapeHtml=(v:any)=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
function Report({scope,d}:{scope:Scope;d:any}){
 const [ctx,setCtx]=useState<any>(null),[error,setError]=useState(''),[ai,setAi]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{const ctrl=new AbortController();setCtx(null);setAi('');setError('');getContext(scope,ctrl.signal).then(setCtx).catch(e=>{if(!ctrl.signal.aborted)setError(String(e.message))});return()=>ctrl.abort()},[scope.role,scope.courseId,scope.studentId])
 if(!ctx)return <Panel title={error||'載入報告資料中…'}/>
 const title=scope.role==='teacher'?'班級學習分析報告':'個人學習分析報告'
 const vals=[['完成率',pc(ctx.participation.completion_rate)],['首次通過率（課程）',pc(ctx.difficulty.first_pass_rate)],['錯誤率',pc(ctx.errors.error_rate)],['平均活躍天數',n(ctx.habits.average_active_days)],['逾期未提交',n(ctx.deadlines.overdue)],['關注修課紀錄',n(ctx.diagnosis.count)],['分群 K',n(ctx.clustering.selected_k)]]
 const advice=ai||localAnswer('提供改善建議',ctx,scope.role)
 function download(){const body='<h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(scope.courseId?'課程 '+scope.courseId:'全部 OOP 課程')+' '+escapeHtml(scope.studentId?'學生 '+scope.studentId:'')+'</p><table>'+vals.map(([k,v])=>'<tr><th>'+escapeHtml(k)+'</th><td>'+escapeHtml(v)+'</td></tr>').join('')+'</table><h2>章節完成情況</h2><table>'+ctx.participation.chapters.map((r:any)=>'<tr><td>'+escapeHtml(r.chapter_name)+'</td><td>'+escapeHtml(pc(r.completion_rate))+'</td></tr>').join('')+'</table><h2>診斷及改善建議</h2><pre>'+escapeHtml(advice)+'</pre><h2>推薦題目</h2><ul>'+d.recommendations.map((r:any)=>'<li>'+escapeHtml(r.problem_name)+'：'+escapeHtml(r.reason)+'</li>').join('')+'</ul>';const url=URL.createObjectURL(new Blob(['<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>'+title+'</title><style>body{font:16px system-ui;max-width:900px;margin:40px auto;padding:20px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:10px;text-align:left}pre{white-space:pre-wrap;font:inherit}h1,h2{color:#66528b}</style>'+body+'</html>'],{type:'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=title+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <><div className="report-actions"><button className="outline-button" onClick={download}>下載 HTML 報告</button><button className="outline-button" onClick={()=>window.print()}>列印／另存 PDF</button><button className="primary-button" disabled={busy} onClick={async()=>{setBusy(true);try{const r=await askAssistant('依據分析資料產生報告摘要與具體改善建議',ctx,scope.role);setAi((r.ai?'AI 摘要：':'規則摘要：')+'\n'+r.answer)}finally{setBusy(false)}}}>{busy?'產生中…':'產生 AI 摘要'}</button></div><div className="report-print"><Panel title={title} desc={scope.courseId?'課程 '+scope.courseId+(scope.studentId?' · 學生 '+scope.studentId:''):'全部 OOP 課程'}><div className="report-grid">{vals.map(([k,v])=><div key={k}><span>{k}</span><strong>{v}</strong></div>)}</div></Panel><Panel title="章節完成情況"><div className="report-chart">{ctx.participation.chapters.slice(0,10).map((r:any,i:number)=><div className="k-row" key={i}><span>{r.chapter_name}</span><div className="bar-track"><div style={{width:(r.completion_rate||0)+"%"}}/></div><b>{pc(r.completion_rate)}</b></div>)}</div><Table headers={['章節','應完成','已通過','完成率']} rows={ctx.participation.chapters.map((r:any)=>[r.chapter_name,r.expected,r.passed,pc(r.completion_rate)])}/></Panel><Panel title="診斷及改善建議"><p className="assistant-text">{advice}</p></Panel><Recs d={d} role={scope.role}/></div></>
}
export function AdvancedPage({feature,...scope}:{feature:AdvancedFeature}&Scope){
 const [d,setD]=useState<any>(null),[error,setError]=useState('')
 const allowed=scope.role==='teacher'||!!(scope.courseId&&scope.studentId)
 useEffect(()=>{setD(null);setError('');if(!allowed)return;const ctrl=new AbortController();getData('advanced/overview',scope,ctrl.signal).then(x=>{if(!ctrl.signal.aborted)setD(x)}).catch(e=>{if(!ctrl.signal.aborted)setError(e.message)});return()=>ctrl.abort()},[scope.role,scope.courseId,scope.studentId,allowed])
 if(!allowed)return <Panel title="請先選擇課程與學生"/>
 if(error)return <Panel title={error} desc="請確認已產生完整分析資料。"/>
 if(!d)return <section className="panel choose-panel"><h2>載入分析結果中…</h2></section>
 return feature==='clustering'?<Cluster d={d} role={scope.role}/>:feature==='diagnosis'?<Diagnose d={d} role={scope.role}/>:feature==='recommendation'?<Recs d={d} role={scope.role}/>:<Report key={scope.courseId+':'+scope.studentId} d={d} scope={scope}/>
}
