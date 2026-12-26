import { X, Plus, ArrowUp, ArrowRight, MessageSquareText } from 'lucide-react'
import { useStored } from '@/context/useStored'
import { mutedTextStyle, noticeStyle } from '@/components/common/styles'
import { useEffect, useRef, useState } from 'react'
import type { Scope } from '@/types/user'
import { getContext, askAssistant } from '@/api/aiAgentApi'

const assistantButtonStyle =
  'bg-[#f3eff7] [border:0] rounded-[8px] w-7.5 h-7.5 text-[19px] text-[#71618b] cursor-pointer ' +
  'tablet:min-w-11 tablet:min-h-11 teacher:bg-[#3b2e50] teacher:text-[#d7c3f7]'
const contextLabelStyle = 'text-[#81788d] text-[12px] teacher:text-[#c3b2d6]'
const messageNoteStyle = 'block text-[11px] text-lavender mt-[3px] mb-1.5 mx-0 ' + 'teacher:text-[#d3bafa]'

type Message = { kind: 'user' | 'assistant'; text: string; ai?: boolean; tools?: string[] }
export function Assistant({
  scope,
  viewerRole,
  page,
  title,
  onClose,
  width,
  setWidth,
}: {
  scope: Scope
  viewerRole?: Scope['role']
  page: string
  title: string
  width: number
  setWidth: (value: number) => void
  onClose: () => void
}) {
  const chatKey = [viewerRole, scope.role, scope.courseId, scope.studentId].join(':')
  const resize = (value: number) =>
    setWidth(Math.round(Math.max(300, Math.min(680, window.innerWidth * 0.46, value))))
  const [messages, setMessages] = useStored<Message[]>('chat:' + chatKey, []),
    [question, setQuestion] = useStored('draft:' + chatKey, ''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const end = useRef<HTMLDivElement>(null),
    serial = useRef(0)
  const panel = useRef<HTMLElement>(null)
  // iOS Safari's software keyboard changes the visual viewport. Track it so
  // the composer stays within the visible screen instead of behind the keyboard.
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const sync = () => {
      panel.current?.style.setProperty('--assistant-visual-height', viewport.height + 'px')
      panel.current?.style.setProperty('--assistant-visual-top', viewport.offsetTop + 'px')
      panel.current?.classList.toggle('assistant-keyboard-compact', viewport.height < 500)
    }
    sync()
    viewport.addEventListener('resize', sync)
    viewport.addEventListener('scroll', sync)
    return () => {
      viewport.removeEventListener('resize', sync)
      viewport.removeEventListener('scroll', sync)
    }
  }, [])
  const eligible = scope.role === 'teacher' || !!(scope.courseId && scope.studentId)
  const displayRole = viewerRole ?? scope.role
  const name = displayRole === 'teacher' ? 'AI 教學助理' : 'AI 學習助理'
  useEffect(
    () => () => {
      serial.current++
    },
    [],
  )
  useEffect(() => {
    const list = end.current?.parentElement
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
  }, [messages, busy])
  async function send(q: string) {
    q = q.trim()
    if (!q || busy || !eligible) return
    const id = ++serial.current
    setMessages((m) => [...m, { kind: 'user', text: q }])
    setQuestion('')
    setBusy(true)
    setError('')
    try {
      const ctx = await getContext(scope)
      const dataContext =
        displayRole === 'teacher' && scope.role === 'student'
          ? '目前只分析指定學生，請為教師提供個別輔導建議。\n'
          : ''
      const res = await askAssistant(
        dataContext + '目前頁面：' + page + '。\n使用者問題：' + q,
        ctx,
        displayRole,
      )
      if (id === serial.current)
        setMessages((m) => [...m, { kind: 'assistant', text: res.answer, ai: res.ai, tools: res.tools }])
    } catch {
      if (id === serial.current) setError('分析資料載入失敗，請確認資料已建立後重新詢問。')
    } finally {
      if (id === serial.current) setBusy(false)
    }
  }
  const prompts =
    displayRole === 'teacher' && scope.role === 'student'
      ? ['這位學生有哪些學習弱點？', '如何提供個別教學建議？', '請分析這位學生的錯誤與進步情況。']
      : displayRole === 'student'
        ? ['我接下來該先練哪一題？', '有哪些常見錯誤需要修正？', '如何改善我的學習習慣？']
        : ['哪些學生需要關注？', '哪些題目需要加強教學？', '請分析班級學習分群。']
  return (
    <aside
      ref={panel}
      className={
        'assistant-panel fixed right-0 top-0 bottom-0 w-[min(400px,100vw)] z-40 bg-white ' +
        '[box-shadow:-12px_0_40px_#33284a24] [border-left:1px_solid_#e8e4ed] flex flex-col p-4 box-border ' +
        'tablet:z-70 tablet:w-[min(480px,100%)] tablet:max-w-full tablet:top-[var(--assistant-visual-top,0px)] ' +
        'tablet:right-0 tablet:bottom-auto tablet:h-[var(--assistant-visual-height,100dvh)] ' +
        'tablet:max-h-[var(--assistant-visual-height,100dvh)] tablet:p-3.5 ' +
        'tablet:pt-[max(14px,env(safe-area-inset-top))] tablet:pb-[max(10px,env(safe-area-inset-bottom))] ' +
        'tablet:pr-[max(14px,env(safe-area-inset-right))] tablet:pl-[max(14px,env(safe-area-inset-left))] ' +
        'tablet:overflow-hidden tablet:overscroll-contain ' +
        'phone:w-full phone:[border-left:0] teacher:bg-[#211b2f] teacher:border-[#4a3b5e] teacher:text-[#f1eafa] ' +
        'teacher:[box-shadow:-12px_0_40px_#120d1faa]'
      }
      aria-label={name}
    >
      <div
        className="panel-resize"
        role="separator"
        title="拖曳或使用左右方向鍵調整寬度"
        aria-label="調整助理寬度"
        aria-orientation="vertical"
        aria-valuemin={300}
        aria-valuemax={680}
        aria-valuenow={width}
        tabIndex={0}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            resize(document.documentElement.clientWidth - e.clientX)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault()
            resize((panel.current?.offsetWidth ?? width) + (e.key === 'ArrowLeft' ? 20 : -20))
          }
        }}
      />
      <header className="assistant-top flex items-center justify-between gap-2.5 pt-[5px] pb-4 px-0 tablet:shrink-0 tablet:pb-3">
        <div className="flex items-center justify-between gap-2.5">
          <span className="ai-spark bg-[#ede6f8] text-lavender rounded-[8px] py-[7px] px-2.5 teacher:bg-[#44325d] teacher:text-[#dac4ff]">
            <MessageSquareText size={18} />
          </span>
          <b>{name}</b>
        </div>
        <div className="flex items-center justify-between gap-2.5">
          <button
            className={assistantButtonStyle}
            aria-label="清除對話"
            title="清除對話"
            onClick={() => {
              serial.current++
              setMessages([])
              setQuestion('')
              setBusy(false)
              setError('')
            }}
          >
            <Plus size={18} />
          </button>
          <button className={assistantButtonStyle} aria-label="關閉助理" title="關閉助理" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
      </header>
      <div
        className={
          'assistant-context flex flex-col gap-[5px] p-[13px] bg-[#f5f2f9] rounded-[12px] ' +
          'tablet:p-[10px] wrap-anywhere landscape-drawer:hidden ' +
          'teacher:bg-[#30263f] teacher:text-[#f1eafa]'
        }
      >
        <small className={contextLabelStyle}>目前分析範圍</small>
        <b>{title}</b>
        <span className={contextLabelStyle}>
          {scope.courseId ? '課程 ' + scope.courseId : '全部 OOP 課程'}
          {scope.studentId ? ' · 學生 ' + scope.studentId : ''}
        </span>
      </div>
      <div className="assistant-messages flex-1 overflow-auto py-[12px] min-h-0 tablet:overscroll-contain tablet:[-webkit-overflow-scrolling:touch]">
        {!messages.length && (
          <div className="assistant-welcome my-5 mx-0 text-[13px] text-[#736c7f] phone:my-2.5 phone:mx-0 teacher:text-[#c3b2d6]">
            <h3 className="text-[16px] text-[#31273e] phone:my-2 phone:mx-0 teacher:text-[#eadcfb]">
              想了解哪些學習情況？
            </h3>
            <p>{eligible ? '我可以依目前的課程、學習紀錄和分析結果提供建議。' : '請先選擇課程與學生。'}</p>
          </div>
        )}
        {messages.map((m, i) => (
          <article
            key={i}
            className={
              'py-3 px-3.5 rounded-[14px] my-2.5 mx-0 max-w-[95%] w-[fit-content] ' +
              '[&.user]:ml-auto [&.user]:bg-lavender [&.user]:text-white ' +
              '[&.assistant]:bg-[#f5f3f8] [&.assistant]:text-[#322b3d] ' +
              'teacher:[&.assistant]:bg-[#30263f] teacher:[&.assistant]:text-[#f1eafa] teacher:[&.user]:bg-[#6a528f] ' +
              'teacher:[&.user]:text-white' +
              ' ' +
              ('chat-message ' + m.kind)
            }
          >
            {m.kind === 'assistant' && (
              <small className={messageNoteStyle}>{m.ai ? name : '資料規則建議'}</small>
            )}
            <p className="text-[13px] m-0 whitespace-pre-wrap leading-[1.75] wrap-anywhere">{m.text}</p>
            {m.tools?.length ? (
              <small className={messageNoteStyle}>查詢分析工具：{m.tools.join('、')}</small>
            ) : null}
          </article>
        ))}
        {busy && <p className={`muted ${mutedTextStyle}`}>正在查詢與分析資料…</p>}
        {error && <p className={`notice error ${noticeStyle}`}>{error}</p>}
        <div ref={end} />
      </div>
      <div className="assistant-input [border-top:1px_solid_#eee9f3] pt-2.5 tablet:shrink-0 teacher:border-[#4a3b5e]">
        <div className="suggestions grid gap-[5px] mb-[10px] tablet:flex tablet:overflow-x-auto tablet:gap-[7px] tablet:max-w-full tablet:pb-[4px]">
          {prompts.map((p) => (
            <button
              className={
                'bg-[#f7f5fa] [border:0] rounded-[8px] text-left py-[9px] px-2.5 text-[#6e5a96] text-[12px] ' +
                'cursor-pointer disabled:opacity-50 teacher:bg-[#382a49] teacher:text-[#d9c5f8]'
              }
              disabled={busy || !eligible}
              key={p}
              onClick={() => send(p)}
            >
              {p}{' '}
              <span className="float-right">
                <ArrowRight size={15} />
              </span>
            </button>
          ))}
        </div>
        <form
          className="flex items-end gap-1.5 [border:1px_solid_#dfd9e9] rounded-[12px] p-2 teacher:bg-[#30263f] teacher:border-[#58456c]"
          onSubmit={(e) => {
            e.preventDefault()
            send(question)
          }}
        >
          <textarea
            className={
              'flex-1 resize-none [border:0] [outline:none] [font-family:inherit] text-[13px] min-w-0 ' +
              'tablet:text-[16px] tablet:max-w-full tablet:max-h-[90px] tablet:leading-[1.4] ' +
              'teacher:bg-transparent teacher:text-[#f2eafa]'
            }
            rows={2}
            maxLength={800}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="輸入學習分析問題…"
            disabled={!eligible}
          />
          <button
            className={
              'bg-lavender text-white [border:0] rounded-[8px] w-8 h-8 text-[18px] cursor-pointer ' +
              'disabled:opacity-40 tablet:min-w-11 tablet:min-h-11 ' +
              'teacher:bg-[#765aa9] teacher:text-white'
            }
            aria-label="送出問題"
            type="submit"
            disabled={busy || !question.trim() || !eligible}
          >
            <ArrowUp size={17} />
          </button>
        </form>
        <small className="block text-center text-[#938b9e] text-[11px] m-2 tablet:mt-[5px] tablet:mb-0 tablet:mx-0 teacher:text-[#b8a8ce]">
          AI 回覆供學習與教學參考
        </small>
      </div>
    </aside>
  )
}
