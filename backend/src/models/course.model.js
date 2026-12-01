/**
 * Course Model - Tầng Data Access cho bảng `courses`.
 */
const pool = require('../config/database');

/**
 * Câu SELECT gốc: kèm username giảng viên, sĩ số lớp, tổng số buổi và số buổi vắng tối đa
 * để Frontend hiển thị luôn mà không phải gọi thêm API.
 */
const BASE_SELECT = `
    SELECT c.id,
           c.code,
           c.name,
           c.semester_id,
           sem.code AS semester_code,
           sem.name AS semester_name,
           sem.academic_year AS semester_academic_year,
           sem.is_current AS semester_is_current,
           c.lecturer_id,
           u.username AS lecturer_username,
           u.full_name AS lecturer_full_name,
           c.default_classroom_id,
           cl.code AS classroom_code,
           cl.name AS classroom_name,
           cl.building AS classroom_building,
           cl.wifi_name AS classroom_wifi_name,
           cl.ip_range::text AS classroom_ip_range,
           ST_Y(cl.location) AS classroom_latitude,
           ST_X(cl.location) AS classroom_longitude,
           cl.default_radius_meters AS classroom_radius_meters,
           (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id) AS student_count,
           c.total_sessions,
           c.max_absences,
           COALESCE(
               (
                   SELECT json_agg(
                       json_build_object(
                           'id', cs.id,
                           'day_of_week', cs.day_of_week,
                           'start_time', TO_CHAR(cs.start_time, 'HH24:MI'),
                           'end_time', TO_CHAR(cs.end_time, 'HH24:MI'),
                           'start_period', cs.start_period,
                           'end_period', cs.end_period,
                           'classroom_id', cs.classroom_id,
                           'classroom_code', scl.code,
                           'classroom_name', scl.name
                       )
                       ORDER BY cs.day_of_week ASC, cs.start_time ASC
                   )
                   FROM course_schedules cs
                   LEFT JOIN classrooms scl ON scl.id = cs.classroom_id
                   WHERE cs.course_id = c.id AND cs.is_active = TRUE
               ),
               '[]'::json
           ) AS weekly_schedules,
           c.created_at
    FROM courses c
    LEFT JOIN semesters sem ON sem.id = c.semester_id
    LEFT JOIN users u ON u.id = c.lecturer_id
    LEFT JOIN classrooms cl ON cl.id = c.default_classroom_id
`;

/**
 * Ánh xạ field (camelCase hoặc snake_case) -> tên cột DB.
 * Chỉ các cột trong whitelist này mới được phép UPDATE => an toàn khi ghép chuỗi SQL động.
 */
const UPDATABLE_COLUMNS = {
    code: 'code',
    name: 'name',
    semesterId: 'semester_id',
    semester_id: 'semester_id',
    lecturerId: 'lecturer_id',
    lecturer_id: 'lecturer_id',
    defaultClassroomId: 'default_classroom_id',
    default_classroom_id: 'default_classroom_id',
    totalSessions: 'total_sessions',
    total_sessions: 'total_sessions',
    maxAbsences: 'max_absences',
    max_absences: 'max_absences',
};

const findById = async (id) => {
    const { rows } = await pool.query(`${BASE_SELECT} WHERE c.id = $1`, [id]);
    return rows[0] || null;
};

const findAll = async ({ semesterId } = {}) => {
    const conditions = [];
    const values = [];
    if (semesterId) {
        values.push(semesterId);
        conditions.push(`c.semester_id = $${values.length}`);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(`${BASE_SELECT} ${whereClause} ORDER BY c.created_at DESC`, values);
    return rows;
};

const findByLecturer = async (lecturerId, { semesterId } = {}) => {
    const conditions = ['c.lecturer_id = $1'];
    const values = [lecturerId];
    if (semesterId) {
        values.push(semesterId);
        conditions.push(`c.semester_id = $${values.length}`);
    }
    const { rows } = await pool.query(
        `${BASE_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY c.created_at DESC`,
        values
    );
    return rows;
};

const findByStudent = async (studentId, { semesterId } = {}) => {
    const conditions = ['EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $1)'];
    const values = [studentId];
    if (semesterId) {
        values.push(semesterId);
        conditions.push(`c.semester_id = $${values.length}`);
    }
    const { rows } = await pool.query(
        `${BASE_SELECT}
         WHERE ${conditions.join(' AND ')}
         ORDER BY c.created_at DESC`,
        values
    );
    return rows;
};

/**
 * @returns {Promise<number>} id của lớp vừa tạo
 */
const create = async ({ code, name, semesterId = null, lecturerId, defaultClassroomId = null, totalSessions = 10, maxAbsences = 2 }) => {
    const { rows } = await pool.query(
        `INSERT INTO courses (code, name, semester_id, lecturer_id, default_classroom_id, total_sessions, max_absences)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [code, name, semesterId, lecturerId, defaultClassroomId, totalSessions, maxAbsences]
    );
    return rows[0].id;
};

/**
 * Cập nhật một phần (PATCH): chỉ các field có giá trị !== undefined mới được cập nhật.
 * @returns {Promise<boolean>} true nếu có bản ghi được cập nhật
 */
const update = async (id, fields) => {
    const setClauses = [];
    const values = [];
    const handledColumns = new Set();

    for (const [field, column] of Object.entries(UPDATABLE_COLUMNS)) {
        if (fields[field] !== undefined && !handledColumns.has(column)) {
            handledColumns.add(column);
            values.push(fields[field]);
            setClauses.push(`${column} = $${values.length}`);
        }
    }
    if (setClauses.length === 0) return false;

    values.push(id);
    const { rowCount } = await pool.query(
        `UPDATE courses SET ${setClauses.join(', ')} WHERE id = $${values.length}`,
        values
    );
    return rowCount > 0;
};

/**
 * @returns {Promise<boolean>} true nếu xóa thành công
 */
const remove = async (id) => {
    const { rowCount } = await pool.query('DELETE FROM courses WHERE id = $1', [id]);
    return rowCount > 0;
};

module.exports = {
    findById,
    findAll,
    findByLecturer,
    findByStudent,
    create,
    update,
    remove,
};
