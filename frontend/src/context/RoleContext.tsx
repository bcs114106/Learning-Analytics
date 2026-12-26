import { courseName } from '@/components/common/courseName'
import { useStored } from './useStored'
import { useLayoutEffect, type ReactNode } from 'react'
import { RoleContext } from './useRole'
import { hosted, setApiViewer } from '@/api/client'
import { useRemote } from '@/api/useRemote'
import { coursesUrl, rosterUrl } from '@/api/teacherApi'
import type { Role, Course, Student, Scope } from '@/types/user'
import type { Page } from '@/components/layout/navigation'

function useRoleState(page: Page) {
  const [role, setRole] = useStored<Role>('role', 'teacher')
  const [teacherCourseId, setTeacherCourseId] = useStored('course', hosted ? '64' : '')
  const [teacherStudentId, setTeacherStudentId] = useStored('student', '')
  const [profile, setProfile] = useStored('profile', { courseId: '', studentId: '' })
  const courseId = role === 'teacher' ? teacherCourseId : profile.courseId
  const studentId = role === 'student' ? profile.studentId : teacherCourseId ? teacherStudentId : ''
  // The navigation role controls navigation; the data scope controls API filters.
  const classOnlyPage =
    role === 'teacher' && (page === 'grades' || page === 'courses' || page === 'difficulty')
  const scoped: Scope = {
    role: role === 'student' || (!classOnlyPage && !!studentId) ? 'student' : 'teacher',
    courseId,
    studentId: classOnlyPage ? '' : studentId,
  }
  const scopeKey = scoped.role + ':' + scoped.courseId + ':' + scoped.studentId
  useLayoutEffect(() => setApiViewer(role, studentId), [role, studentId])

  const courseRequest = useRemote<Course[]>(coursesUrl)
  const courses = (courseRequest.data ?? []).map((course) => ({
    ...course,
    course_name: course.course_name && courseName(course.course_name),
  }))
  const selectedCourse = courses.find((c) => String(c.unit_id) === courseId)
  const studentsRequest = useRemote<Student[]>(role === 'teacher' && courseId ? rosterUrl(courseId) : null)
  const firstStudent = studentsRequest.data?.[0]?.student_id
  const canPreview = !!profile.studentId || (hosted && firstStudent != null)
  function switchRole(next: Role) {
    if (next === role) return
    if (next === 'student' && !profile.studentId && firstStudent != null) {
      setProfile({ courseId, studentId: String(firstStudent) })
    }
    setRole(next)
  }

  function changeCourse(id: string) {
    if (role === 'teacher') {
      if (id !== teacherCourseId) setTeacherStudentId('')
      setTeacherCourseId(id)
      if (hosted && id && id !== teacherCourseId) setProfile({ courseId: '', studentId: '' })
    }
  }

  function chooseTeacherStudent(id: string) {
    setTeacherStudentId(id)
    if (id && teacherCourseId) setProfile({ courseId: teacherCourseId, studentId: id })
  }

  return {
    role,
    courseId,
    studentId,
    scoped,
    scopeKey,
    teacherStudentId,
    classOnlyPage,
    courseRequest,
    courses,
    selectedCourse,
    studentsRequest,
    canPreview,
    switchRole,
    changeCourse,
    chooseTeacherStudent,
  }
}
export type RoleState = ReturnType<typeof useRoleState>
export function RoleProvider({ page, children }: { page: Page; children: ReactNode }) {
  const value = useRoleState(page)
  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>
}
