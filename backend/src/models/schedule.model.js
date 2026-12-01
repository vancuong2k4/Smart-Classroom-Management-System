/**
 * Schedule Model - Tầng Data Access cho bảng `course_schedules` (Thời khóa biểu & Lịch học tuần).
 */
const pool = require('../config/database');

const VN_NOW_EXPR = "(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')";

const BASE_SELECT = `
    SELECT cs.id,
           cs.course_id,
           c.code AS course_code,
           c.name AS course_name,
           c.semester_id,
           sem.code AS semester_code,
           sem.name AS semester_name,
           sem.academic_year AS semester_academic_year,
           sem.is_current AS semester_is_current,
           c.total_sessions,
           c.max_absences,
           c.lecturer_id,
           u.username AS lecturer_username,
           u.full_name AS lecturer_full_name,
           (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id) AS student_count,
           cs.classroom_id,
           cl.code AS classroom_code,
           cl.name AS classroom_name,
           cl.building AS classroom_building,
           cl.floor AS classroom_floor,
           cl.capacity AS classroom_capacity,
           cl.wifi_name AS classroom_wifi_name,
           cl.ip_range::text AS classroom_ip_range,
           ST_Y(cl.location) AS classroom_latitude,
           ST_X(cl.location) AS classroom_longitude,
           cl.default_radius_meters AS classroom_radius_meters,
           cs.day_of_week,
           TO_CHAR(cs.start_time, 'HH24:MI') AS start_time,
           TO_CHAR(cs.end_time, 'HH24:MI') AS end_time,
           cs.start_period,
           cs.end_period,
           TO_CHAR(cs.effective_from, 'YYYY-MM-DD') AS effective_from,
           TO_CHAR(cs.effective_to, 'YYYY-MM-DD') AS effective_to,
           cs.note,
           cs.is_active,
           cs.created_at,
           cs.updated_at,
           act.id AS active_session_id,
           act.session_number AS active_session_number,
           act.end_time AS active_session_end_time,
           COALESCE(sess_stats.completed_sessions_count, 0)::int AS completed_sessions_count,
           LEAST(
               GREATEST(COALESCE(c.total_sessions, 10), 1),
               COALESCE(sess_stats.max_session_number, 0) + 1
           )::int AS next_session_number
    FROM course_schedules cs
    JOIN courses c ON c.id = cs.course_id
    LEFT JOIN semesters sem ON sem.id = c.semester_id
    LEFT JOIN users u ON u.id = c.lecturer_id
    LEFT JOIN classrooms cl ON cl.id = cs.classroom_id
    LEFT JOIN LATERAL (
        SELECT s.id, s.session_number, s.end_time
        FROM sessions s
        WHERE s.course_id = cs.course_id
          AND s.closed_at IS NULL
          AND NOW() < s.end_time
        ORDER BY s.start_time DESC
        LIMIT 1
    ) act ON TRUE
    LEFT JOIN LATERAL (
        SELECT COUNT(DISTINCT s_cnt.session_number) AS completed_sessions_count,
               COALESCE(MAX(s_cnt.session_number), 0) AS max_session_number
        FROM sessions s_cnt
        WHERE s_cnt.course_id = cs.course_id
    ) sess_stats ON TRUE
`;

const findAll = async ({
    courseId,
    semesterId,
    classroomId,
    lecturerId,
    studentId,
    dayOfWeek,
    building,
    isActive,
    search,
} = {}) => {
    const conditions = [];
    const values = [];

    if (courseId) {
        values.push(courseId);
        conditions.push(`cs.course_id = $${values.length}`);
    }

    if (semesterId) {
        values.push(semesterId);
        conditions.push(`c.semester_id = $${values.length}`);
    }

    if (classroomId) {
        values.push(classroomId);
        conditions.push(`cs.classroom_id = $${values.length}`);
    }

    if (lecturerId) {
        values.push(lecturerId);
        conditions.push(`c.lecturer_id = $${values.length}`);
    }

    if (studentId) {
        values.push(studentId);
        conditions.push(`EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $${values.length})`);
    }

    if (dayOfWeek) {
        values.push(dayOfWeek);
        conditions.push(`cs.day_of_week = $${values.length}`);
    }

    if (building) {
        values.push(building.trim());
        conditions.push(`LOWER(COALESCE(cl.building, '')) = LOWER($${values.length})`);
    }

    if (typeof isActive === 'boolean') {
        values.push(isActive);
        conditions.push(`cs.is_active = $${values.length}`);
    }

    if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const p = `$${values.length}`;
        conditions.push(`(
            c.code ILIKE ${p} OR
            c.name ILIKE ${p} OR
            COALESCE(u.username, '') ILIKE ${p} OR
            COALESCE(u.full_name, '') ILIKE ${p} OR
            COALESCE(cl.code, '') ILIKE ${p} OR
            COALESCE(cl.name, '') ILIKE ${p} OR
            COALESCE(cs.note, '') ILIKE ${p}
        )`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
        `${BASE_SELECT} ${whereClause} ORDER BY cs.day_of_week ASC, cs.start_time ASC, c.code ASC`,
        values
    );
    return rows;
};

const getVietnamTodayMeta = async () => {
    const { rows } = await pool.query(`
        SELECT EXTRACT(ISODOW FROM ${VN_NOW_EXPR})::int AS day_of_week,
               TO_CHAR(${VN_NOW_EXPR}, 'YYYY-MM-DD') AS date,
               TO_CHAR(${VN_NOW_EXPR}, 'HH24:MI') AS current_time
    `);
    return rows[0];
};

const findToday = async ({ lecturerId = null, studentId = null, semesterId = undefined } = {}) => {
    const conditions = [
        'cs.is_active = TRUE',
        `cs.day_of_week = EXTRACT(ISODOW FROM ${VN_NOW_EXPR})::int`,
        `(cs.effective_from IS NULL OR cs.effective_from <= ${VN_NOW_EXPR}::date)`,
        `(cs.effective_to IS NULL OR cs.effective_to >= ${VN_NOW_EXPR}::date)`,
    ];
    const values = [];

    if (semesterId && semesterId !== 'ALL') {
        values.push(Number(semesterId));
        conditions.push(`c.semester_id = $${values.length}`);
    } else if (semesterId === undefined) {
        conditions.push('(c.semester_id IS NULL OR sem.is_current = TRUE)');
    }

    if (lecturerId) {
        values.push(lecturerId);
        conditions.push(`c.lecturer_id = $${values.length}`);
    }

    if (studentId) {
        values.push(studentId);
        conditions.push(`EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $${values.length})`);
    }

    let studentJoin = `
        , NULL::text AS my_attendance_status
        , NULL::timestamptz AS my_checked_in_at
    `;
    let studentLateral = '';
    if (studentId) {
        values.push(studentId);
        const pStudent = `$${values.length}`;
        studentJoin = `
            , my_att.status::text AS my_attendance_status
            , my_att.created_at AS my_checked_in_at
        `;
        studentLateral = `
            LEFT JOIN LATERAL (
                SELECT ar.status, ar.created_at
                FROM attendance_records ar
                JOIN sessions s2 ON s2.id = ar.session_id
                WHERE ar.student_id = ${pStudent}
                  AND s2.course_id = cs.course_id
                  AND DATE(s2.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh') = ${VN_NOW_EXPR}::date
                ORDER BY ar.created_at DESC
                LIMIT 1
            ) my_att ON TRUE
        `;
    }

    const query = `
        SELECT cs.id,
               cs.course_id,
               c.code AS course_code,
               c.name AS course_name,
               c.semester_id,
               sem.code AS semester_code,
               sem.name AS semester_name,
               sem.academic_year AS semester_academic_year,
               c.total_sessions,
               c.max_absences,
               c.lecturer_id,
               u.username AS lecturer_username,
               u.full_name AS lecturer_full_name,
               (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id) AS student_count,
               cs.classroom_id,
               cl.code AS classroom_code,
               cl.name AS classroom_name,
               cl.building AS classroom_building,
               cl.floor AS classroom_floor,
               cl.wifi_name AS classroom_wifi_name,
               cl.ip_range::text AS classroom_ip_range,
               cs.day_of_week,
               TO_CHAR(cs.start_time, 'HH24:MI') AS start_time,
               TO_CHAR(cs.end_time, 'HH24:MI') AS end_time,
               cs.start_period,
               cs.end_period,
               TO_CHAR(cs.effective_from, 'YYYY-MM-DD') AS effective_from,
               TO_CHAR(cs.effective_to, 'YYYY-MM-DD') AS effective_to,
               cs.note,
               cs.is_active,
               act.id AS active_session_id,
               act.session_number AS active_session_number,
               act.end_time AS active_session_end_time,
               ts.id AS today_session_id,
               ts.session_number AS today_session_number,
               ts.today_session_status,
               COALESCE(sess_stats.completed_sessions_count, 0)::int AS completed_sessions_count,
               LEAST(
                   GREATEST(COALESCE(c.total_sessions, 10), 1),
                   COALESCE(sess_stats.max_session_number, 0) + 1
               )::int AS next_session_number,
               CASE
                   WHEN ${VN_NOW_EXPR}::time < cs.start_time THEN 'UPCOMING'
                   WHEN ${VN_NOW_EXPR}::time <= cs.end_time THEN 'ONGOING'
                   ELSE 'FINISHED'
               END AS time_state
               ${studentJoin}
        FROM course_schedules cs
        JOIN courses c ON c.id = cs.course_id
        LEFT JOIN semesters sem ON sem.id = c.semester_id
        LEFT JOIN users u ON u.id = c.lecturer_id
        LEFT JOIN classrooms cl ON cl.id = cs.classroom_id
        LEFT JOIN LATERAL (
            SELECT s.id, s.session_number, s.end_time
            FROM sessions s
            WHERE s.course_id = cs.course_id
              AND s.closed_at IS NULL
              AND NOW() < s.end_time
            ORDER BY s.start_time DESC
            LIMIT 1
        ) act ON TRUE
        LEFT JOIN LATERAL (
            SELECT s.id,
                   s.session_number,
                   CASE
                       WHEN s.closed_at IS NOT NULL THEN 'CLOSED'
                       WHEN NOW() < s.end_time THEN 'ACTIVE'
                       ELSE 'EXPIRED'
                   END AS today_session_status
            FROM sessions s
            WHERE s.course_id = cs.course_id
              AND DATE(s.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh') = ${VN_NOW_EXPR}::date
            ORDER BY (CASE WHEN s.closed_at IS NULL AND NOW() < s.end_time THEN 0 ELSE 1 END) ASC,
                     s.start_time DESC
            LIMIT 1
        ) ts ON TRUE
        LEFT JOIN LATERAL (
            SELECT COUNT(DISTINCT s_cnt.session_number) AS completed_sessions_count,
                   COALESCE(MAX(s_cnt.session_number), 0) AS max_session_number
            FROM sessions s_cnt
            WHERE s_cnt.course_id = cs.course_id
        ) sess_stats ON TRUE
        ${studentLateral}
        WHERE ${conditions.join(' AND ')}
        ORDER BY cs.start_time ASC, c.code ASC
    `;

    const { rows } = await pool.query(query, values);
    return rows;
};

const findById = async (id, db = pool) => {
    const { rows } = await db.query(`${BASE_SELECT} WHERE cs.id = $1`, [id]);
    return rows[0] || null;
};

/**
 * Tìm tất cả các lịch đang hoạt động bị trùng thời gian vào cùng thứ và hiệu lực ngày
 * với ít nhất 1 trong các tiêu chí: cùng phòng học, cùng giảng viên, hoặc cùng môn học.
 */
const findOverlappingSchedules = async ({
    courseId,
    semesterId = null,
    classroomId = null,
    lecturerId = null,
    dayOfWeek,
    startTime,
    endTime,
    effectiveFrom = null,
    effectiveTo = null,
    excludeId = null,
}) => {
    const values = [dayOfWeek, startTime, endTime, effectiveFrom, effectiveTo, courseId, semesterId];
    const matchClauses = ['cs.course_id = $6'];

    if (classroomId) {
        values.push(classroomId);
        matchClauses.push(`cs.classroom_id = $${values.length}`);
    }

    if (lecturerId) {
        values.push(lecturerId);
        matchClauses.push(`c.lecturer_id = $${values.length}`);
    }

    let excludeClause = '';
    if (excludeId) {
        values.push(excludeId);
        excludeClause = `AND cs.id <> $${values.length}`;
    }

    const query = `
        SELECT cs.id,
               cs.course_id,
               c.code AS course_code,
               c.name AS course_name,
               c.semester_id,
               c.lecturer_id,
               u.username AS lecturer_username,
               u.full_name AS lecturer_full_name,
               cs.classroom_id,
               cl.code AS classroom_code,
               cl.name AS classroom_name,
               cs.day_of_week,
               TO_CHAR(cs.start_time, 'HH24:MI') AS start_time,
               TO_CHAR(cs.end_time, 'HH24:MI') AS end_time,
               cs.start_period,
               cs.end_period,
               TO_CHAR(cs.effective_from, 'YYYY-MM-DD') AS effective_from,
               TO_CHAR(cs.effective_to, 'YYYY-MM-DD') AS effective_to
        FROM course_schedules cs
        JOIN courses c ON c.id = cs.course_id
        LEFT JOIN users u ON u.id = c.lecturer_id
        LEFT JOIN classrooms cl ON cl.id = cs.classroom_id
        WHERE cs.is_active = TRUE
          AND c.semester_id IS NOT DISTINCT FROM $7
          AND cs.day_of_week = $1
          AND cs.start_time < $3::time
          AND cs.end_time > $2::time
          AND COALESCE(cs.effective_from, '-infinity'::date) <= COALESCE($5::date, 'infinity'::date)
          AND COALESCE(cs.effective_to, 'infinity'::date) >= COALESCE($4::date, '-infinity'::date)
          AND (${matchClauses.join(' OR ')})
          ${excludeClause}
        ORDER BY cs.start_time ASC
    `;

    const { rows } = await pool.query(query, values);
    return rows;
};

const create = async ({
    courseId,
    classroomId = null,
    dayOfWeek,
    startTime,
    endTime,
    startPeriod = null,
    endPeriod = null,
    effectiveFrom = null,
    effectiveTo = null,
    note = null,
    isActive = true,
}) => {
    const { rows } = await pool.query(
        `INSERT INTO course_schedules (
            course_id, classroom_id, day_of_week, start_time, end_time,
            start_period, end_period, effective_from, effective_to, note, is_active
        )
        VALUES ($1, $2, $3, $4::time, $5::time, $6, $7, $8::date, $9::date, $10, $11)
        RETURNING id`,
        [
            courseId,
            classroomId,
            dayOfWeek,
            startTime,
            endTime,
            startPeriod,
            endPeriod,
            effectiveFrom,
            effectiveTo,
            note,
            isActive,
        ]
    );
    return rows[0].id;
};

const update = async (id, fields) => {
    const columnMap = {
        courseId: { col: 'course_id', cast: '' },
        classroomId: { col: 'classroom_id', cast: '' },
        dayOfWeek: { col: 'day_of_week', cast: '' },
        startTime: { col: 'start_time', cast: '::time' },
        endTime: { col: 'end_time', cast: '::time' },
        startPeriod: { col: 'start_period', cast: '' },
        endPeriod: { col: 'end_period', cast: '' },
        effectiveFrom: { col: 'effective_from', cast: '::date' },
        effectiveTo: { col: 'effective_to', cast: '::date' },
        note: { col: 'note', cast: '' },
        isActive: { col: 'is_active', cast: '' },
    };

    const setClauses = [];
    const values = [];

    for (const [key, spec] of Object.entries(columnMap)) {
        if (fields[key] !== undefined) {
            values.push(fields[key]);
            setClauses.push(`${spec.col} = $${values.length}${spec.cast}`);
        }
    }

    if (setClauses.length === 0) return false;

    setClauses.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    const { rowCount } = await pool.query(
        `UPDATE course_schedules SET ${setClauses.join(', ')} WHERE id = $${values.length}`,
        values
    );
    return rowCount > 0;
};

const remove = async (id) => {
    const { rowCount } = await pool.query('DELETE FROM course_schedules WHERE id = $1', [id]);
    return rowCount > 0;
};

module.exports = {
    findAll,
    getVietnamTodayMeta,
    findToday,
    findById,
    findOverlappingSchedules,
    create,
    update,
    remove,
};
