import { getData } from './client'
import type { GradebookData } from '@/types/analytics'
export const coursesUrl = '/api/courses?oop_only=true'
export const rosterUrl = (courseId: string) => `/api/courses/${courseId}/students`
export const dashboardUrl = (courseId: string) => '/api/dashboard' + (courseId ? '?unit_id=' + courseId : '')
export const getGradebook = (courseId: string, signal: AbortSignal) =>
  getData<GradebookData>('advanced/overview', { role: 'teacher', courseId, studentId: '' }, signal)
