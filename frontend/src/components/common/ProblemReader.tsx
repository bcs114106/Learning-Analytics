import {X} from 'lucide-react'
import { scopeBadgeStyle, outlineButtonStyle } from '@/components/common/styles'
import { useEffect, useId, useRef } from 'react'

const problemTextStyle = 'text-[14px] leading-[1.8] m-0 whitespace-pre-wrap wrap-anywhere'

export type RecommendedProblem = {
  unit_id: number
  pid: number
  problem_name?: string
  chapter?: string
  excerpt?: string
  pass_rate?: number | null
  assessed?: number
  reason?: string
  attempts?: number
  failures?: number
}
type Part = { title: string; kind: 'text' | 'example'; body: string }
type Block = { kind: 'paragraph' | 'number'; text: string }
const headings =
  /(範例\s*輸入|範例\s*輸出|輸入\s*範例|輸出\s*範例|Sample\s+Input|Sample\s+Output|Example\s+Input|Example\s+Output|輸入格式|輸出格式|測試範例|注意事項|注意\s*[:：]|附註\s*[:：]|提示\s*[:：])/gi
// Existing cache stores whitespace-normalized text. Restore readable sections
// from recognizable labels only; retain original content as a separate view.
function formatQuestion(excerpt: string): Part[] {
  const body = excerpt
    .trim()
    .replace(/^\s*={3,}\s*([^=]+?)\s*={3,}\s*/, '')
    .trim()
  if (!body) return []
  const matches = [...body.matchAll(headings)]
  const sections: Part[] = []
  if (!matches.length) return [{ title: '題目敘述', kind: 'text', body }]
  if (matches[0].index! > 0) {
    const start = body.slice(0, matches[0].index).trim()
    if (start) sections.push({ title: '題目敘述', kind: 'text', body: start })
  }
  matches.forEach((m, i) => {
    const end = i + 1 < matches.length ? matches[i + 1].index! : body.length
    const title = m[0].trim().replace(/[:：]$/, '')
    const content = body
      .slice(m.index! + m[0].length, end)
      .replace(/^\s*[:：]\s*/, '')
      .trim()
    sections.push({ title, kind: /範例|sample|example/i.test(title) ? 'example' : 'text', body: content })
  })
  return sections
}
function splitQuestionParagraphs(body: string): Block[] {
  // Break numbered requirements and known heading-like phrases, never execute HTML.
  const withBreaks = body
    .replace(/\s*(?=(?:[（(][0-9]{1,2}[)）]|[（(][a-zA-Z][)）])\s*)/g, '\n')
    .replace(/(?<=[。；;])\s*(?=[^\s])/g, '\n')
    .replace(/\s+(?=(?:[\w$]+\s*)?擁有公開(?:的)?(?:Constructor|method)\b)/gi, '\n')
  return withBreaks
    .split(/\n+/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ kind: /^[（(](?:[0-9]{1,2}|[a-zA-Z])[)）]/.test(text) ? 'number' : 'paragraph', text }))
}
export function ProblemReader({ problem, onClose }: { problem: RecommendedProblem; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null),
    titleId = useId()
  const raw = problem.excerpt ?? ''
  const sections = formatQuestion(raw)
  useEffect(() => {
    const el = ref.current,
      previous = document.activeElement as HTMLElement | null
    if (!el) return
    const overflow = document.body.style.overflow
    if (!el.open) el.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      if (el.open) el.close()
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={
        'problem-dialog w-[min(850px,calc(100vw_-_40px))] max-w-none max-h-[min(88dvh,850px)] p-0 ' +
        '[border:1px_solid_#e1d7ed] rounded-[17px] bg-white text-[#2c2640] ' +
        '[box-shadow:0_22px_80px_#1b132d55] overflow-hidden ' +
        'teacher:bg-[#292235] teacher:text-[#f3edf9] teacher:border-[#58486c] ' +
        'small:w-[calc(100vw_-_20px)] small:max-h-[94dvh] small:rounded-[12px]'
      }
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="problem-window flex flex-col max-h-[min(88dvh,850px)] min-h-0 small:max-h-[94dvh]">
        <header
          className={
            'problem-window-header flex justify-between items-start pt-5 pb-[15px] px-6 gap-3.5 ' +
            '[border-bottom:1px_solid_#eae5f0] bg-[#faf7fe] shrink-0 ' +
            'teacher:bg-[#332940] teacher:border-[#4d405d] small:py-3 small:px-3.5'
          }
        >
          <div>
            <span className={`scope-label ${scopeBadgeStyle}`}>題目 {problem.pid}</span>
            <h2 className="text-[22px] mt-2 leading-[1.35] wrap-anywhere small:text-[18px]" id={titleId}>
              {problem.problem_name || '題目 ' + problem.pid}
            </h2>
            <p className="text-[#83728f] text-[12px] mt-[5px] mb-0 mx-0 teacher:text-[#c7bbd5]">
              {problem.chapter || '章節資料'}
            </p>
          </div>
          <button
            className={
              'problem-close [border:1px_solid_#e5dced] grid place-items-center w-8.5 h-8.5 shrink-0 text-[24px] ' +
              'bg-white text-[#70558b] rounded-[9px] teacher:bg-[#40334f] teacher:border-[#655478] ' +
              'teacher:text-[#f1e6ff] small:w-11 small:h-11'
            }
            type="button"
            aria-label="關閉題目內容"
            onClick={onClose}
          >
            <X size={18}/>
          </button>
        </header>
        <div className="problem-window-body overflow-auto overscroll-contain pt-4.5 pb-6 px-6 min-h-0 small:py-3 small:px-3.5">
          {sections.length ? (
            sections.map((section, i) => (
              <section className="problem-section mt-0 mb-[17px] mx-0 min-w-0" key={i}>
                <h3 className="text-[14px] text-[#73569b] mt-0 mb-2.5 mx-0 pl-[9px] [border-left:3px_solid_#ae91d5] teacher:text-[#d3bbf8]">
                  {section.title}
                </h3>
                {section.kind === 'example' ? (
                  <pre
                    className={
                      'problem-example bg-[#f4f0f9] text-[#493960] [border:1px_solid_#e6dff0] py-3 px-3.5 rounded-[8px] ' +
                      '[font:13px/1.7_ui-monospace,Consolas,monospace] whitespace-pre-wrap wrap-anywhere m-0 ' +
                      'teacher:bg-[#211a2f] teacher:text-[#e4d6fa] teacher:border-[#544368]'
                    }
                  >
                    {section.body || '（此摘錄未包含範例內容）'}
                  </pre>
                ) : (
                  <div className="problem-paragraphs grid gap-2">
                    {splitQuestionParagraphs(section.body).map((block, j) => (
                      <p
                        className={
                          problemTextStyle + ' ' + (block.kind === 'number' ? 'problem-numbered' : '')
                        }
                        key={j}
                      >
                        {block.text}
                      </p>
                    ))}
                  </div>
                )}
              </section>
            ))
          ) : (
            <section className="problem-section mt-0 mb-[17px] mx-0 min-w-0">
              <p className={problemTextStyle}>現有資料未提供可顯示的題目敘述。</p>
            </section>
          )}
          {raw && (
            <details className="problem-original [border:1px_solid_#e8e1f0] rounded-[8px] p-2.5 mt-2.5 teacher:border-[#554363]">
              <summary className="cursor-pointer text-[#725c98] text-[12px] font-[650] teacher:text-[#d3bbf8]">
                查看未重新排版的原始摘錄
              </summary>
              <p className="text-[14px] leading-[1.8] m-0 whitespace-pre-wrap wrap-anywhere mt-2.5">{raw}</p>
            </details>
          )}
        </div>
        <footer
          className={
            'problem-window-footer flex justify-between items-center gap-3 py-3 px-6 ' +
            '[border-top:1px_solid_#eae5f0] bg-[#faf7fe] shrink-0 ' +
            'teacher:bg-[#332940] teacher:border-[#4d405d] small:py-3 small:px-3.5'
          }
        >
          <small className="text-[11px] leading-[1.5] text-[#766a84] teacher:text-[#c7bbd5] small:text-[10px]">
            既有資料摘錄最多 1,200 字，原始換行已被合併；依可辨識標記重新排版，內容可能未完整收錄。
          </small>
          <button type="button" className={`outline-button ${outlineButtonStyle}`} onClick={onClose}>
            關閉
          </button>
        </footer>
      </div>
    </dialog>
  )
}
