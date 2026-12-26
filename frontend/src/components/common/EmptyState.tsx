export function EmptyState({ text = '目前沒有足夠資料' }: { text?: string }) {
  return (
    <div className="dashboard-empty grid place-items-center text-center min-h-[115px] desktop:min-h-[72px] text-[13px] text-(color:--dash-axis) teacher:text-[#c1b0d3]">
      <p>{text}</p>
    </div>
  )
}
