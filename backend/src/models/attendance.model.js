const pool = require('../config/database');

/**
 * Lấy thông tin phiên kèm theo khoảng cách và kiểm tra IP (Thực thi ngay trên Database).
 * - ST_DistanceSphere: Tính khoảng cách đường chim bay (mét) giữa 2 toạ độ GPS.
 * - Toán tử <<=: Kiểm tra xem IP của SV có nằm trong mạng CIDR của lớp không.
 */
const checkSessionContext = async (sessionId, lon, lat, ipAddress) => {
    try {
        const { rows } = await pool.query(`
            SELECT
                s.id,
                s.course_id,
                s.session_number,
                c.code AS course_code,
                c.name AS course_name,
                s.start_time,
                s.end_time,
                s.closed_at,
                s.radius_meters,
                s.late_after_minutes,
                ST_DistanceSphere(s.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)) AS distance_meters,
                (s.ip_range = '0.0.0.0/0'::cidr OR s.ip_range = '::/0'::cidr OR (family($3::inet) = family(s.ip_range) AND $3::inet <<= s.ip_range)) AS is_ip_valid,
                CASE
                    WHEN s.closed_at IS NOT NULL THEN 'CLOSED'
                    WHEN NOW() < s.end_time      THEN 'ACTIVE'
                    ELSE 'EXPIRED'
                END AS session_status
            FROM sessions s
            JOIN courses c ON c.id = s.course_id
            WHERE s.id = $4
        `, [lon, lat, ipAddress, sessionId]);
        return rows[0] || null;
    } catch (err) {
        if (err.code === '22P02') { 
            throw new Error('Invalid IP address format for DB');
        }
        throw err;
    }
};

/**
 * Lưu kết quả điểm danh. Sử dụng UPSERT (ON CONFLICT DO UPDATE).
 * Nếu sinh viên quét lại (cải thiện khoảng cách), dữ liệu sẽ được cập nhật.
 */
const upsertRecord = async ({ sessionId, studentId, lon, lat, ipAddress, status }) => {
    const { rows } = await pool.query(`
        INSERT INTO attendance_records (session_id, student_id, scanned_location, scanned_ip, status)
        VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326), $5::inet, $6)
        ON CONFLICT (session_id, student_id)
        DO UPDATE SET
            scanned_location = EXCLUDED.scanned_location,
            scanned_ip = EXCLUDED.scanned_ip,
            status = EXCLUDED.status,
            created_at = NOW()
        RETURNING *;
    `, [sessionId, studentId, lon, lat, ipAddress, status]);
    return rows[0];
};

/**
 * Lấy danh sách sinh viên đã điểm danh cho một phiên.
 */
const findBySession = async (sessionId) => {
    const { rows } = await pool.query(`
        SELECT a.id, a.student_id, u.username,
               ST_Y(a.scanned_location) as lat, ST_X(a.scanned_location) as lon,
               a.scanned_ip::text as ip_address, a.status, a.created_at
        FROM attendance_records a
        JOIN users u ON u.id = a.student_id
        WHERE a.session_id = $1
        ORDER BY a.created_at DESC
    `, [sessionId]);
    return rows;
};

/**
 * Lấy danh sách 100% sĩ số lớp của phiên điểm danh,
 * bao gồm cả sinh viên vắng mặt (ABSENT), có phép (EXCUSED), có mặt, muộn và lỗi vị trí,
 * kèm thông tin nhật ký chỉnh sửa thủ công mới nhất (nếu có).
 */
const getFullSessionRoster = async (sessionId) => {
    const { rows } = await pool.query(`
        SELECT
            u.id AS student_id,
            u.username,
            u.full_name,
            u.email,
            a.id AS record_id,
            COALESCE(a.status, 'ABSENT') AS status,
            a.created_at AS scanned_at,
            ST_Y(a.scanned_location) AS lat,
            ST_X(a.scanned_location) AS lon,
            a.scanned_ip::text AS ip_address,
            CASE
                WHEN a.scanned_location IS NOT NULL THEN
                    ROUND(ST_DistanceSphere(s.location, a.scanned_location)::numeric, 0)::int
                ELSE NULL
            END AS distance_meters,
            COALESCE(audit_summary.override_count, 0)::int AS override_count,
            audit_summary.last_override_reason,
            audit_summary.last_override_at,
            audit_summary.last_override_by_name
        FROM sessions s
        JOIN enrollments e ON e.course_id = s.course_id
        JOIN users u ON u.id = e.student_id
        LEFT JOIN attendance_records a ON a.session_id = s.id AND a.student_id = u.id
        LEFT JOIN LATERAL (
            SELECT
                (SELECT COUNT(*) FROM attendance_audit_logs l2 WHERE l2.session_id = s.id AND l2.student_id = u.id) AS override_count,
                l.reason AS last_override_reason,
                l.created_at AS last_override_at,
                COALESCE(NULLIF(TRIM(cb.full_name), ''), cb.username) AS last_override_by_name
            FROM attendance_audit_logs l
            JOIN users cb ON cb.id = l.changed_by
            WHERE l.session_id = s.id AND l.student_id = u.id
            ORDER BY l.created_at DESC, l.id DESC
            LIMIT 1
        ) audit_summary ON TRUE
        WHERE s.id = $1
        ORDER BY
            CASE COALESCE(a.status, 'ABSENT')
                WHEN 'PRESENT' THEN 1
                WHEN 'LATE' THEN 2
                WHEN 'EXCUSED' THEN 3
                WHEN 'INVALID_LOCATION' THEN 4
                ELSE 5
            END,
            u.username ASC;
    `, [sessionId]);
    return rows;
};

/**
 * Khóa bản ghi điểm danh của 1 SV trong phiên để đọc trạng thái cũ an toàn trước khi ghi đè.
 */
const findBySessionAndStudentForUpdate = async (sessionId, studentId, db = pool) => {
    const { rows } = await db.query(
        `SELECT id, session_id, student_id, status, scanned_location, scanned_ip, created_at
         FROM attendance_records
         WHERE session_id = $1 AND student_id = $2
         FOR UPDATE`,
        [sessionId, studentId]
    );
    return rows[0] || null;
};

/**
 * Ghi đè trạng thái điểm danh thủ công.
 * Giữ nguyên tọa độ GPS và IP gốc nếu SV đã từng quét QR trước đó (chỉ cập nhật status).
 */
const upsertManualRecord = async ({ sessionId, studentId, status }, db = pool) => {
    const { rows } = await db.query(
        `INSERT INTO attendance_records (session_id, student_id, status)
         VALUES ($1, $2, $3::attendance_status)
         ON CONFLICT (session_id, student_id)
         DO UPDATE SET
             status = EXCLUDED.status,
             created_at = CASE
                 WHEN attendance_records.scanned_location IS NULL THEN NOW()
                 ELSE attendance_records.created_at
             END
         RETURNING *;`,
        [sessionId, studentId, status]
    );
    return rows[0];
};

const AUDIT_LOG_BASE_SELECT = `
    SELECT
        l.id,
        l.session_id,
        s.session_number,
        l.course_id,
        l.student_id,
        st.username AS student_username,
        st.full_name AS student_full_name,
        l.changed_by,
        cb.username AS changed_by_username,
        cb.full_name AS changed_by_full_name,
        cb.role AS changed_by_role,
        l.old_status,
        l.new_status,
        l.reason,
        l.created_at
    FROM attendance_audit_logs l
    JOIN sessions s ON s.id = l.session_id
    JOIN users st ON st.id = l.student_id
    JOIN users cb ON cb.id = l.changed_by
`;

const createAuditLog = async ({ sessionId, studentId, courseId, changedBy, oldStatus, newStatus, reason }, db = pool) => {
    const { rows } = await db.query(
        `INSERT INTO attendance_audit_logs
            (session_id, student_id, course_id, changed_by, old_status, new_status, reason)
         VALUES ($1, $2, $3, $4, $5::attendance_status, $6::attendance_status, $7)
         RETURNING *;`,
        [sessionId, studentId, courseId, changedBy, oldStatus, newStatus, reason]
    );
    return rows[0];
};

const findAuditLogsBySession = async (sessionId) => {
    const { rows } = await pool.query(
        `${AUDIT_LOG_BASE_SELECT}
         WHERE l.session_id = $1
         ORDER BY l.created_at DESC, l.id DESC`,
        [sessionId]
    );
    return rows;
};

const findAuditLogsByCourse = async (courseId) => {
    const { rows } = await pool.query(
        `${AUDIT_LOG_BASE_SELECT}
         WHERE l.course_id = $1
         ORDER BY l.created_at DESC, l.id DESC`,
        [courseId]
    );
    return rows;
};

module.exports = {
    checkSessionContext,
    upsertRecord,
    findBySession,
    getFullSessionRoster,
    findBySessionAndStudentForUpdate,
    upsertManualRecord,
    createAuditLog,
    findAuditLogsBySession,
    findAuditLogsByCourse,
};
