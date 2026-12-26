import {useEffect,useRef,useState} from 'react'
import {getContext,type Scope} from './api'
import {askAssistant} from './assistantService'
type Message={kind:'user'|'assistant';text:string;ai?:boolean;tools?:string[]}
export function Assistant({scope,viewerRole,page,title,onClose}:{scope:Scope;viewerRole?:Scope['role'];page:string;title:string;onClose:()=>void}){
 const [messages,setMessages]=useState<Message[]>([]),[question,setQuestion]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const end=useRef<HTMLDivElement>(null),serial=useRef(0)
 const panel=useRef<HTMLElement>(null)
 // iOS Safari's software keyboard changes the visual viewport. Track it so
 // the composer stays within the visible screen instead of behind the keyboard.
 useEffect(()=>{
   const viewport=window.visualViewport
   if(!viewport)return
   const sync=()=>{
     panel.current?.style.setProperty('--assistant-visual-height',viewport.height+'px')
     panel.current?.style.setProperty('--assistant-visual-top',viewport.offsetTop+'px')
     panel.current?.classList.toggle('assistant-keyboard-compact', viewport.height < 500)
   }
   sync()
   viewport.addEventListener('resize',sync)
   viewport.addEventListener('scroll',sync)
   return ()=>{viewport.removeEventListener('resize',sync);viewport.removeEventListener('scroll',sync)}
 },[])
 const eligible=scope.role==='teacher'||!!(scope.courseId&&scope.studentId)
 const displayRole=viewerRole??scope.role
 const name=displayRole==='teacher'?'AI 教學助理':'AI 學習助理'
 useEffect(()=>{serial.current++;setMessages([]);setQuestion('');setBusy(false);setError('')},[scope.role,scope.courseId,scope.studentId,displayRole])
 useEffect(()=>{const list=end.current?.parentElement;if(list)list.scrollTo({top:list.scrollHeight,behavior:'smooth'})},[messages,busy])
 async function send(q:string){
   q=q.trim();if(!q||busy||!eligible)return
   const id=++serial.current;setMessages(m=>[...m,{kind:'user',text:q}]);setQuestion('');setBusy(true);setError('')
   try{const ctx=await getContext(scope);const dataContext=displayRole==='teacher'&&scope.role==='student'?'目前只分析指定學生，請為教師提供個別輔導建議。\n':'';const res=await askAssistant(dataContext+'目前頁面：'+page+'。\n使用者問題：'+q,ctx,displayRole)
    if(id===serial.current)setMessages(m=>[...m,{kind:'assistant',text:res.answer,ai:res.ai,tools:res.tools}])
   }catch(e){if(id===serial.current)setError('分析資料載入失敗，請確認資料已建立後重新詢問。')}
   finally{if(id===serial.current)setBusy(false)}
 }
 const prompts=displayRole==='teacher'&&scope.role==='student'?['這位學生有哪些學習弱點？','如何提供個別教學建議？','請分析這位學生的錯誤與進步情況。']:displayRole==='student'?['我接下來該先練哪一題？','有哪些常見錯誤需要修正？','如何改善我的學習習慣？']:['哪些學生需要關注？','哪些題目需要加強教學？','請分析班級學習分群。']
 return <aside ref={panel} className="assistant-panel" aria-label={name}><header className="assistant-top"><div><span className="ai-spark">✦</span><b>{name}</b></div><div><button aria-label="清除對話" title="清除對話" onClick={()=>{serial.current++;setMessages([]);setBusy(false);setError('')}}>＋</button><button aria-label="關閉助理" title="關閉助理" onClick={onClose}>×</button></div></header><div className="assistant-context"><small>目前分析範圍</small><b>{title}</b><span>{scope.courseId?'課程 '+scope.courseId:'全部 OOP 課程'}{scope.studentId?' · 學生 '+scope.studentId:''}</span></div>
 <div className="assistant-messages">{!messages.length&&<div className="assistant-welcome"><h3>想了解哪些學習情況？</h3><p>{eligible?'我可以依目前的課程、學習紀錄和分析結果提供建議。':'請先選擇課程與學生。'}</p></div>}{messages.map((m,i)=><article key={i} className={'chat-message '+m.kind}>{m.kind==='assistant'&&<small>{m.ai?name:'資料規則建議'}</small>}<p>{m.text}</p>{m.tools?.length? <small>查詢分析工具：{m.tools.join('、')}</small>:null}</article>)}{busy&&<p className="muted">正在查詢與分析資料…</p>}{error&&<p className="notice error">{error}</p>}<div ref={end}/></div>
 <div className="assistant-input"><div className="suggestions">{prompts.map(p=><button disabled={busy||!eligible} key={p} onClick={()=>send(p)}>{p} <span>→</span></button>)}</div><form onSubmit={e=>{e.preventDefault();send(question)}}><textarea rows={2} maxLength={800} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="輸入學習分析問題…" disabled={!eligible}/><button aria-label="送出問題" type="submit" disabled={busy||!question.trim()||!eligible}>↑</button></form><small>AI 回覆供學習與教學參考</small></div></aside>
}
