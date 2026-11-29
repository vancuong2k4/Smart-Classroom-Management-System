/**
 * Classroom Model - Tầng Data Access cho bảng `classrooms` (Phòng học & Hạ tầng Mạng).
 *
 * Lưu trữ tọa độ PostGIS: GEOMETRY(Point, 4326) (kinh độ, vĩ độ)
 * Lưu trữ dải mạng Wi-Fi: CIDR chuẩn PostgreSQL (vd: 192.168.1.0/24).
 */
const pool = require('../config/database');

const BASE_SELECT = `
    SELECT cl.id,
           cl.code,
           cl.name,
           cl.building,
           cl.floor,
           cl.capacity,
           ST_Y(cl.location) AS latitude,
           ST_X(cl.location) AS longitude,
           cl.default_radius_meters,
           cl.wifi_name,
           cl.ip_range::text AS ip_range,
           cl.is_active,
           cl.description,
           cl.created_at,
           cl.updated_at,
           (SELECT COUNT(*)::int FROM courses c WHERE c.default_classroom_id = cl.id) AS course_count,
           (SELECT COUNT(*)::int FROM sessions s WHERE s.classroom_id = cl.id) AS session_count
    FROM classrooms cl
`;

const findAll = async ({ building, isActive, search } = {}) => {
    const conditions = [];
    const values = [];

    if (building) {
        values.push(building.trim());
        conditions.push(`LOWER(cl.building) = LOWER($${values.length})`);
    }

    if (typeof isActive === 'boolean') {
        values.push(isActive);
        conditions.push(`cl.is_active = $${values.length}`);
    }

    if (search && search.trim()) {
        values.push(`%${search.trim()}%`);
        const p = `$${values.length}`;
        conditions.push(`(
            cl.code ILIKE ${p} OR
            cl.name ILIKE ${p} OR
            COALESCE(cl.building, '') ILIKE ${p} OR
            COALESCE(cl.wifi_name, '') ILIKE ${p} OR
            cl.ip_range::text ILIKE ${p}
        )`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
        `${BASE_SELECT} ${whereClause} ORDER BY cl.building ASC NULLS LAST, cl.code ASC`,
        values
    );
    return rows;
};

const findById = async (id, db = pool) => {
    const { rows } = await db.query(`${BASE_SELECT} WHERE cl.id = $1`, [id]);
    return rows[0] || null;
};

const create = async ({
    code,
    name,
    building = null,
    floor = null,
    capacity = 60,
    latitude = null,
    longitude = null,
    defaultRadiusMeters = 50,
    wifiName = null,
    ipRange = '0.0.0.0/0',
    isActive = true,
    description = null,
}) => {
    const hasLocation = typeof latitude === 'number' && typeof longitude === 'number';
    const locationExpr = hasLocation
        ? `ST_SetSRID(ST_MakePoint($11, $12), 4326)`
        : `NULL`;

    const params = [
        code,
        name,
        building,
        floor,
        capacity,
        defaultRadiusMeters,
        wifiName,
        ipRange,
        isActive,
        description,
    ];
    if (hasLocation) {
        params.push(longitude, latitude);
    }

    const { rows } = await pool.query(
        `INSERT INTO classrooms
            (code, name, building, floor, capacity, default_radius_meters,
             wifi_name, ip_range, is_active, description, location)
         VALUES
            ($1, $2, $3, $4, $5, $6, $7, network($8::inet), $9, $10, ${locationExpr})
         RETURNING id`,
        params
    );
    return rows[0].id;
};

const update = async (id, fields) => {
    const setClauses = [];
    const values = [];

    const simpleColumnMap = {
        code: 'code',
        name: 'name',
        building: 'building',
        floor: 'floor',
        capacity: 'capacity',
        defaultRadiusMeters: 'default_radius_meters',
        wifiName: 'wifi_name',
        isActive: 'is_active',
        description: 'description',
    };

    for (const [key, col] of Object.entries(simpleColumnMap)) {
        if (fields[key] !== undefined) {
            values.push(fields[key]);
            setClauses.push(`${col} = $${values.length}`);
        }
    }

    if (fields.ipRange !== undefined) {
        values.push(fields.ipRange);
        setClauses.push(`ip_range = network($${values.length}::inet)`);
    }

    if (fields.clearLocation === true) {
        setClauses.push('location = NULL');
    } else if (typeof fields.latitude === 'number' && typeof fields.longitude === 'number') {
        values.push(fields.longitude);
        const lonParam = `$${values.length}`;
        values.push(fields.latitude);
        const latParam = `$${values.length}`;
        setClauses.push(`location = ST_SetSRID(ST_MakePoint(${lonParam}, ${latParam}), 4326)`);
    }

    if (setClauses.length === 0) return false;

    setClauses.push('updated_at = NOW()');
    values.push(id);

    const { rowCount } = await pool.query(
        `UPDATE classrooms SET ${setClauses.join(', ')} WHERE id = $${values.length}`,
        values
    );
    return rowCount > 0;
};

const remove = async (id) => {
    const { rowCount } = await pool.query('DELETE FROM classrooms WHERE id = $1', [id]);
    return rowCount > 0;
};

const findMatchingByIp = async (ipAddress) => {
    const { rows } = await pool.query(
        `SELECT cl.id,
                cl.code,
                cl.name,
                cl.building,
                cl.wifi_name,
                cl.ip_range::text AS ip_range,
                (cl.ip_range = '0.0.0.0/0'::cidr OR cl.ip_range = '::/0'::cidr) AS is_open_all
         FROM classrooms cl
         WHERE cl.is_active = TRUE
           AND (
               cl.ip_range = '0.0.0.0/0'::cidr
               OR cl.ip_range = '::/0'::cidr
               OR (family($1::inet) = family(cl.ip_range) AND $1::inet <<= cl.ip_range)
           )
         ORDER BY is_open_all ASC, cl.code ASC`,
        [ipAddress]
    );
    return rows;
};

const testIpMatch = async (ipRange, testIp) => {
    const { rows } = await pool.query(
        `SELECT
            network($1::inet)::text AS normalized_cidr,
            $2::inet::text AS parsed_ip,
            (
                network($1::inet) = '0.0.0.0/0'::cidr
                OR network($1::inet) = '::/0'::cidr
                OR (family($2::inet) = family(network($1::inet)) AND $2::inet <<= network($1::inet))
            ) AS is_match`,
        [ipRange, testIp]
    );
    return rows[0];
};

module.exports = {
    findAll,
    findById,
    create,
    update,
    remove,
    findMatchingByIp,
    testIpMatch,
};
