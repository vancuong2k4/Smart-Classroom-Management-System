const AppError = require('../utils/AppError');
const net = require('net');

const VALID_ATTENDANCE_STATUSES = ['PRESENT', 'LATE', 'EXCUSED', 'ABSENT', 'INVALID_LOCATION'];

const toPositiveInt = (value) => {
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : null;
};

const validateCheckin = (req, res, next) => {
    const { token, latitude, longitude, ip_address, deviceId, device_id } = req.body || {};

    if (typeof token !== 'string' || token.trim() === '') {
        throw new AppError('QR token is required', 400);
    }
    if (typeof latitude !== 'number' || latitude < -90 || latitude > 90) {
        throw new AppError('latitude must be a number between -90 and 90', 400);
    }
    if (typeof longitude !== 'number' || longitude < -180 || longitude > 180) {
        throw new AppError('longitude must be a number between -180 and 180', 400);
    }

    const rawDeviceId = deviceId !== undefined ? deviceId : device_id;
    if (typeof rawDeviceId !== 'string' || rawDeviceId.trim() === '') {
        throw new AppError('Mã định danh thiết bị (deviceId) là bắt buộc khi điểm danh', 400);
    }
    
    // Lấy IP từ payload (cho mục đích giả lập/test) hoặc từ Request thực tế
    let clientIp = ip_address;
    if (!clientIp) {
        clientIp = req.ip || req.connection?.remoteAddress;
        if (clientIp && clientIp.startsWith('::ffff:')) {
            clientIp = clientIp.substring(7); // Dọn dẹp IPv4-mapped IPv6
        }
    }

    if (!clientIp || !net.isIP(clientIp)) {
        throw new AppError('Invalid IP address', 400);
    }

    req.body = { 
        token: token.trim(), 
        latitude, 
        longitude, 
        ipAddress: clientIp,
        deviceId: rawDeviceId.trim(),
    };
    
    next();
};

const validateManualOverride = (req, res, next) => {
    const body = req.body || {};
    const sessionId = toPositiveInt(body.sessionId !== undefined ? body.sessionId : body.session_id);
    const studentId = toPositiveInt(body.studentId !== undefined ? body.studentId : body.student_id);

    if (!sessionId) {
        throw new AppError('sessionId phải là số nguyên dương hợp lệ', 400);
    }
    if (!studentId) {
        throw new AppError('studentId phải là số nguyên dương hợp lệ', 400);
    }

    const status = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
    if (!VALID_ATTENDANCE_STATUSES.includes(status)) {
        throw new AppError(`Trạng thái điểm danh phải thuộc một trong: ${VALID_ATTENDANCE_STATUSES.join(', ')}`, 400);
    }

    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (reason.length < 3 || reason.length > 500) {
        throw new AppError('Lý do chỉnh sửa điểm danh là bắt buộc (từ 3 đến 500 ký tự)', 400);
    }

    req.body = { sessionId, studentId, status, reason };
    next();
};

module.exports = { validateCheckin, validateManualOverride, VALID_ATTENDANCE_STATUSES };
