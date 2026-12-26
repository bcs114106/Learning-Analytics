import {useEffect,useId,useRef} from 'react'
export type RecommendedProblem={unit_id:number;pid:number;problem_name?:string;chapter?:string;excerpt?:string;pass_rate?:number|null;assessed?:number;reason?:string;attempts?:number;failures?:number}
type Part={title:string;kind:'text'|'example';body:string}
type Block={kind:'paragraph'|'number';text:string}
const headings=/(範例\s*輸入|範例\s*輸出|輸入\s*範例|輸出\s*範例|Sample\s+Input|Sample\s+Output|Example\s+Input|Example\s+Output|輸入格式|輸出格式|測試範例|注意事項|注意\s*[:：]|附註\s*[:：]|提示\s*[:：])/gi
// Existing cache stores whitespace-normalized text. Restore readable sections
// from recognizable labels only; retain original content as a separate view.
export function formatQuestion(excerpt:string):Part[]{
 const body=excerpt.trim().replace(/^\s*={3,}\s*([^=]+?)\s*={3,}\s*/,'').trim()
 if(!body)return []
 const matches=[...body.matchAll(headings)]
 const sections:Part[]=[]
 if(!matches.length)return [{title:'題目敘述',kind:'text',body}]
 if(matches[0].index!>0){const start=body.slice(0,matches[0].index).trim();if(start)sections.push({title:'題目敘述',kind:'text',body:start})}
 matches.forEach((m,i)=>{
  const end=i+1<matches.length?matches[i+1].index!:body.length
  const title=m[0].trim().replace(/[:：]$/,'')
  const content=body.slice(m.index!+m[0].length,end).replace(/^\s*[:：]\s*/,'').trim()
  sections.push({title,kind:/範例|sample|example/i.test(title)?'example':'text',body:content})
 })
 return sections
}
export function splitQuestionParagraphs(body:string):Block[]{
 // Break numbered requirements and known heading-like phrases, never execute HTML.
 const withBreaks=body.replace(/\s*(?=(?:[（(][0-9]{1,2}[)）]|[（(][a-zA-Z][)）])\s*)/g,'\n')
   .replace(/(?<=[。；;])\s*(?=[^\s])/g,'\n').replace(/\s+(?=(?:[\w$]+\s*)?擁有公開(?:的)?(?:Constructor|method)\b)/gi,'\n')
 return withBreaks.split(/\n+/).map(text=>text.trim()).filter(Boolean).map(text=>({kind:/^[（(](?:[0-9]{1,2}|[a-zA-Z])[)）]/.test(text)?'number':'paragraph',text}))
}
export function ProblemReader({problem,onClose}:{problem:RecommendedProblem;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),titleId=useId()
 const raw=problem.excerpt??''
 const sections=formatQuestion(raw)
 useEffect(()=>{
  const el=ref.current,previous=document.activeElement as HTMLElement|null
  if(!el)return
  const overflow=document.body.style.overflow
  if(!el.open)el.showModal()
  document.body.style.overflow='hidden'
  return()=>{if(el.open)el.close();document.body.style.overflow=overflow;previous?.focus()}
 },[])
 return <dialog ref={ref} className="problem-dialog" aria-labelledby={titleId} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
  <div className="problem-window">
   <header className="problem-window-header"><div><span className="scope-label">題目 {problem.pid}</span><h2 id={titleId}>{problem.problem_name||'題目 '+problem.pid}</h2><p>{problem.chapter||'章節資料'}</p></div><button className="problem-close" type="button" aria-label="關閉題目內容" onClick={onClose}>×</button></header>
   <div className="problem-window-body">
    {sections.length?sections.map((section,i)=><section className="problem-section" key={i}><h3>{section.title}</h3>{section.kind==='example'?<pre className="problem-example">{section.body||'（此摘錄未包含範例內容）'}</pre>:<div className="problem-paragraphs">{splitQuestionParagraphs(section.body).map((block,j)=><p className={block.kind==='number'?'problem-numbered':''} key={j}>{block.text}</p>)}</div>}</section>):<section className="problem-section"><p>現有資料未提供可顯示的題目敘述。</p></section>}
    {raw&&<details className="problem-original"><summary>查看未重新排版的原始摘錄</summary><p>{raw}</p></details>}
   </div>
   <footer className="problem-window-footer"><small>既有資料摘錄最多 1,200 字，原始換行已被合併；依可辨識標記重新排版，內容可能未完整收錄。</small><button type="button" className="outline-button" onClick={onClose}>關閉</button></footer>
  </div>
 </dialog>
}
