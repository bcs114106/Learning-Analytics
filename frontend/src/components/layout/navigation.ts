import { LayoutDashboard, ChartLine, CodeXml, ScanSearch, FileText, type LucideIcon } from 'lucide-react'
import type { Role } from '@/types/user'
import type { BehaviorFeature } from '@/pages/shared/BehaviorPages'
import type { AdvancedFeature } from '@/pages/shared/AdvancedPages'
import type { DetailFeature } from '@/pages/shared/LearningDetail'
export type Page =
  | 'overview'
  | 'courses'
  | 'grades'
  | 'participation'
  | 'difficulty'
  | BehaviorFeature
  | AdvancedFeature
  | DetailFeature
type Item = { id: Page; label: string }
export type Group = { id: string; label: string; icon: LucideIcon; items: Item[] }
export const behaviorIds: BehaviorFeature[] = ['errors', 'habits', 'deadlines', 'feedback', 'progress']
export const advancedIds: AdvancedFeature[] = ['clustering', 'diagnosis', 'recommendation', 'report']
export const detailIds: DetailFeature[] = ['solve', 'replay', 'weakchapters', 'stuck']
export function getMenus(role: Role): Group[] {
  const student = role === 'student'
  return [
    {
      id: 'overview',
      label: student ? '個人學習儀表板' : '教師學習儀表板',
      icon: LayoutDashboard,
      items: [
        { id: 'overview', label: student ? '個人儀表板' : '學習儀表板' },
        { id: 'courses', label: student ? '我的課程' : '課程資料' },
      ],
    },
    {
      id: 'learning',
      label: '學習習慣與表現',
      icon: ChartLine,
      items: [
        { id: 'habits', label: '練習習慣' },
        { id: 'participation', label: '章節表現' },
        { id: 'progress', label: '進步趨勢' },
        { id: 'deadlines', label: '期限觀察' },
        ...(student
          ? [{ id: 'clustering' as const, label: '學習行為分群' }]
          : [{ id: 'grades' as const, label: '學生成績與表現' }]),
      ],
    },
    {
      id: 'solving',
      label: '解題與錯誤歷程',
      icon: CodeXml,
      items: [
        { id: 'solve', label: '解題概況' },
        { id: 'errors', label: '錯誤類型' },
        { id: 'replay', label: '提交回放' },
        { id: 'feedback', label: '回饋分析' },
        { id: 'difficulty', label: '題目與章節難度' },
      ],
    },
    {
      id: 'diagnosis',
      label: '學習弱點診斷',
      icon: ScanSearch,
      items: student
        ? [
            { id: 'weakchapters', label: '待加強章節' },
            { id: 'stuck', label: '卡關題目' },
            { id: 'diagnosis', label: '關注提醒' },
          ]
        : [
            { id: 'weakchapters', label: '待加強章節' },
            { id: 'diagnosis', label: '關注名單' },
            { id: 'clustering', label: '學習行為分群' },
          ],
    },
    {
      id: 'recommend',
      label: student ? '學習推薦與報告' : '教學建議與報告',
      icon: FileText,
      items: [
        { id: 'recommendation', label: student ? '練習清單' : '題目教學建議' },
        { id: 'report', label: student ? '學習報告' : '班級分析報告' },
      ],
    },
  ]
}
