-- T023: Bảng nhật ký chỉnh sửa điểm danh thủ công (Audit Log)
-- Ghi lại toàn bộ thao tác ghi đè trạng thái của Giảng viên / Admin để đảm bảo tính minh bạch.

CREATE TABLE IF NOT EXISTS attendance_audit_logs (
    id SERIAL PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    changed_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    old_status attendance_status NOT NULL,
    new_status attendance_status NOT NULL,
    reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_session_id ON attendance_audit_logs(session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_course_id ON attendance_audit_logs(course_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_student_id ON attendance_audit_logs(student_id, created_at DESC);
