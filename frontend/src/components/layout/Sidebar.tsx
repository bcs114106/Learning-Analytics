import { MessageSquareText, X, CodeXml } from 'lucide-react'
import { useRole } from '@/context/useRole'
import type { Page, Group } from './navigation'
export function Sidebar({
  menuOpen,
  closeMenu,
  menus,
  activeGroup,
  selectPage,
  openAssistant,
}: {
  menuOpen: boolean
  closeMenu: () => void
  menus: Group[]
  activeGroup: Group
  selectPage: (page: Page) => void
  openAssistant: () => void
}) {
  const { role, courseRequest } = useRole()
  return (
    <>
      {menuOpen && (
        <button
          type="button"
          className={
            'mobile-backdrop hidden tablet:block tablet:fixed tablet:inset-0 tablet:z-55 tablet:[border:0] ' +
            'tablet:rounded-[0] tablet:[background:rgba(34,25,49,0.34)] tablet:p-0 tablet:w-full tablet:h-full ' +
            'tablet:cursor-pointer teacher:[background:rgba(8,5,14,0.61)]'
          }
          aria-label="關閉功能選單"
          onClick={closeMenu}
        />
      )}
      <aside
        id="main-sidebar"
        className={
          'w-[252px] flex-[0_0_252px] bg-white [border-right:1px_solid_#eeebf3] py-7 px-4.5 flex flex-col sticky ' +
          'top-0 h-screen overflow-y-auto [scrollbar-width:thin] ' +
          'laptop:w-[211px] laptop:basis-[211px] compact:static compact:w-full compact:h-auto compact:basis-auto ' +
          'compact:p-[17px] tablet:fixed tablet:[inset:0_auto_0_0] tablet:z-60 tablet:w-[min(310px,86vw)] ' +
          'tablet:h-dvh tablet:max-h-dvh tablet:pt-[max(12px,env(safe-area-inset-top))] ' +
          'tablet:pb-[max(16px,env(safe-area-inset-bottom))] tablet:px-3.5 ' +
          'tablet:pl-[max(14px,env(safe-area-inset-left))] tablet:bg-white tablet:[border-right:1px_solid_#eeeaf4] ' +
          'tablet:[box-shadow:8px_0_36px_#30244124] tablet:overflow-y-auto tablet:overscroll-contain ' +
          'tablet:[transform:translateX(-105%)] tablet:invisible ' +
          'tablet:[transition:transform_0.22s_ease,visibility_0.22s] tablet:flex tablet:flex-col tablet:basis-auto ' +
          'tablet:[&.menu-open]:[transform:translateX(0)] tablet:[&.menu-open]:visible ' +
          'teacher:bg-night-sidebar teacher:border-[#3a3049] teacher:[box-shadow:none] ' +
          'desktop:w-[220px] desktop:basis-[220px] desktop:py-4.5 desktop:px-3 ' +
          'notebook:w-[198px] notebook:basis-[198px] notebook:py-4 notebook:px-[9px]' +
          ' ' +
          ('sidebar' + (menuOpen ? ' menu-open' : ''))
        }
      >
        <div
          className={
            'mobile-drawer-heading hidden tablet:flex tablet:items-center tablet:justify-between tablet:pt-1 ' +
            'tablet:pb-3 tablet:px-[5px] tablet:text-[#4e4168] tablet:text-[14px] ' +
            'teacher:text-[#e4d5f9]'
          }
        >
          <strong>功能選單</strong>
          <button
            type="button"
            className={
              'mobile-drawer-close tablet:inline-flex tablet:items-center tablet:justify-center tablet:w-11 ' +
              'tablet:h-11 tablet:min-w-11 tablet:shrink-0 tablet:[border:0] tablet:bg-[#f5f1fa] tablet:text-[#715998] ' +
              'tablet:rounded-[11px] tablet:text-[25px] tablet:leading-none tablet:cursor-pointer ' +
              'teacher:bg-[#372a4b] teacher:text-[#dbc3ff] teacher:border-[#56436b]'
            }
            onClick={closeMenu}
            aria-label="關閉功能選單"
          >
            <X size={19} />
          </button>
        </div>
        <div
          className={
            'brand flex gap-[11px] items-center py-0 px-[5px] mb-12 ' +
            'compact:mb-[19px] tablet:mt-1 tablet:mb-[23px] tablet:mx-1 tablet:p-0 ' +
            'desktop:mb-7.5 desktop:gap-[9px] notebook:gap-1.5'
          }
        >
          <div
            className={
              'brand-mark h-[37px] w-[37px] flex-[0_0_37px] rounded-[11px] bg-[#7862a6] flex ' +
              '[align-items:end] justify-center gap-[3px] p-2.5 ' +
              'teacher:bg-[#8e73bf] desktop:w-[33px] desktop:h-[33px] desktop:basis-[33px] desktop:p-2'
            }
            aria-hidden="true"
          >
            <CodeXml color="white" size={22} />
          </div>
          <div>
            <strong className="block text-[14px] text-[#332d47] whitespace-nowrap font-[750] tracking-[-0.3px] teacher:text-[#f1eafa] desktop:text-[13px]">
              Learning Analytics
            </strong>
            <small className="block text-[11px] text-[#8c8797] mt-[5px] teacher:text-night-muted desktop:text-[10px]">
              程式設計學習分析
            </small>
          </div>
        </div>
        <div className="nav-section text-[12px] text-[#8e889a] py-0 px-3 mb-2.5 font-semibold tablet:py-0 tablet:px-3 tablet:mb-2 teacher:text-night-muted desktop:mb-[7px]">
          {role === 'student' ? '學生學習分析' : '教師教學分析'}
        </div>
        <nav className="tablet:grid-cols-1 tablet:gap-1 desktop:gap-1" aria-label="主要選單">
          {menus.map((group) => (
            <button
              key={group.id}
              title={group.label}
              aria-label={group.label}
              type="button"
              className={
                'flex items-center gap-[11px] w-full text-left [background:none] ' +
                '[border:0] rounded-[10px] text-[#666075] text-[14px] py-3 px-[13px] font-[550] ' +
                'hover:bg-[#f5f1fb] [&.selected]:text-[#664d93] [&.selected]:bg-[#eee8f8] [&.selected]:font-bold ' +
                'tablet:min-h-11 tablet:py-[11px] tablet:px-3 tablet:text-[14px] ' +
                'teacher:text-[#c6bbd6] teacher:hover:bg-night-hover teacher:hover:text-[#f7f2ff] ' +
                'teacher:[&.selected]:bg-[#44345e] teacher:[&.selected]:text-[#e2d5fb] ' +
                'desktop:text-[13px] desktop:py-[11px] desktop:px-2.5 desktop:gap-2 desktop:min-h-[43px]' +
                ' ' +
                ('nav-item ' + (activeGroup.id === group.id ? 'selected' : ''))
              }
              aria-current={activeGroup.id === group.id ? 'page' : undefined}
              onClick={() => selectPage(group.items[0].id)}
            >
              <span
                className="nav-symbol w-[22px] flex-[0_0_22px] text-center text-[19px] leading-none teacher:text-[#b4a0df]"
                aria-hidden="true"
              >
                <group.icon size={18} />
              </span>
              <span>{group.label}</span>
            </button>
          ))}
          <button
            className={
              'nav-item assistant-nav flex items-center gap-[11px] w-full text-left ' +
              '[background:none] [border:0] rounded-[10px] text-[#666075] text-[14px] py-3 px-[13px] font-[550] mt-2 ' +
              'hover:bg-[#f5f1fb] [&.selected]:text-[#664d93] [&.selected]:bg-[#eee8f8] [&.selected]:font-bold ' +
              'tablet:min-h-11 tablet:py-[11px] tablet:px-3 tablet:text-[14px] ' +
              'teacher:text-[#c6bbd6] teacher:hover:bg-night-hover teacher:hover:text-[#f7f2ff] ' +
              'teacher:[&.selected]:bg-[#44345e] teacher:[&.selected]:text-[#e2d5fb] ' +
              'desktop:text-[13px] desktop:py-[11px] desktop:px-2.5 desktop:gap-2 desktop:min-h-[43px]'
            }
            onClick={openAssistant}
            title={role === 'student' ? 'AI 學習助理' : 'AI 教學助理'}
            aria-label={role === 'student' ? 'AI 學習助理' : 'AI 教學助理'}
          >
            <span
              className="nav-symbol w-[22px] flex-[0_0_22px] text-center text-[19px] leading-none teacher:text-[#b4a0df]"
              aria-hidden="true"
            >
              <MessageSquareText size={18} />
            </span>
            <span>{role === 'student' ? 'AI 學習助理' : 'AI 教學助理'}</span>
          </button>
        </nav>
        <div
          className={
            'sidebar-footer mt-auto flex gap-2 items-center text-[#777284] text-[12px] p-3 ' +
            '[border-top:1px_solid_#efedf4] shrink-0 compact:hidden ' +
            'tablet:flex tablet:mt-5 teacher:text-night-muted teacher:border-[#392f49]'
          }
        >
          <span className="connection-dot inline-block size-[8px] rounded-[50%] bg-[#81a98d] teacher:bg-[#9ac9ab]" />
          <span>
            {courseRequest.error
              ? '資料連線異常'
              : courseRequest.loading
                ? '連線中'
                : import.meta.env.PROD
                  ? '分析資料已載入'
                  : '資料服務已連線'}
          </span>
        </div>
      </aside>
    </>
  )
}
