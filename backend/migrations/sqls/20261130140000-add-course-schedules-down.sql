-- Rollback T027: Xóa bảng course_schedules

DROP INDEX IF EXISTS idx_course_schedules_classroom_day;
DROP INDEX IF EXISTS idx_course_schedules_day_active;
DROP INDEX IF EXISTS idx_course_schedules_course;
DROP TABLE IF EXISTS course_schedules;
