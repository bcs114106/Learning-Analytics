import type { Scope } from '@/types/user'
import { getData } from './client'
import { localAnswer } from '@/features/ai-assistant/localAnswer'
export async function getContext(scope: Scope, signal?: AbortSignal) {
  const paths = [
    'analytics/participation',
    'analytics/difficulty',
    'behavior/errors',
    'behavior/habits',
    'behavior/deadlines',
    'behavior/feedback',
    'behavior/progress',
    'advanced/overview',
  ]
  const values = await Promise.all(paths.map((p) => getData(p, scope, signal)))
  const [p, d, e, h, l, f, g, a] = values
  return {
    participation: {
      ...p.summary,
      personal: scope.role === 'student' ? p.students[0] : undefined,
      chapters: p.chapters.slice(0, 25),
    },
    difficulty: {
      ...d.summary,
      problems: d.problems.filter((r: any) => r.assessed >= 5).slice(0, 8),
      chapters: d.chapters.slice(0, 15),
    },
    errors: { ...e.summary, categories: e.categories },
    habits: h.summary,
    deadlines: l.summary,
    feedback: { ...f.summary, groups: f.groups },
    progress: { ...g.summary, weeks: g.weeks.slice(-8) },
    diagnosis: {
      count: a.diagnoses.filter((r: any) => r.flags.length).length,
      total: a.diagnoses.length,
      rows: a.diagnoses.filter((r: any) => r.flags.length).slice(0, 12),
    },
    clustering: {
      selected_k: a.clustering.selected_k,
      groups: a.clustering.groups,
      personal_group: a.clustering.personal_group,
      candidates: a.clustering.candidates,
    },
    recommendations: a.recommendations.slice(0, 8).map((item: Record<string, unknown>) => {
      const row = { ...item }
      delete row.excerpt
      return row
    }),
  }
}
export async function askAssistant(
  question: string,
  context: any,
  role: string,
): Promise<{ answer: string; ai: boolean; tools: string[] }> {
  const endpoint = import.meta.env.VITE_AI_ENDPOINT || ''
  if (endpoint) {
    try {
      const ctrl = new AbortController(),
        timer = setTimeout(() => ctrl.abort(), 45000)
      try {
        const r = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question, role, context }),
          signal: ctrl.signal,
        })
        if (!r.ok) throw new Error('HTTP ' + r.status)
        const data = await r.json()
        if (typeof data.answer !== 'string' || !data.answer.trim()) throw new Error('empty')
        return { answer: data.answer, ai: true, tools: data.tools || [] }
      } finally {
        clearTimeout(timer)
      }
    } catch {
      return {
        answer:
          'AI 服務暫時無法取得回覆，以下為依目前畫面資料產生的規則建議。\n\n' +
          localAnswer(question, context, role),
        ai: false,
        tools: [],
      }
    }
  }
  return {
    answer: 'LLM 尚未設定，以下為依目前畫面資料產生的規則建議。\n\n' + localAnswer(question, context, role),
    ai: false,
    tools: [],
  }
}
