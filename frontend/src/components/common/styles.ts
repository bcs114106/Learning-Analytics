// Tailwind classes shared by multiple pages. Keep component-specific styles beside their JSX.
export const scopeBadgeStyle =
  'rounded-lg bg-[#ebe5f6] text-[#725c98] py-2 px-3 text-[12px] whitespace-nowrap font-[650] ' +
  'compact:self-start tablet:wrap-anywhere tablet:whitespace-normal tablet:max-w-full ' +
  'teacher:bg-[#392d50] teacher:text-[#d7c5fc] desktop:text-[11px] desktop:py-[5px] desktop:px-2'

export const barListStyle = 'grid gap-4.5 desktop:gap-[9px]'
export const barTrackBase =
  'motion-reduce:[&>div]:transition-none bg-[#f0edf5] rounded-[7px] overflow-hidden teacher:bg-[#392e4d]'
export const barTrackStyle = barTrackBase + ' h-3 desktop:h-2'

export const drawerBackdropStyle =
  'hidden tablet:block tablet:fixed tablet:inset-0 tablet:border-0 tablet:rounded-none tablet:p-0 tablet:w-full ' +
  'tablet:cursor-pointer tablet:bg-[rgba(34,25,49,0.34)] teacher:bg-[rgba(8,5,14,0.61)]'

export const drawerButtonStyle =
  'tablet:inline-flex tablet:items-center tablet:justify-center tablet:size-11 tablet:min-w-11 tablet:shrink-0 ' +
  'tablet:bg-[#f5f1fa] tablet:text-[#715998] tablet:rounded-[11px] tablet:leading-none tablet:cursor-pointer ' +
  'teacher:bg-[#372a4b] teacher:text-[#dbc3ff] teacher:border-[#56436b]'

export const primaryButtonStyle =
  'bg-lavender text-white border-0 rounded-[10px] py-[11px] px-3.5 text-[13px] cursor-pointer ' +
  'hover:bg-[#66518f] disabled:opacity-50 disabled:cursor-default tablet:min-h-11 ' +
  'teacher:bg-[#765aa9] teacher:hover:bg-[#a48ad7] teacher:hover:text-[#20182e]'

const metricTones = {
  lavender: {
    card: 'bg-[linear-gradient(122deg,#fff_22%,#f0ebfa_100%)] teacher:bg-[linear-gradient(126deg,#292239_13%,#38294e_100%)] teacher:border-[#57436d] teacher:[&_strong]:text-[#dfd0ff] [--ring-color:#9875c5]',
    mark: 'bg-[#bca9dc] teacher:bg-[#b59bdc]',
  },
  rose: {
    card: 'bg-[linear-gradient(122deg,#fff_22%,#faedf1_100%)] teacher:bg-[linear-gradient(126deg,#292238_13%,#3c2a40_100%)] teacher:border-[#5a405d] teacher:[&_strong]:text-[#f2c4d7] [--ring-color:#d595b1]',
    mark: 'bg-[#e5a8b9] teacher:bg-[#d7a0bf]',
  },
  sand: {
    card: 'bg-[linear-gradient(122deg,#fff_22%,#fff4de_100%)] teacher:bg-[linear-gradient(126deg,#292238_13%,#3b3036_100%)] teacher:border-[#584950] teacher:[&_strong]:text-[#f1d6a5] [--ring-color:#d1ac6f]',
    mark: 'bg-[#e3c287] teacher:bg-[#d8b67f]',
  },
}

export function metricTone(tone: string) {
  return tone === 'rose' || tone === 'sand' ? metricTones[tone] : metricTones.lavender
}

const metricBaseStyle =
  'border border-[#e8e2f0] rounded-[14px] pt-5 pb-[19px] px-5 min-h-[130px] ' +
  'shadow-[0_3px_12px_#3d305006] min-w-0 compact:p-[15px] compact:min-h-[115px] ' +
  'tablet:p-4 tablet:min-h-30.5 phone:p-3 phone:min-h-28 phone:rounded-xl ' +
  'teacher:shadow-[0_3px_12px_#100b211a] ' +
  'desktop:p-3 desktop:min-h-23.5 desktop:rounded-[11px]'

export function metricCardStyle(tone: string) {
  return metricBaseStyle + ' ' + metricTone(tone).card
}

export const metricLabelStyle =
  'flex items-center justify-between text-[#777084] text-[13px] font-[650] gap-2 ' +
  'tablet:text-[12px] tablet:gap-1.5 tablet:items-start ' +
  'teacher:text-[#cfc2df] teacher:text-[13px]'

export const metricValueStyle =
  'block text-[32px] text-[#332c43] font-[750] mt-3 mb-1.5 mx-0 tracking-[-0.035em] tabular-nums ' +
  'wrap-anywhere compact:text-[25px] tablet:text-[clamp(21px,5vw,30px)] ' +
  'phone:text-[clamp(20px,6vw,27px)] phone:mt-[9px] phone:mb-[5px] phone:mx-0 ' +
  'teacher:text-[#f2eafd] desktop:text-[25px] desktop:mt-1.5 desktop:mb-[3px] desktop:mx-0'

export const metricDetailStyle =
  'text-[11px] text-[#8f879a] wrap-anywhere tablet:leading-[1.55] tablet:block ' +
  'phone:text-[11px] teacher:text-[#bdafcf] desktop:leading-[1.35]'

export const emptyMessageStyle = 'text-[13px] text-[#8e8798] m-0 teacher:text-night-muted'

export const panelBaseStyle =
  'print:shadow-none! print:break-inside-avoid print:overflow-visible! ' +
  'bg-white border border-[#ebe8f1] rounded-[15px] p-6 ' +
  'shadow-[0_3px_12px_#3d305006] min-w-0 compact:p-[17px] ' +
  'tablet:p-[17px] tablet:max-w-full phone:p-3.5 phone:rounded-[13px] ' +
  'teacher:bg-night-panel teacher:border-night-border teacher:shadow-[0_3px_12px_#100b2114] ' +
  'desktop:py-[13px] desktop:px-[15px] desktop:rounded-[11px]'

export const analysisPanelStyle = panelBaseStyle + ' mb-6 desktop:mb-3'

export const panelHeadingBase =
  'workspace-xs:flex-wrap tablet:[&>select]:w-full tablet:[&>select]:min-h-11 flex items-center justify-between gap-4 compact:items-start compact:flex-wrap ' +
  'tablet:gap-3 tablet:flex-wrap tablet:items-start ' +
  'desktop:mb-[9px] desktop:gap-2 desktop:items-start'

export const panelHeadingStyle = panelHeadingBase + ' mb-5.5 tablet:mb-[15px]'

export const panelDescriptionStyle =
  'text-[12px] text-[#8e8798] mt-1.5 mb-0 mx-0 leading-[1.6] ' +
  'tablet:leading-[1.65] tablet:wrap-anywhere teacher:text-night-muted ' +
  'desktop:mt-[3px] desktop:text-[11px] desktop:leading-[1.4]'

export const outlineButtonStyle =
  'text-[13px] border border-[#e5ddee] bg-white text-[#765e9f] rounded-lg py-2 px-[13px] font-[650] ' +
  'hover:bg-[#f1ebf8] tablet:min-h-11 teacher:bg-[#2c243c] teacher:border-[#58466e] teacher:text-[#d7c3fb] ' +
  'teacher:hover:bg-[#44345c] teacher:hover:text-white'

export const mutedTextStyle = 'text-[#817b8b] text-[12px] teacher:text-night-muted'

export const errorMessageStyle =
  'text-[13px] py-[13px] px-4 rounded-[10px] mb-4 bg-[#fff0f3] text-[#a94867] teacher:bg-[#442d3a] teacher:text-[#f3c1d0]'

const metricGridBase =
  'metric-range:has-[>:nth-child(6):last-child]:grid-cols-3 workspace-xs:grid-cols-2 ' +
  'gap-4 mb-6 compact:grid-cols-2 compact:gap-2.5 ' +
  'tablet:grid-cols-2 tablet:gap-3 tablet:mb-5 phone:gap-[9px] ' +
  'desktop:grid-cols-[repeat(auto-fit,minmax(137px,1fr))] desktop:gap-2.5 desktop:mb-3'

export const choicePanelStyle =
  panelBaseStyle +
  ' min-h-[260px] flex items-center justify-center flex-col text-center gap-3 desktop:min-h-[130px]'

export const tinyTrackBase =
  'h-[7px] rounded-[5px] bg-[#f1edf5] overflow-hidden shrink-0 teacher:bg-[#392e4d]'
export const tinyTrackStyle = tinyTrackBase + ' w-14 compact:w-9.5'

export const choiceIconStyle =
  'grid place-items-center bg-[#eee8f8] text-[#7962a7] text-[30px] w-13.5 h-13.5 rounded-[14px] ' +
  'mb-[3px] teacher:bg-[#432f5b] teacher:text-[#d3bafa]'

export const panelTitleStyle = 'tablet:text-[16px] desktop:text-[15px]'
export const rateCellStyle =
  'flex items-center gap-2 min-w-27 compact:min-w-[85px] whitespace-nowrap text-[12px] tabular-nums'
export const fieldStyle =
  'border border-[#ded9e5] rounded-[9px] py-2.5 px-3 bg-white text-[#2b2635] ' +
  'max-w-full tablet:text-[16px] ' +
  'teacher:bg-night-field teacher:text-night-text teacher:border-[#534363] teacher:scheme-dark ' +
  'desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] desktop:text-[12px]'

export const toolSelectStyle = fieldStyle + ' w-auto min-w-0'

export const tableFooterStyle =
  'flex justify-between items-center text-[12px] text-[#8b8399] mt-3.5 ' +
  'tablet:gap-2 tablet:flex-wrap teacher:text-night-muted ' +
  'desktop:py-2 desktop:px-0'

export const analysisNoteStyle =
  'text-[12px] text-[#746d82] leading-[1.75] py-3 px-[15px] bg-[#f0edf6] rounded-[10px] mt-3 ' +
  'tablet:leading-[1.65] tablet:wrap-anywhere teacher:bg-[#382c4b] teacher:text-[#dfd0f2] ' +
  'desktop:my-2 desktop:mx-0 desktop:text-[11px]'

export const metricGridStyle = 'grid grid-cols-3 ' + metricGridBase
export const studentMetricGridStyle = 'grid grid-cols-4 laptop:grid-cols-2 ' + metricGridBase

export const panelSearchStyle =
  'max-w-full min-w-0 tablet:w-full tablet:min-h-11 ' +
  'desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] desktop:text-[12px]'

export const barRowStyle =
  'grid grid-cols-[minmax(130px,1.25fr)_minmax(70px,2fr)_60px] gap-3.5 items-center text-[12px] ' +
  'compact:grid-cols-[minmax(95px,1fr)_minmax(42px,1fr)_40px] compact:gap-2 ' +
  'phone:grid-cols-[minmax(60px,1.15fr)_minmax(30px,1fr)_44px] phone:gap-2 ' +
  'desktop:gap-2'

export const barLabelStyle =
  'text-[#625c72] truncate ' +
  'phone:whitespace-normal phone:wrap-anywhere phone:leading-[1.4] ' +
  'teacher:text-[#d6cce5]'

export const barValueStyle =
  'text-[#504763] text-right tabular-nums phone:text-[12px] ' + 'teacher:text-[#d6cce5]'

export const scrollAreaStyle =
  'max-w-full overflow-x-auto [-webkit-overflow-scrolling:touch] tablet:w-full tablet:overscroll-x-contain ' +
  "tablet:before:content-['可左右滑動查看完整資料'] tablet:before:block tablet:before:sticky tablet:before:left-0 " +
  'tablet:before:w-max tablet:before:max-w-full tablet:before:text-[11px] tablet:before:leading-normal ' +
  'tablet:before:text-[#7d718f] teacher:before:text-[#b9a8d2] tablet:before:mb-2'

export const tableScrollStyle =
  scrollAreaStyle +
  ' workspace-xs:[&_table]:min-w-[490px] print:max-h-none! print:overflow-visible! tablet:[&_table]:min-w-[490px] ' +
  'tablet:[&_:is(th,td)]:py-2.5 tablet:[&_:is(th,td)]:px-[11px] tablet:[&_:is(th,td)]:text-[12px] ' +
  'tablet:[&_th]:whitespace-nowrap tablet:[&_td]:max-w-[400px] tablet:[&_td]:wrap-anywhere tablet:[&_td]:min-w-[55px]'

export const stickyTableStyle = tableScrollStyle + ' overflow-auto [&_th]:sticky [&_th]:top-0 [&_th]:z-1'
export const boundedTableStyle =
  stickyTableStyle + ' max-h-[460px] desktop:max-h-[330px] tablet:max-h-[min(64dvh,520px)]'
