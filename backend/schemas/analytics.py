"""Fixed API fields plus additional statistics provided by each analysis module."""
from typing import Any

from pydantic import BaseModel, ConfigDict

Row = dict[str, Any]


class Statistics(BaseModel):
    model_config = ConfigDict(extra="allow")


class AnalyticsStatus(BaseModel):
    ready: bool
    generated_at: str
    enrollments: int
    problem_count: int


class BehaviorStatus(BaseModel):
    ready: bool
    generated_at: str
    features: list[str]


class Metadata(BaseModel):
    metadata: Row
    tables: list[str]


class ResultPage(BaseModel):
    total: int
    offset: int
    rows: list[Row]


class ParticipationSummary(Statistics):
    enrollments: int
    participating: int
    not_submitted: int
    submissions: int
    attempted: int
    passed: int
    functional_passed: int
    participation_rate: float | None
    completion_rate: float | None


class StudentProgress(BaseModel):
    unit_id: int
    course_name: str | None
    student_id: int
    required: int
    attempted: int
    submissions: int
    functional_passed: int
    passed: int
    uncompleted: int
    completion_rate: float | None


class ChapterProgress(Statistics):
    unit_id: int
    chapter_id: int
    chapter_name: str | None
    expected: int
    attempted: int
    passed: int
    functional_passed: int
    completion_rate: float | None


class Participation(BaseModel):
    summary: ParticipationSummary
    students: list[StudentProgress]
    chapters: list[ChapterProgress]
    problems: list[Row] | None = None


class DifficultySummary(Statistics):
    problem_count: int
    assessed_pairs: int
    first_pass_rate: float | None
    pass_rate: float | None
    avg_submissions: float | None


class DifficultyRow(Statistics):
    unit_id: int
    attempted_students: int
    first_pass_rate: float | None
    pass_rate: float | None
    comparison_eligible: bool
    median_repeat_submissions: float | None


class Difficulty(BaseModel):
    summary: DifficultySummary
    problems: list[DifficultyRow]
    chapters: list[Row]
    metadata: Row | None = None
    ranking: list[Row] | None = None
    quadrants: list[Row] | None = None


class Features(StudentProgress):
    attempt_rate: float | None
    avg_attempts: float | int
    judged: int
    error_rate: float | None
    active_days: float | int
    repeat_problems: int
    overdue: int


class Diagnosis(Features):
    flags: list[str]


class Clustering(Statistics):
    sample_count: int
    selected_k: int | None
    features: list[str]
    candidates: list[Row]
    groups: list[Row]
    assignments: list[Row]


class Advanced(BaseModel):
    features: list[Features]
    diagnoses: list[Diagnosis]
    recommendations: list[Row]
    clustering: Clustering
