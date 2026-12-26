from pydantic import BaseModel

from backend.schemas.analytics import Row, Statistics


class Count(BaseModel):
    name: str
    count: int


class ErrorSummary(Statistics):
    submissions: int
    failed: int
    judged: int
    error_rate: float | None
    repair_rate: float | None


class Errors(BaseModel):
    summary: ErrorSummary
    categories: list[Count]
    transitions: list[Row]
    timeline: list[Row]
    repeated_errors: list[Row] | None = None


class HabitSummary(Statistics):
    average_active_days: float | None
    action_records: int
    dated_submissions: int


class Habits(BaseModel):
    summary: HabitSummary
    heatmap: list[list[int]]
    daily: list[Row]
    students: list[Row]
    iqr: Row
    weekly: list[Row] | None = None


class DeadlineSummary(Statistics):
    eligible: int
    on_time: int
    late: int
    overdue: int
    on_time_rate: float | None


class Deadlines(BaseModel):
    summary: DeadlineSummary
    buckets: list[Count]
    overdue_students: list[Row]
    rows: list[Row]
    cutoff_by_course: list[Row]


class FeedbackSummary(Statistics):
    view_events: int
    linked_events: int
    eligible_pairs: int


class Feedback(BaseModel):
    summary: FeedbackSummary
    groups: list[Row]
    timeline: list[Row]
    comparison: list[Row] | None = None
    timing: list[Row] | None = None


class Week(BaseModel):
    week: str
    submissions: int
    failed: int
    assessed: int
    new_passed: int
    cumulative_passed: int
    new_functional_passed: int
    cumulative_functional_passed: int
    error_rate: float | None
    pass_rate: float | None
    review_rate: float | None


class ProgressSummary(Statistics):
    weeks: int
    dated_passed_pairs: int
    dated_submissions: int


class Progress(BaseModel):
    summary: ProgressSummary
    weeks: list[Week]
    periods: list[Row] | None = None


Behavior = Errors | Habits | Deadlines | Feedback | Progress
