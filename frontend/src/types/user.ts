export type Role = 'student' | 'teacher'
export type Course = { unit_id: number; course_name: string | null; student_count: number }
export type Student = { student_id: number }
export type Scope = { role: Role; courseId: string; studentId: string }
