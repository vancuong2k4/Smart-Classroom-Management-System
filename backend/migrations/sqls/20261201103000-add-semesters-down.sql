-- Rollback T028: Gỡ bỏ semesters & semester_id trên courses

DROP INDEX IF EXISTS uq_courses_code_semester;
DROP INDEX IF EXISTS idx_courses_semester;

ALTER TABLE courses DROP COLUMN IF EXISTS semester_id;

DROP INDEX IF EXISTS idx_semesters_active;
DROP INDEX IF EXISTS uq_semesters_single_current;
DROP TABLE IF EXISTS semesters;
