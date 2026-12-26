// Tailwind classes shared by multiple pages. Keep component-specific styles beside their JSX.
export const scopeBadgeStyle =
  'rounded-[8px] bg-[#ebe5f6] text-[#725c98] py-2 px-3 text-[12px] whitespace-nowrap font-[650] ' +
  'compact:[align-self:flex-start] tablet:wrap-anywhere tablet:whitespace-normal tablet:max-w-full ' +
  'teacher:bg-[#392d50] teacher:text-[#d7c5fc] desktop:text-[11px] desktop:py-[5px] desktop:px-2'

export const barTrackStyle =
  'h-3 bg-[#f0edf5] rounded-[7px] overflow-hidden teacher:bg-[#392e4d] ' + 'desktop:h-2'

export const metricCardStyle =
  '[border:1px_solid_#e8e2f0] rounded-[14px] bg-white pt-5 pb-[19px] px-5 min-h-[130px] ' +
  '[box-shadow:0_3px_12px_#3d305006] min-w-0 compact:p-[15px] compact:min-h-[115px] ' +
  'tablet:p-4 tablet:min-h-[122px] phone:p-3 phone:min-h-[112px] phone:rounded-[12px] ' +
  'teacher:bg-night-raised teacher:border-[#51415f] teacher:[box-shadow:0_3px_12px_#100b211a] ' +
  'desktop:p-3 desktop:min-h-[94px] desktop:rounded-[11px]'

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

export const analysisPanelStyle =
  'bg-white [border:1px_solid_#ebe8f1] rounded-[15px] p-6 ' +
  '[box-shadow:0_3px_12px_#3d305006] mb-6 min-w-0 compact:p-[17px] ' +
  'tablet:p-[17px] tablet:max-w-full phone:p-3.5 phone:rounded-[13px] ' +
  'teacher:bg-night-panel teacher:border-night-border teacher:[box-shadow:0_3px_12px_#100b2114] ' +
  'desktop:py-[13px] desktop:px-[15px] desktop:rounded-[11px] desktop:mb-3'

export const panelHeadingStyle =
  'flex items-center justify-between gap-4 mb-5.5 compact:items-start compact:flex-wrap ' +
  'tablet:gap-3 tablet:mb-[15px] tablet:flex-wrap tablet:items-start ' +
  'desktop:mb-[9px] desktop:gap-2 desktop:items-start'

export const panelDescriptionStyle =
  'text-[12px] text-[#8e8798] mt-1.5 mb-0 mx-0 leading-[1.6] ' +
  'tablet:leading-[1.65] tablet:wrap-anywhere teacher:text-night-muted ' +
  'desktop:mt-[3px] desktop:text-[11px] desktop:leading-[1.4]'

export const outlineButtonStyle =
  'text-[13px] [border:1px_solid_#e5ddee] bg-white text-[#765e9f] rounded-[8px] py-2 px-[13px] font-[650] ' +
  'hover:bg-[#f1ebf8] tablet:min-h-11 teacher:bg-[#2c243c] teacher:border-[#58466e] teacher:text-[#d7c3fb] ' +
  'teacher:hover:bg-[#44345c] teacher:hover:text-white'

export const mutedTextStyle = 'text-[#817b8b] text-[12px] teacher:text-night-muted'

export const noticeStyle =
  'text-[13px] py-[13px] px-4 rounded-[10px] mb-4 bg-[#f0ebf7] text-[#745a9a] ' +
  '[&.error]:bg-[#fff0f3] [&.error]:text-[#a94867] ' +
  'teacher:bg-[#382c4b] teacher:text-[#dfd0f2] teacher:[&.error]:bg-[#442d3a] ' +
  'teacher:[&.error]:text-[#f3c1d0]'

export const metricGridStyle =
  'grid grid-cols-3 gap-4 mb-6 compact:grid-cols-2 compact:gap-2.5 ' +
  'tablet:grid-cols-2 tablet:gap-3 tablet:mb-5 phone:gap-[9px] ' +
  'desktop:grid-cols-[repeat(auto-fit,minmax(137px,1fr))] desktop:gap-2.5 desktop:mb-3'

export const choicePanelStyle =
  'bg-white [border:1px_solid_#ebe8f1] rounded-[15px] p-6 ' +
  '[box-shadow:0_3px_12px_#3d305006] min-h-[260px] flex items-center justify-center flex-col text-center ' +
  'gap-3 min-w-0 compact:p-[17px] tablet:p-[17px] tablet:max-w-full ' +
  'phone:p-3.5 phone:rounded-[13px] teacher:bg-night-panel teacher:border-night-border ' +
  'teacher:[box-shadow:0_3px_12px_#100b2114] desktop:py-[13px] desktop:px-[15px] desktop:rounded-[11px] ' +
  'desktop:min-h-[130px]'

export const tinyTrackStyle =
  'h-[7px] w-[56px] rounded-[5px] bg-[#f1edf5] overflow-hidden shrink-0 ' +
  'compact:w-9.5 teacher:bg-[#392e4d]'

export const choiceIconStyle =
  'grid place-items-center bg-[#eee8f8] text-[#7962a7] text-[30px] w-[54px] h-[54px] rounded-[14px] ' +
  'mb-[3px] teacher:bg-[#432f5b] teacher:text-[#d3bafa]'

export const toolSelectStyle =
  'w-auto min-w-0 [border:1px_solid_#ded9e5] rounded-[9px] py-2.5 px-3 bg-white text-[#2b2635] ' +
  '[font-family:inherit] max-w-full tablet:text-[16px] tablet:max-w-full tablet:min-w-0 tablet:w-auto ' +
  'teacher:bg-night-field teacher:text-night-text teacher:border-[#534363] teacher:[color-scheme:dark] ' +
  'desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] desktop:text-[12px]'

export const tableFooterStyle =
  'flex justify-between items-center text-[12px] text-[#8b8399] mt-3.5 ' +
  'tablet:gap-2 tablet:flex-wrap teacher:text-night-muted ' +
  'desktop:py-2 desktop:px-0'

export const analysisNoteStyle =
  'text-[12px] text-[#746d82] leading-[1.75] py-3 px-[15px] bg-[#f0edf6] rounded-[10px] mt-3 ' +
  'tablet:leading-[1.65] tablet:wrap-anywhere teacher:bg-[#382c4b] teacher:text-[#dfd0f2] ' +
  'desktop:my-2 desktop:mx-0 desktop:text-[11px]'

export const studentMetricGridStyle =
  'grid grid-cols-4 gap-4 mb-6 laptop:grid-cols-2 compact:grid-cols-2 compact:gap-2.5 ' +
  'tablet:grid-cols-2 tablet:gap-3 tablet:mb-5 phone:gap-[9px] ' +
  'desktop:grid-cols-[repeat(auto-fit,minmax(137px,1fr))] desktop:gap-2.5 desktop:mb-3'

export const panelSearchStyle =
  'max-w-full min-w-0 tablet:w-full tablet:min-h-11 ' +
  'desktop:min-h-[33px] desktop:py-[5px] desktop:px-[9px] desktop:text-[12px]'

export const barRowStyle =
  'grid grid-cols-[minmax(130px,1.25fr)_minmax(70px,2fr)_60px] gap-3.5 items-center text-[12px] ' +
  'compact:grid-cols-[minmax(95px,1fr)_minmax(42px,1fr)_40px] compact:gap-2 ' +
  'phone:grid-cols-[minmax(60px,1.15fr)_minmax(30px,1fr)_44px] phone:gap-2 ' +
  'desktop:gap-2'

export const barLabelStyle =
  'text-[#625c72] overflow-hidden text-ellipsis whitespace-nowrap ' +
  'phone:whitespace-normal phone:wrap-anywhere phone:leading-[1.4] ' +
  'teacher:text-[#d6cce5]'

export const barValueStyle =
  'text-[#504763] text-right tabular-nums phone:text-[12px] ' + 'teacher:text-[#d6cce5]'
