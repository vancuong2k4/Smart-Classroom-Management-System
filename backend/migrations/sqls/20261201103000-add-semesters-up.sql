-- T028: Quản lý Học kỳ & Lọc dữ liệu theo từng kỳ (Semesters)

CREATE TABLE IF NOT EXISTS semesters (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    academic_year VARCHAR(50) NOT NULL,
    start_date DATE,
    end_date DATE,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_semesters_dates CHECK (
        start_date IS NULL OR end_date IS NULL OR end_date >= start_date
    )
);

-- Đảm bảo tối đa chỉ có 1 học kỳ đang hoạt động hiện tại (is_current = TRUE)
CREATE UNIQUE INDEX IF NOT EXISTS uq_semesters_single_current
    ON semesters(is_current)
    WHERE is_current = TRUE;

CREATE INDEX IF NOT EXISTS idx_semesters_active ON semesters(is_active);

-- Khởi tạo học kỳ mặc định ban đầu khớp với hệ thống hiện tại
INSERT INTO semesters (code, name, academic_year, start_date, end_date, is_current, is_active, description)
VALUES (
    'HK1_2026_2027',
    'Học kỳ 1',
    '2026 - 2027',
    '2026-09-01',
    '2027-01-31',
    TRUE,
    TRUE,
    'Học kỳ mặc định khởi tạo hệ thống'
)
ON CONFLICT (code) DO NOTHING;

-- Đảm bảo nếu đã có học kỳ nhưng chưa có kỳ nào is_current thì đánh dấu kỳ đầu tiên
UPDATE semesters
SET is_current = TRUE, is_active = TRUE
WHERE id = (SELECT id FROM semesters ORDER BY id ASC LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM semesters WHERE is_current = TRUE);

-- Gắn cột semester_id vào courses
ALTER TABLE courses
    ADD COLUMN IF NOT EXISTS semester_id INTEGER REFERENCES semesters(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_courses_semester ON courses(semester_id);

-- Backfill toàn bộ khóa học hiện có vào học kỳ hiện tại
UPDATE courses
SET semester_id = (SELECT id FROM semesters ORDER BY is_current DESC, id ASC LIMIT 1)
WHERE semester_id IS NULL;

-- Cho phép dùng lại mã môn học ở các học kỳ/năm học khác nhau, chỉ chặn trùng trong cùng 1 học kỳ
ALTER TABLE courses DROP CONSTRAINT IF EXISTS courses_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_courses_code_semester
    ON courses(code, COALESCE(semester_id, 0));
