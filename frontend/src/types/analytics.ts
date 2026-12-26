export type Overview = {
  total_courses: number
  total_students: number
  total_enrollments: number
  total_problems: number
  total_submissions: number
  total_actions: number
}
export type StudentOverview = {
  submissions: number
  attempted_problems: number
  total_problems: number
  actions: number
}
export type ParticipationRow = {
  unit_id: number
  course_name: string
  student_id: number
  required: number
  attempted: number
  passed: number
  uncompleted: number
  completion_rate: number | null
}
export type ChapterParticipation = {
  unit_id: number
  chapter_id: number
  chapter_name: string
  required_problems: number
  expected: number
  functional_passed: number
  attempted: number
  passed: number
  completion_rate: number | null
  attempt_rate: number | null
}
export type ParticipationData = {
  summary: {
    enrollments: number
    applicable_enrollments: number
    participating: number
    not_submitted: number
    complete: number
    incomplete: number
    participation_rate: number | null
    completion_rate: number | null
  }
  students: ParticipationRow[]
  chapters: ChapterParticipation[]
}
export type DifficultyRow = {
  unit_id: number
  course_name?: string
  pid?: number
  problem_name?: string
  chapter_id?: number
  chapter_name?: string
  problem_count?: number
  median_repeat_submissions: number | null
  comparison_eligible: boolean
  attempted_students: number
  assessed: number
  passed: number
  first_pass_rate: number | null
  pass_rate: number | null
  avg_submissions: number | null
}
export type DifficultyData = {
  summary: {
    problem_count: number
    assessed_pairs: number
    pass_rate: number | null
    first_pass_rate: number | null
    avg_submissions: number | null
  }
  problems: DifficultyRow[]
  chapters: DifficultyRow[]
}
export type Row = Record<string, string | number | boolean | null | undefined>
export type BehaviorData = {
  summary: Row
  categories?: Row[]
  transitions?: Row[]
  timeline?: Row[]
  heatmap?: number[][]
  daily?: Row[]
  students?: Row[]
  iqr?: Row
  buckets?: Row[]
  overdue_students?: Row[]
  rows?: Row[]
  cutoff_by_course?: Row[]
  groups?: Row[]
  weeks?: Row[]
  periods?: Row[]
  weekly?: Row[]
  repeated_errors?: Row[]
  comparison?: Row[]
}
export type StudentRow = {
  unit_id: number
  student_id: number
  course_name: string
  required: number
  attempted: number
  passed: number
  completion_rate: number | null
  attempt_rate: number | null
  error_rate: number | null
  active_days: number
  overdue: number
  repeat_problems: number
  judged: number
}
export type Diagnosis = { unit_id: number; student_id: number; flags: string[] }
export type GradebookData = { features: StudentRow[]; diagnoses: Diagnosis[] }
