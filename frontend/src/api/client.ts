import type { Scope } from '@/types/user'
type Chunk = Record<string, any>
const cache = new Map<string, Promise<Chunk>>()
export const hosted =
  import.meta.env.VITE_STATIC_DATA === 'true' ||
  (import.meta.env.PROD && import.meta.env.VITE_STATIC_DATA !== 'false')

export function chunk(path: string): Promise<Chunk> {
  if (!cache.has(path)) {
    const request = fetch(import.meta.env.BASE_URL + 'data/' + path + '.json')
      .then(async (response) => {
        if (!response.ok) throw new Error('網站資料尚未匯出')
        return response.json()
      })
      .catch((error) => {
        cache.delete(path)
        throw error
      })
    cache.set(path, request)
  }
  return cache.get(path)!
}

// A teacher inspecting one student still sends requests as a teacher.
let viewer: Pick<Scope, 'role' | 'studentId'> | undefined

export function setApiViewer(role: Scope['role'], studentId: string) {
  viewer = { role, studentId }
  return () => {
    viewer = undefined
  }
}

export async function apiFetch(url: string, options?: RequestInit): Promise<Response> {
  if (!hosted) {
    const headers = new Headers(options?.headers)
    if (viewer) headers.set('X-Role', viewer.role)
    if (viewer?.role === 'student' && viewer.studentId) headers.set('X-User-Id', viewer.studentId)
    return fetch(url, { ...options, headers })
  }
  try {
    const { pathname: path, searchParams: params } = new URL(url, location.origin)
    const roster = path.match(/^\/api\/courses\/(\d+)\/students(?:\/(\d+)\/overview)?$/)
    const unit = roster?.[1] || params.get('unit_id')
    const student = roster?.[2] || params.get('student_id')
    if ((unit && !/^\d+$/.test(unit)) || (student && (!unit || !/^\d+$/.test(student)))) {
      return new Response(null, { status: 422 })
    }
    const course = unit ? 'course/' + unit : 'all'
    let data
    if (path === '/api/courses') data = (await chunk('all')).courses
    else if (path === '/api/dashboard') data = (await chunk(course)).dashboard
    else if (path === '/api/analytics/difficulty') data = (await chunk(course)).difficulty
    else if (roster && !student) {
      data = (await chunk(course)).participation.students.map((r: { student_id: number }) => ({
        student_id: r.student_id,
      }))
    } else {
      const result = student ? (await chunk('profiles/' + unit))[student] : await chunk(course)
      if (roster) data = result?.overview
      else if (path === '/api/analytics/participation') data = result?.participation
      else if (path === '/api/advanced/overview') data = result?.advanced
      else if (path.startsWith('/api/behavior/')) data = result?.behavior[path.split('/').pop()!]
    }
    if (options?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    return data === undefined ? new Response(null, { status: 404 }) : Response.json(data)
  } catch (error) {
    if (options?.signal?.aborted) throw error
    return Response.json({ detail: '網站資料尚未建立或載入失敗' }, { status: 503 })
  }
}
export function query(scope: Scope) {
  const q = new URLSearchParams()
  if (scope.courseId) q.set('unit_id', scope.courseId)
  if (scope.role === 'student' && scope.studentId) q.set('student_id', scope.studentId)
  return '?' + q.toString()
}
export async function getData<T = any>(path: string, scope: Scope, signal?: AbortSignal) {
  const res = await apiFetch('/api/' + path + query(scope), { signal })
  if (!res.ok) throw new Error('資料無法載入（HTTP ' + res.status + '）')
  return res.json() as Promise<T>
}
