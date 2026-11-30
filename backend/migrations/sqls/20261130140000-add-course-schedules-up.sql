-- T027: Lịch học & Thời khóa biểu Tuần (Class Schedule & Timetable)

CREATE TABLE IF NOT EXISTS course_schedules (
    id SERIAL PRIMARY KEY,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    classroom_id INTEGER REFERENCES classrooms(id) ON DELETE SET NULL,
    day_of_week SMALLINT NOT NULL CONSTRAINT chk_course_schedules_day CHECK (day_of_week BETWEEN 1 AND 7),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    start_period SMALLINT,
    end_period SMALLINT,
    effective_from DATE,
    effective_to DATE,
    note TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_course_schedules_time_order CHECK (end_time > start_time),
    CONSTRAINT chk_course_schedules_period_order CHECK (
        (start_period IS NULL AND end_period IS NULL)
        OR (start_period IS NOT NULL AND end_period IS NOT NULL AND start_period BETWEEN 1 AND 16 AND end_period BETWEEN 1 AND 16 AND end_period >= start_period)
    ),
    CONSTRAINT chk_course_schedules_effective_dates CHECK (
        effective_from IS NULL OR effective_to IS NULL OR effective_to >= effective_from
    )
);

CREATE INDEX IF NOT EXISTS idx_course_schedules_course ON course_schedules(course_id);
CREATE INDEX IF NOT EXISTS idx_course_schedules_day_active ON course_schedules(day_of_week, is_active);
CREATE INDEX IF NOT EXISTS idx_course_schedules_classroom_day ON course_schedules(classroom_id, day_of_week) WHERE is_active = TRUE;
