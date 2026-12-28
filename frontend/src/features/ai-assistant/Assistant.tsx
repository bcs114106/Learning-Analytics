import { X, Plus, ArrowUp, ArrowRight, History, Trash2, MessageSquareText, Pencil } from 'lucide-react'
import type { useChat } from './useChat'
import { mutedTextStyle, errorMessageStyle } from '@/components/common/styles'
import { useEffect, useRef, useState } from 'react'
import type { Role } from '@/types/user'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const assistantRowStyle = 'flex items-center justify-between gap-2.5'
const assistantButtonStyle =
  'screen:grid screen:place-items-center screen:p-0 bg-[#f3eff7] border-0 rounded-lg w-7.5 h-7.5 text-[19px] text-[#71618b] cursor-pointer ' +
  'tablet:min-w-11 tablet:min-h-11 teacher:bg-[#3b2e50] teacher:text-[#d7c3f7]'
const messageNoteStyle = 'block text-[11px] text-lavender mt-[3px] mb-1.5 mx-0 ' + 'teacher:text-[#d3bafa]'

export function Assistant({
  chat,
  displayRole,
  personal,
  onClose,
  width,
  setWidth,
}: {
  chat: ReturnType<typeof useChat>
  displayRole: Role
  personal: boolean
  width: number
  setWidth: (value: number) => void
  onClose: () => void
}) {
  const { messages, question, setQuestion, busy, error, send, conversations, open, remove } = chat
  const [showHistory, setShowHistory] = useState(false)
  const [search, setSearch] = useState('')
  const [edit, setEdit] = useState<{ index: number; text: string } | null>(null)
  const composing = useRef(false)
  const query = search.trim().toLowerCase()
  const results = showHistory
    ? conversations.filter((c) => c.messages.some((m) => m.text.toLowerCase().includes(query)))
    : []
  function start(id = '') {
    setEdit(null)
    open(id)
    setShowHistory(false)
    setSearch('')
  }
  const resize = (value: number) =>
    setWidth(Math.round(Math.max(300, Math.min(680, window.innerWidth * 0.46, value))))
  const end = useRef<HTMLDivElement>(null)
  const [keyboardCompact, setKeyboardCompact] = useState(false)
  const panel = useRef<HTMLElement>(null)
  // iOS Safari's software keyboard changes the visual viewport. Track it so
  // the composer stays within the visible screen instead of behind the keyboard.
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const sync = () => {
      panel.current?.style.setProperty('--assistant-visual-height', viewport.height + 'px')
      panel.current?.style.setProperty('--assistant-visual-top', viewport.offsetTop + 'px')
      setKeyboardCompact(viewport.height < 500)
    }
    sync()
    viewport.addEventListener('resize', sync)
    viewport.addEventListener('scroll', sync)
    return () => {
      viewport.removeEventListener('resize', sync)
      viewport.removeEventListener('scroll', sync)
    }
  }, [])
  const eligible = displayRole === 'teacher' || personal
  const name = displayRole === 'teacher' ? 'AI 教學助理' : 'AI 學習助理'
  useEffect(() => {
    const list = end.current?.parentElement
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
  }, [messages, busy, showHistory])
  const prompts =
    displayRole === 'teacher' && personal
      ? ['這位學生有哪些學習弱點？', '如何提供個別教學建議？', '請分析這位學生的錯誤與進步情況。']
      : displayRole === 'student'
        ? ['我接下來該先練哪一題？', '有哪些常見錯誤需要修正？', '如何改善我的學習習慣？']
        : ['哪些學生需要關注？', '哪些題目需要加強教學？', '請分析班級學習分群。']
  return (
    <aside
      ref={panel}
      className={
        'print:hidden! desktop:top-(--nav-height) desktop:w-(--panel) desktop:p-5 screen:shadow-[-4px_0_16px_#25134508] fixed right-0 top-0 bottom-0 w-[min(400px,100vw)] z-40 bg-white ' +
        'shadow-[-12px_0_40px_#33284a24] border-l border-[#e8e4ed] flex flex-col p-4 box-border ' +
        'tablet:z-70 tablet:w-[min(480px,100%)] tablet:max-w-full tablet:top-[calc(var(--assistant-visual-top,0px)+var(--nav-height))] ' +
        'tablet:right-0 tablet:bottom-auto tablet:h-[calc(var(--assistant-visual-height,100dvh)-var(--nav-height))] ' +
        'tablet:max-h-[var(--assistant-visual-height,100dvh)] tablet:p-3.5 ' +
        'tablet:pt-[max(14px,env(safe-area-inset-top))] tablet:pb-[max(10px,env(safe-area-inset-bottom))] ' +
        'tablet:pr-[max(14px,env(safe-area-inset-right))] tablet:pl-[max(14px,env(safe-area-inset-left))] ' +
        'tablet:overflow-hidden tablet:overscroll-contain ' +
        'phone:border-l-0 teacher:bg-[#211b2f] teacher:border-[#4a3b5e] teacher:text-[#f1eafa] '
      }
      aria-label={name}
    >
      <div
        className={
          'screen:absolute screen:inset-y-0 screen:-left-[5px] screen:w-2.5 screen:cursor-col-resize screen:touch-none screen:select-none tablet:hidden ' +
          'screen:[&:is(:hover,:active,:focus-visible)]:bg-[linear-gradient(90deg,transparent_35%,#aa8bd8_35%_65%,transparent_65%)] ' +
          'desktop:before:absolute desktop:before:top-[46%] desktop:before:left-[3px] desktop:before:w-1 desktop:before:h-9.5 desktop:before:rounded-md desktop:before:bg-[#a18ac488]'
        }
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
      <header
        className={
          assistantRowStyle +
          ' pt-[5px] pb-4 px-0 tablet:shrink-0 ' +
          (keyboardCompact ? 'tablet:pb-1' : 'tablet:pb-3')
        }
      >
        <b className="text-sm whitespace-nowrap">{showHistory ? '歷史紀錄' : name}</b>
        <div className="flex gap-1">
          <button
            className={assistantButtonStyle}
            aria-pressed={showHistory}
            aria-label={showHistory ? '返回對話' : '歷史紀錄'}
            title={showHistory ? '返回對話' : '歷史紀錄'}
            onClick={() => {
              setShowHistory(!showHistory)
              setEdit(null)
              setSearch('')
            }}
          >
            {showHistory ? <MessageSquareText size={17} /> : <History size={17} />}
          </button>
          <button
            className={assistantButtonStyle}
            aria-label="建立新對話"
            title="建立新對話"
            onClick={() => start()}
          >
            <Plus size={18} />
          </button>
          <button className={assistantButtonStyle} aria-label="關閉助理" title="關閉助理" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
      </header>
      {chat.storageError && (
        <p role="alert" className={errorMessageStyle}>
          瀏覽器無法儲存紀錄，重新整理後可能遺失對話。
        </p>
      )}
      {showHistory ? (
        <>
          <input
            type="search"
            aria-label="搜尋對話"
            placeholder="搜尋標題或對話內容"
            className="w-full rounded-lg border border-[#dfd9e9] bg-transparent p-2.5 text-sm teacher:border-[#58456c]"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="flex-1 min-h-0 overflow-auto mt-3">
            {!results.length && (
              <p className={mutedTextStyle}>{query ? '找不到符合的對話' : '尚無歷史紀錄'}</p>
            )}
            {results.map((c) => (
              <div
                key={c.id}
                className={
                  'flex items-center rounded-xl mb-1 p-1 hover:bg-[#9983c421] ' +
                  (c.id === chat.current ? 'bg-[#9983c42b]' : '')
                }
              >
                <button
                  className="flex-1 min-w-0 text-left text-inherit bg-transparent border-0 p-2 cursor-pointer"
                  onClick={() => start(c.id)}
                >
                  <strong className="block truncate text-sm">{c.messages[0].text}</strong>
                  <small className="block opacity-70 mt-1">
                    {new Date(c.updated).toLocaleString('zh-TW')}
                  </small>
                </button>
                <button
                  className={assistantButtonStyle}
                  title="刪除紀錄"
                  aria-label={'刪除紀錄 ' + c.messages[0].text}
                  onClick={() => {
                    if (window.confirm('確定刪除此筆對話紀錄？')) remove(c.id)
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="screen:scrollbar-thin screen:overscroll-contain flex-1 overflow-auto py-3 min-h-0 tablet:overscroll-contain tablet:[-webkit-overflow-scrolling:touch]">
            {!messages.length && (
              <div className="my-5 mx-0 text-[13px] text-[#736c7f] phone:my-2.5 phone:mx-0 teacher:text-[#c3b2d6]">
                <h3 className="text-[16px] text-[#31273e] phone:my-2 phone:mx-0 teacher:text-[#eadcfb]">
                  想了解哪些學習情況？
                </h3>
                <p>
                  {eligible ? '我可以依目前的課程、學習紀錄和分析結果提供建議。' : '請先選擇課程與學生。'}
                </p>
              </div>
            )}
            {messages.map((m, i) =>
              edit?.index === i ? (
                <div key={i} className="my-3 rounded-2xl bg-[#f5f3f8] p-3 teacher:bg-[#30263f]">
                  <textarea
                    autoFocus
                    aria-label="編輯訊息"
                    className="block w-full resize-y bg-transparent text-inherit text-sm leading-relaxed border-0 outline-none tablet:text-base"
                    rows={Math.min(8, Math.max(3, edit.text.split('\n').length))}
                    maxLength={800}
                    value={edit.text}
                    onChange={(e) => setEdit({ index: i, text: e.target.value })}
                  />
                  <small className="block text-xs opacity-75 my-2">
                    Enter 換行。送出後會取代這則訊息及後續對話。
                  </small>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEdit(null)}
                      className="cursor-pointer rounded-full border border-[#9983c470] bg-transparent text-inherit text-sm px-4 py-2"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={busy || !eligible || !edit.text.trim()}
                      className="cursor-pointer rounded-full border-0 bg-lavender text-white text-sm px-4 py-2 disabled:opacity-40"
                      onClick={() => {
                        send(edit.text, i)
                        setEdit(null)
                      }}
                    >
                      送出
                    </button>
                  </div>
                </div>
              ) : (
                <article
                  key={i}
                  className={
                    'py-3 px-3.5 rounded-[14px] my-2.5 mx-0 max-w-[95%] w-fit ' +
                    (m.kind === 'user'
                      ? 'ml-auto flex items-start gap-2 bg-lavender text-white teacher:bg-[#6a528f]'
                      : 'bg-[#f5f3f8] text-[#322b3d] teacher:bg-[#30263f] teacher:text-[#f1eafa]')
                  }
                >
                  {m.kind === 'assistant' && (
                    <small className={messageNoteStyle}>{m.ai ? name : '資料規則建議'}</small>
                  )}

                  {m.kind === 'assistant' ? (
                    <div
                      className="
      text-[13px] leading-[1.85] wrap-anywhere min-w-0
      [&_p]:my-2
      [&_h1]:text-[18px] [&_h1]:font-bold [&_h1]:mt-4 [&_h1]:mb-2
      [&_h2]:text-[16px] [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-2
      [&_h3]:text-[14px] [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-2
      [&_strong]:font-bold
      [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2
      [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-2
      [&_li]:my-1.5
      [&_li>p]:my-1
      [&_blockquote]:border-l-2 [&_blockquote]:border-current
      [&_blockquote]:pl-3 [&_blockquote]:my-3
      [&_hr]:my-4 [&_hr]:opacity-20
      [&_code]:bg-black/10 [&_code]:rounded
      [&_code]:px-1 [&_code]:text-[12px]
      [&_pre]:bg-black/10 [&_pre]:rounded-lg
      [&_pre]:p-3 [&_pre]:overflow-x-auto [&_pre]:my-3
      [&_pre_code]:bg-transparent [&_pre_code]:p-0
      [&_table]:w-full [&_table]:border-collapse
      [&_th]:border [&_th]:border-current/20
      [&_th]:p-2 [&_th]:text-left [&_th]:bg-black/5
      [&_td]:border [&_td]:border-current/20 [&_td]:p-2
      [&_a]:underline [&_a]:underline-offset-2
    "
                    >
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        skipHtml
                        disallowedElements={['img']}
                        components={{
                          table: ({ children }) => (
                            <div className="overflow-x-auto my-3 max-w-full">
                              <table>{children}</table>
                            </div>
                          ),
                        }}
                      >
                        {m.text}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    <>
                      <p className="min-w-0 text-[13px] m-0 whitespace-pre-wrap leading-[1.75] wrap-anywhere">
                        {m.text}
                      </p>
                      <button
                        type="button"
                        aria-label="編輯訊息"
                        title="編輯訊息"
                        className="shrink-0 grid place-items-center p-1 rounded-md border-0 bg-transparent text-white cursor-pointer hover:bg-white/20 disabled:opacity-40"
                        disabled={busy || !!edit || !eligible}
                        onClick={() => setEdit({ index: i, text: m.text })}
                      >
                        <Pencil size={15} />
                      </button>
                    </>
                  )}

                  {m.tools?.length ? (
                    <small className={messageNoteStyle}>查詢分析工具：{m.tools.join('、')}</small>
                  ) : null}
                </article>
              ),
            )}
            {busy && <p className={mutedTextStyle}>正在查詢與分析資料…</p>}
            {error && <p className={errorMessageStyle}>{error}</p>}
            <div ref={end} />
          </div>
          <div
            className={
              'border-t border-[#eee9f3] pt-2.5 tablet:shrink-0 teacher:border-[#4a3b5e] ' +
              (keyboardCompact ? 'tablet:pt-[5px]' : '')
            }
          >
            {!messages.length && (
              <div
                className={
                  'grid gap-[5px] mb-2.5 short-screen:hidden tablet:overflow-x-auto tablet:gap-[7px] tablet:max-w-full tablet:pb-1 ' +
                  (keyboardCompact ? 'tablet:hidden' : 'tablet:flex')
                }
              >
                {prompts.map((p) => (
                  <button
                    className={
                      'tablet:flex-none tablet:max-w-[230px] tablet:whitespace-normal tablet:leading-[1.4] tablet:min-h-9.5 screen:hover:bg-[#9983c42b] bg-[#f7f5fa] border-0 rounded-lg text-left py-[9px] px-2.5 text-[#6e5a96] text-[12px] ' +
                      'cursor-pointer disabled:opacity-50 teacher:bg-[#382a49] teacher:text-[#d9c5f8]'
                    }
                    disabled={busy || !eligible}
                    key={p}
                    onClick={() => send(p)}
                  >
                    {p}{' '}
                    <span className="float-right tablet:float-none tablet:ml-[3px]">
                      <ArrowRight size={15} />
                    </span>
                  </button>
                ))}
              </div>
            )}
            {!edit && (
              <form
                className="flex items-end gap-1.5 border border-[#dfd9e9] rounded-xl p-2 teacher:bg-[#30263f] teacher:border-[#58456c]"
                onSubmit={(e) => {
                  e.preventDefault()
                  send(question)
                }}
              >
                <textarea
                  className={
                    'flex-1 resize-none border-0 outline-none font-[family-name:inherit] text-[13px] min-w-0 ' +
                    'tablet:text-[16px] tablet:max-w-full tablet:max-h-22.5 tablet:leading-[1.4] ' +
                    'teacher:bg-transparent teacher:text-[#f2eafa]'
                  }
                  rows={2}
                  maxLength={800}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onCompositionStart={() => {
                    composing.current = true
                  }}
                  onCompositionEnd={() => {
                    composing.current = false
                  }}
                  onBlur={() => {
                    composing.current = false
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.shiftKey) return
                    // Some IMEs report keyCode 229 after compositionend on the confirming Enter.
                    if (composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)
                      return
                    e.preventDefault()
                    if (!e.repeat && eligible && !busy && question.trim())
                      e.currentTarget.form?.requestSubmit()
                  }}
                  placeholder="輸入學習分析問題…（Enter + Shift 換行）"
                  disabled={!eligible}
                />
                <button
                  className={
                    'screen:grid screen:place-items-center screen:p-0 bg-lavender text-white border-0 rounded-lg w-8 h-8 text-[18px] cursor-pointer ' +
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
            )}
            <small
              className={
                'block short-screen:hidden text-center text-[#938b9e] text-[11px] m-2 tablet:mt-[5px] tablet:mb-0 tablet:mx-0 teacher:text-[#b8a8ce] ' +
                (keyboardCompact ? 'tablet:hidden' : '')
              }
            >
              AI 回覆供學習與教學參考
            </small>
          </div>
        </>
      )}
    </aside>
  )
}
