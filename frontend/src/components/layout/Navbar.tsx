import { drawerButtonStyle, primaryButtonStyle } from '@/components/common/styles'
import { PanelLeft, Sun, Moon, MessageSquareText } from 'lucide-react'
import { useRole } from '@/context/useRole'
import type { RefObject, Dispatch, SetStateAction } from 'react'
import type { Role } from '@/types/user'

const iconStyle =
  'screen:size-9 screen:bg-transparent screen:border-0 screen:rounded-[9px] screen:text-inherit screen:shrink-0 screen:hover:bg-[#9983c427]'

const roleButtonBase =
  'border-0 rounded-lg py-[9px] px-[21px] text-[14px] font-[650] transition-[background,color] duration-150 ease-[ease] ' +
  'tablet:py-2 tablet:px-3.5 tablet:min-h-[41px] tablet:whitespace-nowrap phone:text-[13px] phone:min-w-0 ' +
  'desktop:py-1.5 desktop:px-[15px] desktop:text-[13px] handset:px-2 handset:min-h-8.5 '

function roleButtonStyle(active: boolean) {
  return (
    roleButtonBase +
    (active
      ? 'bg-[#7962a7] text-white shadow-[0_2px_6px_#66528b30] teacher:bg-[#c3aeed] teacher:text-[#2e2340] teacher:shadow-[0_2px_7px_#100b2133] teacher:font-[750]'
      : 'bg-transparent text-[#777080] hover:bg-[#e9e2f3] teacher:text-[#c5b9d8] teacher:hover:bg-[#3b2f50] teacher:hover:text-[#f6f1ff]')
  )
}

export function Navbar({
  menuOpen,
  dark,
  toggleTheme,
  assistantOpen,
  collapsed,
  setCollapsed,
  menuButton,
  setMenuOpen,
  setAssistantOpen,
  switchRole,
}: {
  dark: boolean
  toggleTheme: () => void
  assistantOpen: boolean
  collapsed: boolean
  setCollapsed: (v: boolean) => void
  menuOpen: boolean
  menuButton: RefObject<HTMLButtonElement | null>
  setMenuOpen: Dispatch<SetStateAction<boolean>>
  setAssistantOpen: Dispatch<SetStateAction<boolean>>
  switchRole: (role: Role) => void
}) {
  const { role, canPreview } = useRole()
  return (
    <header
      className={
        'print:hidden! screen:fixed screen:inset-x-0 screen:top-0 desktop:left-(--rail) screen:z-50 screen:h-(--nav-height) ' +
        'screen:flex screen:gap-2 notebook:px-3 tablet:px-3 tablet:z-66 bg-white border-b border-[#eeebf3] items-center justify-between px-5.5 ' +
        'tablet:shadow-[0_3px_12px_#3c30500a] teacher:bg-night-header teacher:border-[#3b304c] teacher:shadow-none'
      }
    >
      <div className="flex min-w-0 items-center gap-3 tablet:flex-auto tablet:gap-2.5 phone:w-full phone:gap-[9px]">
        <button
          className={iconStyle + ' tablet:hidden'}
          aria-label={collapsed ? '展開側邊欄' : '收合側邊欄'}
          aria-expanded={!collapsed}
          aria-controls="main-sidebar"
          onClick={() => setCollapsed(!collapsed)}
        >
          <PanelLeft size={19} />
        </button>
        <button
          type="button"
          ref={menuButton}
          className={drawerButtonStyle + ' hidden tablet:border tablet:border-[#e9e3f1] tablet:text-[22px]'}
          aria-label="開啟功能選單"
          aria-expanded={menuOpen}
          aria-controls="main-sidebar"
          onClick={() => {
            setAssistantOpen(false)
            setMenuOpen((v) => !v)
          }}
        >
          <PanelLeft size={20} />
        </button>
        <div
          className={
            'tablet:truncate handset:hidden font-bold text-[16px] text-[#343047] min-w-0 wrap-anywhere ' +
            'compact:text-[14px] tablet:text-[15px] tablet:leading-[1.45] tablet:tracking-[-0.02em] ' +
            'phone:text-[14px] teacher:text-[#f1eafa] desktop:text-[14px]'
          }
        >
          AI 智慧程式設計學習分析系統
        </div>
      </div>
      <div className="flex items-center justify-end gap-3 tablet:gap-2 screen:shrink-0 notebook:gap-1.5 handset:gap-[5px]">
        <button
          className={iconStyle}
          onClick={toggleTheme}
          aria-label={dark ? '切換亮色模式' : '切換深色模式'}
          title={dark ? '切換亮色模式' : '切換深色模式'}
        >
          {dark ? <Sun size={19} /> : <Moon size={19} />}
        </button>
        <button
          aria-expanded={assistantOpen}
          aria-label={role === 'student' ? 'AI 學習助理' : 'AI 教學助理'}
          className={
            primaryButtonStyle +
            ' screen:inline-flex screen:gap-[7px] screen:items-center screen:justify-center handset:w-9.5 handset:min-h-9.5 ' +
            (assistantOpen ? 'screen:shadow-[0_0_0_3px_#ac96d74d] ' : '') +
            'compact:text-[11px] compact:p-2 tablet:whitespace-nowrap tablet:py-2.5 tablet:px-3 ' +
            'tablet:text-[13px] tablet:shrink-0 phone:w-full phone:text-[12px] phone:py-2 phone:px-[5px] ' +
            'desktop:py-[7px] desktop:px-3 desktop:text-[12px]'
          }
          onClick={() => {
            setMenuOpen(false)
            setAssistantOpen((v) => !v)
          }}
        >
          <MessageSquareText size={16} />
          <span className="handset:hidden">
            {assistantOpen ? '助理已開啟' : role === 'student' ? 'AI 學習助理' : 'AI 教學助理'}
          </span>
        </button>
        <div
          className={
            'flex gap-[3px] items-center border border-[#ebe6f3] bg-[#f5f2f9] p-1 rounded-xl ' +
            'shrink-0 tablet:p-[3px] tablet:gap-[3px] phone:grid-cols-2 phone:min-w-0 ' +
            'teacher:bg-[#2d253e] teacher:border-[#4b3b62]'
          }
          aria-label="身分切換"
        >
          <button
            disabled={!canPreview}
            title={canPreview ? '切換至學生端' : '請先選取學生'}
            aria-pressed={role === 'student'}
            className={roleButtonStyle(role === 'student')}
            onClick={() => switchRole('student')}
          >
            學生端
          </button>
          <button
            aria-pressed={role === 'teacher'}
            className={roleButtonStyle(role === 'teacher')}
            onClick={() => switchRole('teacher')}
          >
            教師端
          </button>
        </div>
      </div>
    </header>
  )
}
