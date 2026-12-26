type Chunk = Record<string, any>
const cache = new Map<string, Promise<Chunk>>()
const staticMode = import.meta.env.PROD || import.meta.env.VITE_STATIC_DATA === 'true'
function chunk(path: string): Promise<Chunk> {
  if (!cache.has(path)) cache.set(path, fetch(import.meta.env.BASE_URL+'data/'+path+'.json').then(async r => {
    if (!r.ok) throw new Error('網站資料尚未匯出')
    return r.json()
  }).catch(e => { cache.delete(path); throw e }))
  return cache.get(path)!
}
export async function apiFetch(url: string, options?: RequestInit): Promise<Response> {
  if (!staticMode) return fetch(url, options)
  try {
    const parsed = new URL(url, location.origin)
    const p = parsed.pathname, q = parsed.searchParams
    const u = q.get('unit_id'), s = q.get('student_id')
    const scope = u ? s ? 'student/'+u+'/'+s : 'course/'+u : 'all'
    const m = p.match(/^\/api\/courses\/(\d+)\/students(?:\/(\d+)\/overview)?$/)
    let data: any
    if (m) data = m[2] ? (await chunk('student/'+m[1]+'/'+m[2])).overview : (await chunk('course/'+m[1])).students
    else if (p === '/api/courses') data = (await chunk('all')).courses
    else if (p === '/api/dashboard') data = (await chunk(scope)).dashboard
    else if (p === '/api/analytics/participation') data = (await chunk(scope)).participation
    else if (p === '/api/analytics/difficulty') data = (await chunk(u?'course/'+u:'all')).difficulty
    else if (p.startsWith('/api/behavior/')) data = (await chunk(scope)).behavior[p.split('/').pop()!]
    else if (p === '/api/advanced/overview') data = (await chunk(scope)).advanced
    else return new Response(JSON.stringify({detail:'找不到靜態資料'}),{status:404})
    if (options?.signal?.aborted) throw new DOMException('Aborted','AbortError')
    if (data === undefined) throw new Error('缺少分析資料')
    return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}})
  } catch(e) { if (options?.signal?.aborted) throw e; return new Response(JSON.stringify({detail:'網站資料尚未建立或載入失敗'}),{status:503}) }
}
export type Scope={role:'student'|'teacher';courseId:string;studentId:string}
export function query(scope:Scope) {
  const q=new URLSearchParams()
  if(scope.courseId)q.set('unit_id',scope.courseId)
  if(scope.role==='student' && scope.studentId)q.set('student_id',scope.studentId)
  return '?'+q.toString()
}
export async function getData(path:string,scope:Scope,signal?:AbortSignal) {
  const res=await apiFetch('/api/'+path+query(scope),{signal})
  if(!res.ok)throw new Error('資料無法載入（HTTP '+res.status+'）')
  return res.json()
}
export async function getContext(scope:Scope, signal?:AbortSignal) {
  const paths=['analytics/participation','analytics/difficulty','behavior/errors','behavior/habits','behavior/deadlines','behavior/feedback','behavior/progress','advanced/overview']
  const values=await Promise.all(paths.map(p=>getData(p,scope,signal)))
  const [p,d,e,h,l,f,g,a]=values
  return {participation:{...p.summary,personal:scope.role==='student'?p.students[0]:undefined,chapters:p.chapters.slice(0,25)},
    difficulty:{...d.summary,problems:d.problems.filter((r:any)=>r.assessed>=5).slice(0,8),chapters:d.chapters.slice(0,15)},
    errors:{...e.summary,categories:e.categories},habits:h.summary,deadlines:l.summary,feedback:{...f.summary,groups:f.groups},progress:{...g.summary,weeks:g.weeks.slice(-8)},
    diagnosis:{count:a.diagnoses.filter((r:any)=>r.flags.length).length,total:a.diagnoses.length,rows:a.diagnoses.filter((r:any)=>r.flags.length).slice(0,12)},
    clustering:{selected_k:a.clustering.selected_k,groups:a.clustering.groups,personal_group:a.clustering.personal_group,candidates:a.clustering.candidates},
    recommendations:a.recommendations.map(({excerpt:_,...r}:any)=>r).slice(0,8)}
}
