const pool = require('../config/database');

/**
 * Lấy thống kê điểm danh của toàn bộ sinh viên trong một lớp.
 * Bao gồm: Có mặt, Đi muộn, Nghỉ có phép (EXCUSED), Gian lận/Lỗi vị trí, Vắng không phép,
 * và Cảnh báo cấm thi (is_banned khi vắng > max_absences).
 */
const getCourseReport = async (courseId) => {
    const query = `
        WITH course_sessions AS (
            SELECT id, session_number FROM sessions WHERE course_id = $1
        ),
        session_count AS (
            SELECT COUNT(DISTINCT session_number) AS total_sessions FROM course_sessions
        ),
        student_attendance AS (
            SELECT
                a.student_id,
                COUNT(DISTINCT cs.session_number) FILTER (WHERE a.status = 'PRESENT') AS present_count,
                COUNT(DISTINCT cs.session_number) FILTER (WHERE a.status = 'LATE') AS late_count,
                COUNT(DISTINCT cs.session_number) FILTER (WHERE a.status = 'EXCUSED') AS excused_count,
                COUNT(DISTINCT cs.session_number) FILTER (WHERE a.status = 'INVALID_LOCATION') AS invalid_count
            FROM attendance_records a
            JOIN course_sessions cs ON cs.id = a.session_id
            GROUP BY a.student_id
        )
        SELECT
            u.id AS student_id,
            u.username,
            u.full_name,
            u.email,
            COALESCE(sa.present_count, 0)::int AS present_count,
            COALESCE(sa.late_count, 0)::int AS late_count,
            COALESCE(sa.excused_count, 0)::int AS excused_count,
            COALESCE(sa.invalid_count, 0)::int AS invalid_count,
            COALESCE((SELECT total_sessions FROM session_count), 0)::int AS held_sessions,
            c.total_sessions::int AS total_sessions,
            c.max_absences::int AS max_absences,
            GREATEST(0, (
                COALESCE((SELECT total_sessions FROM session_count), 0) 
                - COALESCE(sa.present_count, 0) 
                - COALESCE(sa.late_count, 0)
                - COALESCE(sa.excused_count, 0)
            ))::int AS absent_count,
            (
                GREATEST(0, (
                    COALESCE((SELECT total_sessions FROM session_count), 0) 
                    - COALESCE(sa.present_count, 0) 
                    - COALESCE(sa.late_count, 0)
                    - COALESCE(sa.excused_count, 0)
                )) > c.max_absences
            ) AS is_banned
        FROM enrollments e
        JOIN users u ON u.id = e.student_id
        JOIN courses c ON c.id = e.course_id
        LEFT JOIN student_attendance sa ON sa.student_id = u.id
        WHERE e.course_id = $1
        ORDER BY u.username;
    `;
    const { rows } = await pool.query(query, [courseId]);
    return rows;
};

/**
 * Lấy lịch sử điểm danh chi tiết của một sinh viên cụ thể.
 * Có thể lọc theo courseId (nếu truyền vào) hoặc lấy tất cả các lớp.
 */
const getStudentHistory = async (studentId, courseId = null, semesterId = null) => {
    const params = [studentId];
    const filters = [];
    
    if (courseId) {
        params.push(courseId);
        filters.push(`c.id = $${params.length}`);
    }
    if (semesterId) {
        params.push(semesterId);
        filters.push(`c.semester_id = $${params.length}`);
    }
    const extraFilter = filters.length > 0 ? `AND ${filters.join(' AND ')}` : '';

    const query = `
        SELECT
            c.id AS course_id,
            c.code AS course_code,
            c.name AS course_name,
            c.semester_id,
            sem.name AS semester_name,
            sem.academic_year AS semester_academic_year,
            c.total_sessions::int AS total_sessions,
            c.max_absences::int AS max_absences,
            s.id AS session_id,
            s.session_number,
            s.start_time,
            COALESCE(a.status, 'ABSENT') AS status,
            a.scanned_ip::text AS ip_address,
            a.created_at AS checked_in_at
        FROM sessions s
        JOIN courses c ON c.id = s.course_id
        LEFT JOIN semesters sem ON sem.id = c.semester_id
        -- Chỉ lấy những lớp mà SV này có đăng ký
        JOIN enrollments e ON e.course_id = c.id AND e.student_id = $1
        -- LEFT JOIN với bảng điểm danh để xem trạng thái (nếu NULL nghĩa là vắng)
        LEFT JOIN attendance_records a ON a.session_id = s.id AND a.student_id = $1
        WHERE 1=1 ${extraFilter}
        ORDER BY s.start_time DESC;
    `;
    
    const { rows } = await pool.query(query, params);
    return rows;
};

module.exports = {
    getCourseReport,
    getStudentHistory
};
