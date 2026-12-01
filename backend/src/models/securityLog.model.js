/**
 * SecurityLog Model - Tầng Data Access cho Trung Tâm Giám Sát & Nhật Ký Bảo Mật (T026).
 */
const net = require('net');
const pool = require('../config/database');

const FRAUD_EVENT_TYPES = [
    'DEVICE_MISMATCH',
    'INVALID_IP',
    'OUT_OF_GPS_RANGE',
    'EXPIRED_QR',
    'LOCKED_ACCOUNT_ATTEMPT',
    'NOT_ENROLLED_ATTEMPT',
];

const createLog = async ({
    eventType,
    severity = 'MEDIUM',
    userId = null,
    actorId = null,
    courseId = null,
    sessionId = null,
    ipAddress = null,
    deviceId = null,
    registeredDeviceId = null,
    distanceMeters = null,
    allowedRadiusMeters = null,
    latitude = null,
    longitude = null,
    details,
    metadata = null,
}) => {
    const cleanIp = ipAddress && net.isIP(String(ipAddress).trim()) ? String(ipAddress).trim() : null;
    const hasCoords = typeof latitude === 'number' && typeof longitude === 'number'
        && Number.isFinite(latitude) && Number.isFinite(longitude);

    const locationExpr = hasCoords
        ? 'ST_SetSRID(ST_MakePoint($13, $14), 4326)'
        : 'NULL';

    const params = [
        eventType,
        severity,
        userId,
        actorId,
        courseId,
        sessionId,
        cleanIp,
        deviceId,
        registeredDeviceId,
        distanceMeters !== null && distanceMeters !== undefined ? Number(distanceMeters) : null,
        allowedRadiusMeters !== null && allowedRadiusMeters !== undefined ? Number(allowedRadiusMeters) : null,
        details,
    ];

    if (hasCoords) {
        params.push(longitude, latitude);
    }

    const metaIdx = `$${params.length + 1}`;
    params.push(metadata ? JSON.stringify(metadata) : null);

    const { rows } = await pool.query(
        `INSERT INTO security_logs (
            event_type, severity, user_id, actor_id, course_id, session_id,
            ip_address, device_id, registered_device_id, distance_meters,
            allowed_radius_meters, details, location, metadata
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::inet, $8, $9, $10, $11, $12, ${locationExpr}, ${metaIdx}::jsonb)
        RETURNING id, event_type, severity, created_at`,
        params
    );
    return rows[0];
};

const recordSafe = async (payload) => {
    try {
        return await createLog(payload);
    } catch (err) {
        console.error('[SecurityLog] Lỗi ghi nhật ký bảo mật (non-blocking):', err.message);
        return null;
    }
};

const buildSecurityWhere = ({ lecturerId, semesterId, eventType, severity, courseId, search, days }) => {
    const conditions = [];
    const values = [];

    if (lecturerId) {
        values.push(lecturerId);
        conditions.push(`c.lecturer_id = $${values.length}`);
    }

    if (semesterId) {
        values.push(Number(semesterId));
        conditions.push(`c.semester_id = $${values.length}`);
    }

    if (eventType && eventType !== 'ALL') {
        values.push(eventType);
        conditions.push(`sl.event_type = $${values.length}`);
    }

    if (severity && severity !== 'ALL') {
        values.push(severity);
        conditions.push(`sl.severity = $${values.length}`);
    }

    if (courseId) {
        values.push(Number(courseId));
        conditions.push(`sl.course_id = $${values.length}`);
    }

    if (days && Number(days) > 0) {
        values.push(Number(days));
        conditions.push(`sl.created_at >= NOW() - make_interval(days => $${values.length})`);
    }

    if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const p = `$${values.length}`;
        conditions.push(`(
            COALESCE(u.username, '') ILIKE ${p} OR
            COALESCE(u.full_name, '') ILIKE ${p} OR
            COALESCE(c.code, '') ILIKE ${p} OR
            COALESCE(c.name, '') ILIKE ${p} OR
            COALESCE(sl.ip_address::text, '') ILIKE ${p} OR
            COALESCE(sl.device_id, '') ILIKE ${p} OR
            sl.details ILIKE ${p}
        )`);
    }

    return {
        whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
        values,
    };
};

const findSecurityLogs = async ({ lecturerId = null, semesterId = null, eventType, severity, courseId, search, days, limit = 50, offset = 0 } = {}) => {
    const { whereClause, values } = buildSecurityWhere({ lecturerId, semesterId, eventType, severity, courseId, search, days });

    const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total
         FROM security_logs sl
         LEFT JOIN users u ON u.id = sl.user_id
         LEFT JOIN courses c ON c.id = sl.course_id
         ${whereClause}`,
        values
    );

    const limitParam = `$${values.length + 1}`;
    const offsetParam = `$${values.length + 2}`;

    const { rows } = await pool.query(
        `SELECT
            sl.id,
            sl.event_type,
            sl.severity,
            sl.user_id,
            u.username AS user_username,
            u.full_name AS user_full_name,
            u.is_locked AS user_is_locked,
            u.device_id AS user_current_device_id,
            sl.actor_id,
            act.username AS actor_username,
            act.full_name AS actor_full_name,
            sl.course_id,
            c.code AS course_code,
            c.name AS course_name,
            sl.session_id,
            s.session_number,
            host(sl.ip_address) AS ip_address,
            sl.device_id,
            sl.registered_device_id,
            sl.distance_meters,
            sl.allowed_radius_meters,
            ST_Y(sl.location) AS latitude,
            ST_X(sl.location) AS longitude,
            sl.details,
            sl.metadata,
            sl.created_at
         FROM security_logs sl
         LEFT JOIN users u ON u.id = sl.user_id
         LEFT JOIN users act ON act.id = sl.actor_id
         LEFT JOIN courses c ON c.id = sl.course_id
         LEFT JOIN sessions s ON s.id = sl.session_id
         ${whereClause}
         ORDER BY sl.created_at DESC, sl.id DESC
         LIMIT ${limitParam} OFFSET ${offsetParam}`,
        [...values, Number(limit), Number(offset)]
    );

    return {
        logs: rows,
        total: countRes.rows[0]?.total || 0,
    };
};

const findGlobalAuditLogs = async ({ lecturerId = null, semesterId = null, courseId, search, days, limit = 50, offset = 0 } = {}) => {
    const conditions = [];
    const values = [];

    if (lecturerId) {
        values.push(lecturerId);
        conditions.push(`c.lecturer_id = $${values.length}`);
    }
    if (semesterId) {
        values.push(Number(semesterId));
        conditions.push(`c.semester_id = $${values.length}`);
    }
    if (courseId) {
        values.push(Number(courseId));
        conditions.push(`l.course_id = $${values.length}`);
    }
    if (days && Number(days) > 0) {
        values.push(Number(days));
        conditions.push(`l.created_at >= NOW() - make_interval(days => $${values.length})`);
    }
    if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const p = `$${values.length}`;
        conditions.push(`(
            COALESCE(st.username, '') ILIKE ${p} OR
            COALESCE(st.full_name, '') ILIKE ${p} OR
            COALESCE(cb.username, '') ILIKE ${p} OR
            COALESCE(cb.full_name, '') ILIKE ${p} OR
            COALESCE(c.code, '') ILIKE ${p} OR
            l.reason ILIKE ${p}
        )`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total
         FROM attendance_audit_logs l
         JOIN courses c ON c.id = l.course_id
         JOIN users st ON st.id = l.student_id
         JOIN users cb ON cb.id = l.changed_by
         ${whereClause}`,
        values
    );

    const limitParam = `$${values.length + 1}`;
    const offsetParam = `$${values.length + 2}`;

    const { rows } = await pool.query(
        `SELECT
            l.id,
            l.session_id,
            s.session_number,
            l.course_id,
            c.code AS course_code,
            c.name AS course_name,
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
         JOIN courses c ON c.id = l.course_id
         JOIN sessions s ON s.id = l.session_id
         JOIN users st ON st.id = l.student_id
         JOIN users cb ON cb.id = l.changed_by
         ${whereClause}
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT ${limitParam} OFFSET ${offsetParam}`,
        [...values, Number(limit), Number(offset)]
    );

    return {
        logs: rows,
        total: countRes.rows[0]?.total || 0,
    };
};

const getOverviewStats = async ({ lecturerId = null, semesterId = null, courseId, days = 14 } = {}) => {
    const effectiveDays = days && Number(days) > 0 ? Number(days) : null;
    const trendDays = effectiveDays && effectiveDays <= 30 ? effectiveDays : 14;

    const { whereClause, values } = buildSecurityWhere({
        lecturerId,
        semesterId,
        courseId,
        days: effectiveDays,
    });

    // 1. Thống kê theo loại sự kiện bảo mật
    const summaryRes = await pool.query(
        `SELECT
            COUNT(*) FILTER (WHERE sl.event_type = ANY($${values.length + 1}::text[]))::int AS total_fraud_blocked,
            COUNT(*) FILTER (WHERE sl.event_type = 'DEVICE_MISMATCH')::int AS device_mismatch_count,
            COUNT(*) FILTER (WHERE sl.event_type = 'INVALID_IP')::int AS invalid_ip_count,
            COUNT(*) FILTER (WHERE sl.event_type = 'OUT_OF_GPS_RANGE')::int AS out_of_gps_count,
            COUNT(*) FILTER (WHERE sl.event_type = 'EXPIRED_QR')::int AS expired_qr_count,
            COUNT(*) FILTER (WHERE sl.event_type = 'LOCKED_ACCOUNT_ATTEMPT')::int AS locked_attempt_count,
            COUNT(*) FILTER (WHERE sl.event_type = 'NOT_ENROLLED_ATTEMPT')::int AS not_enrolled_count,
            COUNT(*) FILTER (WHERE sl.event_type IN ('DEVICE_UNBIND', 'ACCOUNT_LOCK_TOGGLE'))::int AS admin_actions_count,
            COUNT(*) FILTER (WHERE sl.severity = 'HIGH')::int AS high_severity_count
         FROM security_logs sl
         LEFT JOIN courses c ON c.id = sl.course_id
         ${whereClause}`,
        [...values, FRAUD_EVENT_TYPES]
    );

    // 2. Tổng số lượt chỉnh sửa điểm danh thủ công (Audit Logs)
    const auditConditions = [];
    const auditValues = [];
    if (lecturerId) {
        auditValues.push(lecturerId);
        auditConditions.push(`c.lecturer_id = $${auditValues.length}`);
    }
    if (semesterId) {
        auditValues.push(Number(semesterId));
        auditConditions.push(`c.semester_id = $${auditValues.length}`);
    }
    if (courseId) {
        auditValues.push(Number(courseId));
        auditConditions.push(`l.course_id = $${auditValues.length}`);
    }
    if (effectiveDays) {
        auditValues.push(effectiveDays);
        auditConditions.push(`l.created_at >= NOW() - make_interval(days => $${auditValues.length})`);
    }
    const auditWhere = auditConditions.length > 0 ? `WHERE ${auditConditions.join(' AND ')}` : '';
    const auditCountRes = await pool.query(
        `SELECT COUNT(*)::int AS manual_override_count
         FROM attendance_audit_logs l
         JOIN courses c ON c.id = l.course_id
         ${auditWhere}`,
        auditValues
    );

    // 3. Xu hướng theo ngày (N ngày gần nhất)
    const trendSecConds = ['sl.event_type = ANY($2::text[])'];
    const trendAuditConds = [];
    const trendValues = [trendDays - 1, FRAUD_EVENT_TYPES];
    let nextParamIdx = 3;

    if (lecturerId) {
        trendValues.push(lecturerId);
        trendSecConds.push(`c.lecturer_id = $${nextParamIdx}`);
        trendAuditConds.push(`c.lecturer_id = $${nextParamIdx}`);
        nextParamIdx++;
    }
    if (semesterId) {
        trendValues.push(Number(semesterId));
        trendSecConds.push(`c.semester_id = $${nextParamIdx}`);
        trendAuditConds.push(`c.semester_id = $${nextParamIdx}`);
        nextParamIdx++;
    }
    if (courseId) {
        trendValues.push(Number(courseId));
        trendSecConds.push(`sl.course_id = $${nextParamIdx}`);
        trendAuditConds.push(`l.course_id = $${nextParamIdx}`);
        nextParamIdx++;
    }

    const secWhereExtra = trendSecConds.length ? `AND ${trendSecConds.join(' AND ')}` : '';
    const auditWhereExtra = trendAuditConds.length ? `AND ${trendAuditConds.join(' AND ')}` : '';

    const trendRes = await pool.query(
        `WITH days_series AS (
            SELECT generate_series(
                DATE(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') - ($1::int * INTERVAL '1 day'),
                DATE(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh'),
                INTERVAL '1 day'
            )::date AS day
        ),
        fraud_daily AS (
            SELECT DATE(sl.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh') AS day, COUNT(*)::int AS cnt
            FROM security_logs sl
            LEFT JOIN courses c ON c.id = sl.course_id
            WHERE sl.created_at >= NOW() - (($1::int + 1) * INTERVAL '1 day') ${secWhereExtra}
            GROUP BY 1
        ),
        audit_daily AS (
            SELECT DATE(l.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh') AS day, COUNT(*)::int AS cnt
            FROM attendance_audit_logs l
            JOIN courses c ON c.id = l.course_id
            WHERE l.created_at >= NOW() - (($1::int + 1) * INTERVAL '1 day') ${auditWhereExtra}
            GROUP BY 1
        )
        SELECT
            to_char(ds.day, 'YYYY-MM-DD') AS date,
            to_char(ds.day, 'DD/MM') AS label,
            COALESCE(fd.cnt, 0) AS fraud_count,
            COALESCE(ad.cnt, 0) AS override_count
        FROM days_series ds
        LEFT JOIN fraud_daily fd ON fd.day = ds.day
        LEFT JOIN audit_daily ad ON ad.day = ds.day
        ORDER BY ds.day ASC`,
        trendValues
    );

    // 4. Top Sinh viên bị chặn / vi phạm nhiều nhất
    const flaggedConditions = [
        `sl.event_type = ANY($${values.length + 1}::text[])`,
        'sl.user_id IS NOT NULL',
    ];
    const { rows: topFlagged } = await pool.query(
        `SELECT
            u.id AS user_id,
            u.username,
            u.full_name,
            u.is_locked,
            u.device_id,
            COUNT(*)::int AS attempt_count,
            COUNT(*) FILTER (WHERE sl.severity = 'HIGH')::int AS high_count,
            MAX(sl.created_at) AS last_attempt_at,
            ARRAY_AGG(DISTINCT sl.event_type) AS event_types
         FROM security_logs sl
         JOIN users u ON u.id = sl.user_id
         LEFT JOIN courses c ON c.id = sl.course_id
         ${whereClause ? `${whereClause} AND` : 'WHERE'} ${flaggedConditions.join(' AND ')}
         GROUP BY u.id, u.username, u.full_name, u.is_locked, u.device_id
         ORDER BY attempt_count DESC, last_attempt_at DESC
         LIMIT 8`,
        [...values, FRAUD_EVENT_TYPES]
    );

    const summary = {
        ...(summaryRes.rows[0] || {}),
        manual_override_count: auditCountRes.rows[0]?.manual_override_count || 0,
    };

    return {
        summary,
        dailyTrend: trendRes.rows,
        topFlaggedStudents: topFlagged,
    };
};

module.exports = {
    FRAUD_EVENT_TYPES,
    createLog,
    recordSafe,
    findSecurityLogs,
    findGlobalAuditLogs,
    getOverviewStats,
};
