import { useEffect, useSyncExternalStore } from 'react'
import { askAssistant, getContext, type Turn } from '@/api/aiAgentApi'
import type { Role, Scope } from '@/types/user'

type Message = { kind: 'user' | 'assistant'; text: string; ai?: boolean; tools?: string[] }
type Conversation = { id: string; messages: Message[]; updated: number }
type Saved = { current: string; conversations: Conversation[] }

function restore(key: string): Saved {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      typeof data?.current === 'string' &&
      Array.isArray(data.conversations) &&
      data.conversations.every(
        (c: Conversation) =>
          typeof c.id === 'string' &&
          Number.isFinite(c.updated) &&
          Array.isArray(c.messages) &&
          c.messages.length &&
          c.messages.every(
            (m) =>
              typeof m.text === 'string' &&
              ['user', 'assistant'].includes(m.kind) &&
              (!m.tools || Array.isArray(m.tools)),
          ),
      )
    )
      return data
  } catch {
    // Private browsing may disable storage.
  }
  return { current: '', conversations: [] }
}

const prefix = 'learning:assistant:v1:'
const teacherKey = prefix + 'teacher'

function loadChat(key: string) {
  const saved = restore(key)
  const legacyKeys: string[] = []
  if (key === teacherKey) {
    try {
      if (localStorage.getItem(key) === null) {
        for (let i = 0; i < localStorage.length; i++) {
          const oldKey = localStorage.key(i)
          if (!oldKey?.startsWith(prefix + '["teacher",')) continue
          const old = restore(oldKey)
          if (!old.conversations.length) continue
          legacyKeys.push(oldKey)
          saved.conversations.push(...old.conversations)
        }
        saved.conversations.sort((a, b) => b.updated - a.updated)
        saved.current = saved.conversations[0]?.id ?? ''
      }
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }
  return { saved, legacyKeys }
}

function createChat(key: string, role: Role) {
  const listeners = new Set<() => void>()
  const { saved, legacyKeys } = loadChat(key)
  let state = { ...saved, draft: '', storageError: false }
  const pending = new Set<string>()
  const errors = new Map<string, string>()
  function update(change: Partial<typeof state>) {
    state = { ...state, ...change }
    if ('current' in change || 'conversations' in change) {
      const { current, conversations } = state
      try {
        localStorage.setItem(key, JSON.stringify({ current, conversations }))
        // Only retire per-selection teacher records after the merged copy is durable.
        for (const oldKey of legacyKeys) localStorage.removeItem(oldKey)
        legacyKeys.length = 0
        state.storageError = false
      } catch {
        state.storageError = true
      }
    }
    listeners.forEach((listener) => listener())
  }
  function append(id: string, messages: Message[]) {
    update({
      conversations: [
        { id, messages, updated: Date.now() },
        ...state.conversations.filter((c) => c.id !== id),
      ],
    })
  }
  function open(current = '') {
    update({ current, draft: '' })
  }
  function remove(id: string) {
    pending.delete(id)
    errors.delete(id)
    update({
      conversations: state.conversations.filter((c) => c.id !== id),
      ...(state.current === id ? { current: '', draft: '' } : {}),
    })
  }
  async function send(input: string, scope: Scope, editIndex?: number) {
    const question = input.trim()
    if (!question || pending.has(state.current)) return
    const current = state.conversations.find((c) => c.id === state.current)?.messages ?? []
    const editing = editIndex !== undefined
    if (editing && current[editIndex]?.kind !== 'user') return
    const id = state.current || crypto.randomUUID()
    const previous = editing ? current.slice(0, editIndex) : current
    const history: Turn[] = previous.slice(-6).map((m) => ({
      role: m.kind === 'user' ? 'user' : 'model',
      text: m.text,
    }))
    const messages: Message[] = [...previous, { kind: 'user', text: question }]
    pending.add(id)
    errors.delete(id)
    update({ current: id, draft: editing ? state.draft : '' })
    append(id, messages)
    try {
      const context = await getContext(scope)
      const result = await askAssistant(question, context, role, history)
      // A late answer belongs only to its original conversation, unless deleted.
      if (pending.has(id))
        append(id, [
          ...messages,
          {
            kind: 'assistant',
            text: result.answer,
            ai: result.ai,
            tools: result.tools,
          },
        ])
    } catch {
      if (pending.has(id)) errors.set(id, '無法載入完整分析資料，請確認課程與學生資料已匯出。')
    } finally {
      pending.delete(id)
      update({})
    }
  }
  return {
    migrate() {
      if (legacyKeys.length) update({ conversations: state.conversations })
    },
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    pending,
    errors,
    send,
    open,
    remove,
    setQuestion: (draft: string) => update({ draft }),
  }
}

const chats = new Map<string, ReturnType<typeof createChat>>()

export function useChat(role: Role, courseId: string, studentId: string) {
  const key = role === 'teacher' ? teacherKey : prefix + JSON.stringify([role, courseId, studentId])
  let chat = chats.get(key)
  if (!chat) {
    chat = createChat(key, role)
    chats.set(key, chat)
  }
  const state = useSyncExternalStore(chat.subscribe, chat.snapshot, chat.snapshot)
  useEffect(() => chat.migrate(), [chat])
  return {
    ...state,
    key,
    question: state.draft,
    setQuestion: chat.setQuestion,
    messages: state.conversations.find((c) => c.id === state.current)?.messages ?? [],
    busy: chat.pending.has(state.current),
    error: chat.errors.get(state.current),
    send: (input: string, editIndex?: number) =>
      chat.send(input, { role: studentId ? 'student' : role, courseId, studentId }, editIndex),
    open: chat.open,
    remove: chat.remove,
  }
}
