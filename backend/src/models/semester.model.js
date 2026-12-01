/**
 * Semester Model - Tầng Data Access cho bảng `semesters` (Quản lý Học kỳ & Niên khóa).
 */
const pool = require('../config/database');

const BASE_SELECT = `
    SELECT sem.id,
           sem.code,
           sem.name,
           sem.academic_year,
           TO_CHAR(sem.start_date, 'YYYY-MM-DD') AS start_date,
           TO_CHAR(sem.end_date, 'YYYY-MM-DD') AS end_date,
           sem.is_current,
           sem.is_active,
           sem.description,
           sem.created_at,
           sem.updated_at,
           (SELECT COUNT(*)::int FROM courses c WHERE c.semester_id = sem.id) AS course_count,
           (
               SELECT COUNT(*)::int
               FROM course_schedules cs
               JOIN courses c ON c.id = cs.course_id
               WHERE c.semester_id = sem.id AND cs.is_active = TRUE
           ) AS schedule_count
    FROM semesters sem
`;

const findAll = async ({ isActive } = {}) => {
    const conditions = [];
    const values = [];

    if (typeof isActive === 'boolean') {
        values.push(isActive);
        conditions.push(`sem.is_active = $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
        `${BASE_SELECT} ${whereClause}
         ORDER BY sem.is_current DESC, sem.start_date DESC NULLS LAST, sem.id DESC`,
        values
    );
    return rows;
};

const findById = async (id, db = pool) => {
    const { rows } = await db.query(`${BASE_SELECT} WHERE sem.id = $1`, [id]);
    return rows[0] || null;
};

const findCurrent = async (db = pool) => {
    const { rows } = await db.query(
        `${BASE_SELECT}
         WHERE sem.is_current = TRUE OR sem.is_active = TRUE
         ORDER BY sem.is_current DESC, sem.start_date DESC NULLS LAST, sem.id DESC
         LIMIT 1`
    );
    return rows[0] || null;
};

const clearCurrent = async (db = pool) => {
    await db.query(
        `UPDATE semesters
         SET is_current = FALSE, updated_at = CURRENT_TIMESTAMP
         WHERE is_current = TRUE`
    );
};

const setCurrent = async (id, db = pool) => {
    const { rowCount } = await db.query(
        `UPDATE semesters
         SET is_current = TRUE, is_active = TRUE, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [id]
    );
    return rowCount > 0;
};

const create = async ({
    code,
    name,
    academicYear,
    startDate = null,
    endDate = null,
    isCurrent = false,
    isActive = true,
    description = null,
}, db = pool) => {
    const { rows } = await db.query(
        `INSERT INTO semesters (
            code, name, academic_year, start_date, end_date, is_current, is_active, description
        )
        VALUES ($1, $2, $3, $4::date, $5::date, $6, $7, $8)
        RETURNING id`,
        [code, name, academicYear, startDate, endDate, isCurrent, isActive, description]
    );
    return rows[0].id;
};

const update = async (id, fields, db = pool) => {
    const columnMap = {
        code: { col: 'code', cast: '' },
        name: { col: 'name', cast: '' },
        academicYear: { col: 'academic_year', cast: '' },
        startDate: { col: 'start_date', cast: '::date' },
        endDate: { col: 'end_date', cast: '::date' },
        isCurrent: { col: 'is_current', cast: '' },
        isActive: { col: 'is_active', cast: '' },
        description: { col: 'description', cast: '' },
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

    const { rowCount } = await db.query(
        `UPDATE semesters SET ${setClauses.join(', ')} WHERE id = $${values.length}`,
        values
    );
    return rowCount > 0;
};

const remove = async (id) => {
    const { rowCount } = await pool.query('DELETE FROM semesters WHERE id = $1', [id]);
    return rowCount > 0;
};

module.exports = {
    findAll,
    findById,
    findCurrent,
    clearCurrent,
    setCurrent,
    create,
    update,
    remove,
};
