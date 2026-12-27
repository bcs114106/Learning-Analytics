import { drawerButtonStyle, drawerBackdropStyle } from '@/components/common/styles'
import { MessageSquareText, X, CodeXml } from 'lucide-react'
import { useRole } from '@/context/useRole'
import type { Page, Group } from './navigation'
const navButtonBase =
  'flex items-center gap-[11px] w-full text-left border-0 rounded-[10px] text-[14px] py-3 px-[13px] ' +
  'tablet:min-h-11 tablet:py-[11px] tablet:px-3 desktop:text-[13px] desktop:py-[11px] desktop:px-2.5 desktop:gap-2 desktop:min-h-[43px] '
const navIdle =
  'bg-transparent text-[#666075] font-[550] hover:bg-[#f5f1fb] teacher:text-[#c6bbd6] teacher:hover:bg-night-hover teacher:hover:text-[#f7f2ff]'
const navSelected = 'text-[#664d93] bg-[#eee8f8] font-bold teacher:bg-[#44345e] teacher:text-[#e2d5fb]'
const navSymbol = 'w-5.5 shrink-0 text-center text-[19px] leading-none '

export function Sidebar({
  collapsed,
  menuOpen,
  closeMenu,
  menus,
  activeGroup,
  selectPage,
  openAssistant,
}: {
  collapsed: boolean
  menuOpen: boolean
  closeMenu: () => void
  menus: Group[]
  activeGroup: Group
  selectPage: (page: Page) => void
  openAssistant: () => void
}) {
  const { role, courseRequest } = useRole()
  const labelStyle = collapsed ? 'desktop:hidden' : undefined
  const center = collapsed ? 'desktop:justify-center ' : ''
  return (
    <>
      {menuOpen && (
        <button
          type="button"
          className={drawerBackdropStyle + ' tablet:z-75 tablet:h-full'}
          aria-label="關閉功能選單"
          onClick={closeMenu}
        />
      )}
      <aside
        id="main-sidebar"
        className={
          'w-[252px] shrink-0 bg-white border-r border-[#eeebf3] py-7 px-4.5 flex flex-col sticky ' +
          'top-0 h-screen overflow-y-auto scrollbar-thin ' +
          'laptop:w-[211px] laptop:basis-[211px] compact:static compact:w-full compact:h-auto compact:basis-auto ' +
          'compact:p-[17px] tablet:fixed tablet:inset-y-0 tablet:left-0 tablet:z-80 tablet:w-[min(310px,86vw)] ' +
          'tablet:h-dvh tablet:max-h-dvh tablet:pt-[max(12px,env(safe-area-inset-top))] ' +
          'tablet:pb-[max(16px,env(safe-area-inset-bottom))] tablet:px-3.5 ' +
          'tablet:pl-[max(14px,env(safe-area-inset-left))] tablet:bg-white tablet:border-r tablet:border-[#eeeaf4] ' +
          'tablet:shadow-[8px_0_36px_#30244124] tablet:overscroll-contain ' +
          'tablet:transition-[translate,visibility] tablet:duration-[220ms] tablet:ease-[ease] motion-reduce:transition-none! ' +
          'teacher:bg-night-sidebar teacher:border-[#3a3049] teacher:shadow-none ' +
          'desktop:w-(--rail) desktop:basis-(--rail) desktop:py-4.5 notebook:py-4 print:hidden! ' +
          (collapsed ? 'desktop:px-[9px] ' : 'desktop:px-3 notebook:px-[9px] ') +
          (menuOpen ? 'tablet:translate-x-0 tablet:visible' : 'tablet:-translate-x-[105%] tablet:invisible')
        }
      >
        <div
          className={
            'hidden tablet:flex tablet:items-center tablet:justify-between tablet:pt-1 ' +
            'tablet:pb-3 tablet:px-[5px] tablet:text-[#4e4168] tablet:text-[14px] ' +
            'teacher:text-[#e4d5f9]'
          }
        >
          <strong>功能選單</strong>
          <button
            type="button"
            className={drawerButtonStyle + ' tablet:border-0 tablet:text-[25px]'}
            onClick={closeMenu}
            aria-label="關閉功能選單"
          >
            <X size={19} />
          </button>
        </div>
        <div
          className={
            center +
            'flex gap-[11px] items-center py-0 px-[5px] mb-12 ' +
            'compact:mb-[19px] tablet:mt-1 tablet:mb-[23px] tablet:mx-1 tablet:p-0 ' +
            'desktop:mb-7.5 desktop:gap-[9px] notebook:gap-1.5'
          }
        >
          <div
            className={
              'screen:items-center screen:p-0 screen:[&_svg]:align-middle screen:[&_svg]:shrink-0 h-[37px] w-[37px] shrink-0 rounded-[11px] bg-[#7862a6] flex ' +
              'items-end justify-center gap-[3px] p-2.5 ' +
              'teacher:bg-[#8e73bf] desktop:w-[33px] desktop:h-[33px] desktop:basis-[33px] desktop:p-0'
            }
            aria-hidden="true"
          >
            <CodeXml color="white" size={22} />
          </div>
          <div className={labelStyle}>
            <strong className="block text-[14px] text-[#332d47] whitespace-nowrap font-[750] tracking-[-0.3px] teacher:text-[#f1eafa] desktop:text-[13px]">
              Learning Analytics
            </strong>
            <small className="block text-[11px] text-[#8c8797] mt-[5px] teacher:text-night-muted desktop:text-[10px]">
              程式設計學習分析
            </small>
          </div>
        </div>
        <div
          className={
            (collapsed ? 'desktop:hidden ' : '') +
            'text-[12px] text-[#8e889a] py-0 px-3 mb-2.5 font-semibold tablet:py-0 tablet:px-3 tablet:mb-2 teacher:text-night-muted desktop:mb-[7px]'
          }
        >
          {role === 'student' ? '學生學習分析' : '教師教學分析'}
        </div>
        <nav className="tablet:grid-cols-1 tablet:gap-1 desktop:gap-1" aria-label="主要選單">
          {menus.map((group) => (
            <button
              key={group.id}
              title={group.label}
              aria-label={group.label}
              type="button"
              className={navButtonBase + center + (activeGroup.id === group.id ? navSelected : navIdle)}
              aria-current={activeGroup.id === group.id ? 'page' : undefined}
              onClick={() => selectPage(group.items[0].id)}
            >
              <span
                className={
                  navSymbol +
                  (activeGroup.id === group.id ? 'teacher:text-[#d3bdff]' : 'teacher:text-[#b4a0df]')
                }
                aria-hidden="true"
              >
                <group.icon size={18} />
              </span>
              <span className={labelStyle}>{group.label}</span>
            </button>
          ))}
          <button
            className={navButtonBase + center + navIdle + ' mt-2'}
            onClick={openAssistant}
            title={role === 'student' ? 'AI 學習助理' : 'AI 教學助理'}
            aria-label={role === 'student' ? 'AI 學習助理' : 'AI 教學助理'}
          >
            <span className={navSymbol + 'teacher:text-[#b4a0df]'} aria-hidden="true">
              <MessageSquareText size={18} />
            </span>
            <span className={labelStyle}>{role === 'student' ? 'AI 學習助理' : 'AI 教學助理'}</span>
          </button>
        </nav>
        <div
          className={
            center +
            'mt-auto flex gap-2 items-center text-[#777284] text-[12px] p-3 ' +
            'border-t border-[#efedf4] shrink-0 compact:hidden ' +
            'tablet:flex tablet:mt-5 teacher:text-night-muted teacher:border-[#392f49]'
          }
        >
          <span className="inline-block size-2 rounded-full bg-[#81a98d] teacher:bg-[#9ac9ab]" />
          <span className={labelStyle}>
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
