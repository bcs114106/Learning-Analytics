export function localAnswer(question:string,c:any,role:string){
 const pct=(v:any)=>v==null?'資料不足':v+'%'
 const p=c.participation,e=c.errors,h=c.habits,d=c.deadlines,f=c.feedback
 const rec=c.recommendations?.[0]
 const flags=c.diagnosis?.rows?.[0]?.flags?.join('、')||'目前無觸發項目'
 const lines:string[]=[]
 if(/題|推薦|練習|下一步/.test(question)&&rec)lines.push('建議優先檢視「'+(rec.problem_name||'題目 '+rec.pid)+'」（題目 '+rec.pid+'）。'+rec.reason+'。')
 if(/錯|修正|回饋/.test(question)){
   lines.push('目前明確評測錯誤率 '+pct(e.error_rate)+'；後續修正率 '+pct(e.repair_rate)+'。')
   const cats=e.categories?.filter((x:any)=>x.name!=='全部通過'&&!/通過|未知|未判定/.test(x.name)).sort((a:any,b:any)=>b.count-a.count)
   if(cats?.[0]?.count)lines.push('優先檢視 '+cats[0].name+'（'+cats[0].count+' 筆），根據評測訊息逐一修正。')
   lines.push('回饋比較樣本 '+(f.eligible_pairs??0)+' 筆；屬於觀察性比較，不能推論因果。')
 }
 if(/習慣|活躍|時間|逾期|期限/.test(question))lines.push('平均活躍天數 '+(h.average_active_days??'資料不足')+'；逾期未提交 '+d.overdue+'。建議安排固定練習時間並優先檢視有期限的未完成題目。')
 if(/分群|群組/.test(question))lines.push('最佳 K：'+(c.clustering.selected_k??'樣本不足')+'。'+(c.clustering.personal_group?'所屬 '+c.clustering.personal_group+'。':'各群組人次：'+c.clustering.groups.map((g:any)=>g.group+' '+g.count).join('、')+'。'))
 if(!lines.length||/報告|改善|建議|總結/.test(question)){
   lines.push('學習完成率 '+pct(p.completion_rate)+'，錯誤率 '+pct(e.error_rate)+'，逾期未提交 '+d.overdue+'。')
   lines.push(role==='teacher'?'建議檢視 '+c.diagnosis.count+' 筆符合關注條件的修課紀錄，依診斷原因安排個別輔導。':'個人診斷：'+flags+'。')
   if(rec)lines.push('優先題目：「'+(rec.problem_name||rec.pid)+'」；'+rec.reason+'。')
   lines.push('依章節完成率和錯誤類型安排下一輪練習或教學；資料不足時應先累積紀錄。')
 }
 return [...new Set(lines)].join('\n\n')
}
export async function askAssistant(question:string,context:any,role:string):Promise<{answer:string;ai:boolean;tools:string[]}>{
 const endpoint=import.meta.env.VITE_AI_ENDPOINT||''
 if(endpoint){
  try{
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),45000)
   try{
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,role,context}),signal:ctrl.signal})
    if(!r.ok)throw new Error('HTTP '+r.status)
    const data=await r.json()
    if(typeof data.answer!=='string'||!data.answer.trim())throw new Error('empty')
    return {answer:data.answer,ai:true,tools:data.tools||[]}
   }finally{clearTimeout(timer)}
  }catch(e){return {answer:'AI 服務暫時無法取得回覆，以下為依實際分析資料產生的規則建議。\n\n'+localAnswer(question,context,role),ai:false,tools:[]}}
 }
 return {answer:'LLM 尚未設定，以下為依實際分析資料產生的規則建議。\n\n'+localAnswer(question,context,role),ai:false,tools:[]}
}
