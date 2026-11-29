const AppError = require('../utils/AppError');
const { normalizeCidr } = require('../utils/network');

const validateOpenSession = (req, res, next) => {
    const {
        latitude,
        longitude,
        ip_range,
        radius_meters,
        late_after_minutes,
        duration_minutes,
        session_number,
        sessionNumber,
        classroom_id,
        classroomId,
    } = req.body || {};

    const rawClassroomId = classroom_id !== undefined ? classroom_id : classroomId;
    let validatedClassroomId = undefined;
    if (rawClassroomId !== undefined && rawClassroomId !== null && rawClassroomId !== '') {
        validatedClassroomId = Number(rawClassroomId);
        if (!Number.isInteger(validatedClassroomId) || validatedClassroomId <= 0) {
            throw new AppError('classroom_id must be a positive integer', 400);
        }
    }

    const hasLat = latitude !== undefined && latitude !== null;
    const hasLon = longitude !== undefined && longitude !== null;

    if (hasLat && (typeof latitude !== 'number' || latitude < -90 || latitude > 90)) {
        throw new AppError('latitude must be a number between -90 and 90', 400);
    }
    if (hasLon && (typeof longitude !== 'number' || longitude < -180 || longitude > 180)) {
        throw new AppError('longitude must be a number between -180 and 180', 400);
    }
    if (hasLat !== hasLon) {
        throw new AppError('latitude and longitude must both be provided together', 400);
    }
    if (!hasLat && !validatedClassroomId) {
        throw new AppError('latitude and longitude are required when classroom_id is not specified', 400);
    }

    const rawSessionNumber = session_number !== undefined ? session_number : sessionNumber;
    let validatedSessionNumber = undefined;
    if (rawSessionNumber !== undefined && rawSessionNumber !== null) {
        validatedSessionNumber = Number(rawSessionNumber);
        if (!Number.isInteger(validatedSessionNumber) || validatedSessionNumber < 1) {
            throw new AppError('session_number must be a positive integer', 400);
        }
    }

    let ipRange = null;
    if (ip_range !== undefined && ip_range !== null && String(ip_range).trim() !== '') {
        ipRange = normalizeCidr(String(ip_range));
        if (!ipRange) throw new AppError('ip_range must be a valid IP or CIDR (e.g. 192.168.1.0/24)', 400);
    }

    req.body = {
        latitude: hasLat ? latitude : undefined,
        longitude: hasLon ? longitude : undefined,
        ipRange,
        radiusMeters: radius_meters !== undefined ? Number(radius_meters) : undefined,
        lateAfterMinutes: late_after_minutes !== undefined ? Number(late_after_minutes) : undefined,
        durationMinutes: duration_minutes !== undefined ? Number(duration_minutes) : undefined,
        sessionNumber: validatedSessionNumber,
        classroomId: validatedClassroomId,
    };
    next();
};

module.exports = { validateOpenSession };
