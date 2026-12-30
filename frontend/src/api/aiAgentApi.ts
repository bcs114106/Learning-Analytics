import type { Scope, Role } from '@/types/user'
import { chunk } from './client'
import { localAnswer } from '@/features/ai-assistant/localAnswer'

export type Turn = { role: 'user' | 'model'; text: string }

export async function getContext({ courseId, studentId, role }: Scope, signal?: AbortSignal) {
  const personal = role === 'student'
  if ((courseId && !/^\d+$/.test(courseId)) || (personal && (!courseId || !/^\d+$/.test(studentId))))
    throw new Error('Invalid profile')
  const [course, profiles] = await Promise.all([
    chunk(courseId ? 'course/' + courseId : 'all'),
    personal ? chunk('profiles/' + courseId) : null,
  ])
  // Difficulty is a course statistic. Never fall back to class data for a missing profile.
  const source = profiles ? profiles[studentId] : course
  signal?.throwIfAborted()
  const { participation, behavior, advanced } = source
  const { errors, habits, deadlines, feedback, progress } = behavior
  const withSummary = (data: Record<string, any>) => ({ ...data.summary, ...data })
  const context = {
    participation: withSummary(participation),
    difficulty: withSummary(course.difficulty),
    errors: withSummary(errors),
    habits: withSummary(habits),
    deadlines: withSummary(deadlines),
    feedback: withSummary(feedback),
    progress: withSummary(progress),
    diagnosis: {
      count: advanced.diagnoses.filter((r: any) => r.flags?.length).length,
      total: advanced.diagnoses.length,
      rows: advanced.diagnoses,
      features: advanced.features,
    },
    clustering: advanced.clustering,
    recommendations: advanced.recommendations,
  }
  if (Object.values(context).some((value) => value == null) || !Array.isArray(advanced.diagnoses))
    throw new Error('Incomplete analysis')
  return context
}

const failures: Record<number, string> = {
  400: 'AI 請求格式有誤',
  401: 'AI 服務驗證失敗',
  403: 'AI 服務拒絕存取，請確認網站來源與權限',
  404: '找不到 AI 服務端點',
  413: '分析資料超過服務大小限制',
  429: 'AI 使用額度已達上限，請稍後再試',
  502: 'Gemini 未提供有效回覆',
  503: 'AI 服務尚未就緒',
  504: 'AI 回覆逾時，請稍後再試',
}

export async function askAssistant(
  question: string,
  context: Awaited<ReturnType<typeof getContext>>,
  role: Role,
  history: Turn[] = [],
) {
  const endpoint = import.meta.env.VITE_AI_ENDPOINT?.trim()
  const fallback = (reason: string) => ({
    answer: reason + '。以下為依分析資料產生的規則建議。\n\n' + localAnswer(question, context, role),
    ai: false,
    tools: [] as string[],
  })
  if (!endpoint) return fallback('尚未設定 VITE_AI_ENDPOINT')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 90000)
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, role, context, history: history.slice(-6) }),
      signal: ctrl.signal,
    })
    const data = await response.json().catch(() => null)
    if (!response.ok) {
      if (response.status === 429 && data?.limit === 'minute')
        return fallback('目前提問較多，請約 ' + data.retryAfter + ' 秒後再試')
      if (response.status === 429 && data?.limit === 'day')
        return fallback(
          '今日 AI 問答額度已用完，預計於 ' +
            new Date(Date.now() + data.retryAfter * 1000).toLocaleString('zh-TW') +
            ' 重置',
        )
      const reason =
        data?.error === 'AI not configured'
          ? '後端尚未設定 AI 金鑰或模型'
          : data?.error === 'Rate limit unavailable'
            ? '無法檢查 AI 使用額度'
            : (failures[response.status] ?? 'AI 服務發生錯誤')
      return fallback(reason + '（HTTP ' + response.status + '）')
    }
    if (typeof data?.answer !== 'string' || !data.answer.trim()) return fallback(failures[502])
    return { answer: data.answer as string, ai: true, tools: Array.isArray(data.tools) ? data.tools : [] }
  } catch {
    return fallback(ctrl.signal.aborted ? failures[504] : '無法連線至 AI 服務，請確認網路與端點設定')
  } finally {
    clearTimeout(timer)
  }
}
