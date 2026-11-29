DROP INDEX IF EXISTS idx_sessions_classroom;
ALTER TABLE sessions DROP COLUMN IF EXISTS classroom_id;
ALTER TABLE courses DROP COLUMN IF EXISTS default_classroom_id;
DROP INDEX IF EXISTS idx_classrooms_active;
DROP INDEX IF EXISTS idx_classrooms_building;
DROP TABLE IF EXISTS classrooms;
