import { PanelLeft, Sun, Moon, MessageSquareText } from 'lucide-react'
import { useRole } from '@/context/useRole'
import type { RefObject, Dispatch, SetStateAction } from 'react'
import type { Role } from '@/types/user'

const roleButtonStyle =
  '[border:0] bg-transparent rounded-[8px] text-[#777080] py-[9px] px-[21px] text-[14px] font-[650] ' +
  '[transition:background_0.15s,color_0.15s] [&.active]:bg-[#7962a7] [&.active]:text-white ' +
  '[&.active]:[box-shadow:0_2px_6px_#66528b30] tablet:py-2 tablet:px-3.5 tablet:min-h-[41px] ' +
  'tablet:whitespace-nowrap phone:text-[13px] phone:py-2 phone:px-[3px] phone:min-w-0 ' +
  'teacher:text-[#c5b9d8] teacher:[&.active]:bg-[#c3aeed] teacher:[&.active]:text-[#2e2340] ' +
  'teacher:[&.active]:[box-shadow:0_2px_7px_#100b2133] teacher:[&.active]:font-[750] ' +
  'desktop:py-1.5 desktop:px-[15px] desktop:text-[13px]'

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
        'topbar bg-white [border-bottom:1px_solid_#eeebf3] items-center justify-between px-5.5 ' +
        'tablet:[box-shadow:0_3px_12px_#3c30500a] teacher:bg-night-header teacher:border-[#3b304c] teacher:[box-shadow:none]'
      }
    >
      <div className="topbar-brand flex min-w-0 items-center gap-[12px] tablet:flex-auto tablet:gap-[10px] phone:w-full phone:gap-[9px]">
        <button
          className="nav-icon tablet:hidden"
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
          className={
            'mobile-menu-toggle hidden tablet:inline-flex tablet:items-center tablet:justify-center tablet:w-11 ' +
            'tablet:h-11 tablet:min-w-11 tablet:shrink-0 tablet:[border:1px_solid_#e9e3f1] tablet:bg-[#f5f1fa] ' +
            'tablet:text-[#715998] tablet:rounded-[11px] tablet:text-[22px] tablet:leading-none ' +
            'tablet:cursor-pointer teacher:bg-[#372a4b] teacher:text-[#dbc3ff] teacher:border-[#56436b]'
          }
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
            'topbar-title font-bold text-[16px] text-[#343047] min-w-0 wrap-anywhere ' +
            'compact:text-[14px] tablet:text-[15px] tablet:leading-[1.45] tablet:tracking-[-0.02em] ' +
            'phone:text-[14px] teacher:text-[#f1eafa] desktop:text-[14px]'
          }
        >
          AI 智慧程式設計學習分析系統
        </div>
      </div>
      <div className={'header-actions flex items-center justify-end gap-3 tablet:gap-2'}>
        <button
          className="nav-icon"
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
            'assistant-toggle bg-lavender text-white [border:0] rounded-[10px] py-[11px] px-3.5 ' +
            '[font-family:inherit] text-[13px] cursor-pointer ' +
            'hover:bg-[#66518f] disabled:opacity-50 disabled:[cursor:default] ' +
            'compact:text-[11px] compact:p-2 tablet:min-h-11 tablet:whitespace-nowrap tablet:py-2.5 tablet:px-3 ' +
            'tablet:text-[13px] tablet:shrink-0 phone:w-full phone:text-[12px] phone:py-2 phone:px-[5px] ' +
            'teacher:bg-[#765aa9] teacher:text-white teacher:hover:bg-[#a48ad7] teacher:hover:text-[#20182e] ' +
            'desktop:py-[7px] desktop:px-3 desktop:text-[12px]'
          }
          onClick={() => {
            setMenuOpen(false)
            setAssistantOpen((v) => !v)
          }}
        >
          <MessageSquareText size={16} />
          <span>{assistantOpen ? '助理已開啟' : role === 'student' ? 'AI 學習助理' : 'AI 教學助理'}</span>
        </button>
        <div
          className={
            'role-control flex gap-[3px] items-center [border:1px_solid_#ebe6f3] bg-[#f5f2f9] p-1 rounded-[12px] ' +
            'shrink-0 tablet:p-[3px] tablet:gap-[3px] phone:w-full phone:grid phone:grid-cols-2 phone:min-w-0 ' +
            'teacher:bg-[#2d253e] teacher:border-[#4b3b62]'
          }
          aria-label="身分切換"
        >
          <button
            disabled={!canPreview}
            title={canPreview ? '切換至學生端' : '請先選取學生'}
            aria-pressed={role === 'student'}
            className={roleButtonStyle + ' ' + (role === 'student' ? 'active' : '')}
            onClick={() => switchRole('student')}
          >
            學生端
          </button>
          <button
            aria-pressed={role === 'teacher'}
            className={roleButtonStyle + ' ' + (role === 'teacher' ? 'active' : '')}
            onClick={() => switchRole('teacher')}
          >
            教師端
          </button>
        </div>
      </div>
    </header>
  )
}
