/**
 * Validator cho module Classrooms (Phòng học & Hạ tầng Mạng Wi-Fi/GPS).
 */
const net = require('net');
const AppError = require('../utils/AppError');
const { normalizeCidr } = require('../utils/network');

const CLASSROOM_CODE_REGEX = /^[A-Z0-9_.-]{2,50}$/;

const parseCode = (code) => {
    if (typeof code !== 'string' || !CLASSROOM_CODE_REGEX.test(code.trim().toUpperCase())) {
        throw new AppError('Mã phòng học (code) phải gồm 2-50 ký tự chữ, số, "_", "." hoặc "-"', 400);
    }
    return code.trim().toUpperCase();
};

const parseName = (name) => {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 255) {
        throw new AppError('Tên phòng học (name) là bắt buộc và tối đa 255 ký tự', 400);
    }
    return name.trim();
};

const parseOptionalString = (val, maxLen = 100, fieldLabel = 'trường') => {
    if (val === undefined) return undefined;
    if (val === null || String(val).trim() === '') return null;
    const trimmed = String(val).trim();
    if (trimmed.length > maxLen) {
        throw new AppError(`${fieldLabel} tối đa ${maxLen} ký tự`, 400);
    }
    return trimmed;
};

const parseFloor = (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    const n = Number(val);
    if (!Number.isInteger(n) || n < -10 || n > 200) {
        throw new AppError('Số tầng (floor) phải là số nguyên hợp lệ', 400);
    }
    return n;
};

const parseCapacity = (val, isRequired = false) => {
    if (val === undefined || val === null || val === '') {
        return isRequired ? 60 : undefined;
    }
    const n = Number(val);
    if (!Number.isInteger(n) || n < 1 || n > 5000) {
        throw new AppError('Sức chứa (capacity) phải là số nguyên từ 1 đến 5000', 400);
    }
    return n;
};

const parseRadius = (val, isRequired = false) => {
    if (val === undefined || val === null || val === '') {
        return isRequired ? 50 : undefined;
    }
    const n = Number(val);
    if (!Number.isInteger(n) || n < 10 || n > 1000) {
        throw new AppError('Bán kính mặc định (default_radius_meters) phải từ 10m đến 1000m', 400);
    }
    return n;
};

const parseCoordinates = (rawLat, rawLon) => {
    const latEmpty = rawLat === undefined || rawLat === null || rawLat === '';
    const lonEmpty = rawLon === undefined || rawLon === null || rawLon === '';

    if (latEmpty && lonEmpty) {
        return {
            provided: rawLat !== undefined || rawLon !== undefined,
            clearLocation: rawLat === null || rawLat === '' || rawLon === null || rawLon === '',
            latitude: null,
            longitude: null,
        };
    }

    if (latEmpty !== lonEmpty) {
        throw new AppError('Vui lòng nhập đầy đủ cả Vĩ độ (latitude) và Kinh độ (longitude)', 400);
    }

    const latitude = Number(rawLat);
    const longitude = Number(rawLon);

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
        throw new AppError('Vĩ độ (latitude) phải nằm trong khoảng -90 đến 90', 400);
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        throw new AppError('Kinh độ (longitude) phải nằm trong khoảng -180 đến 180', 400);
    }

    return { provided: true, clearLocation: false, latitude, longitude };
};

const parseIpRange = (val, isRequired = false) => {
    if (val === undefined || val === null || String(val).trim() === '') {
        return isRequired ? '0.0.0.0/0' : undefined;
    }
    const normalized = normalizeCidr(String(val).trim());
    if (!normalized) {
        throw new AppError('Dải IP (ip_range) không đúng định dạng CIDR (ví dụ: 192.168.1.0/24 hoặc 0.0.0.0/0)', 400);
    }
    return normalized;
};

const validateCreateClassroom = (req, res, next) => {
    const body = req.body || {};
    const rawRadius = body.default_radius_meters !== undefined ? body.default_radius_meters : body.defaultRadiusMeters;
    const rawWifi = body.wifi_name !== undefined ? body.wifi_name : body.wifiName;
    const rawIpRange = body.ip_range !== undefined ? body.ip_range : body.ipRange;
    const rawIsActive = body.is_active !== undefined ? body.is_active : body.isActive;

    const coords = parseCoordinates(body.latitude, body.longitude);

    req.body = {
        code: parseCode(body.code),
        name: parseName(body.name),
        building: parseOptionalString(body.building, 100, 'Tòa nhà') ?? null,
        floor: parseFloor(body.floor) ?? null,
        capacity: parseCapacity(body.capacity, true),
        latitude: coords.clearLocation ? null : coords.latitude,
        longitude: coords.clearLocation ? null : coords.longitude,
        defaultRadiusMeters: parseRadius(rawRadius, true),
        wifiName: parseOptionalString(rawWifi, 100, 'Tên Wi-Fi') ?? null,
        ipRange: parseIpRange(rawIpRange, true),
        isActive: rawIsActive !== undefined ? Boolean(rawIsActive) : true,
        description: parseOptionalString(body.description, 1000, 'Mô tả') ?? null,
    };
    next();
};

const validateUpdateClassroom = (req, res, next) => {
    const body = req.body || {};
    const rawRadius = body.default_radius_meters !== undefined ? body.default_radius_meters : body.defaultRadiusMeters;
    const rawWifi = body.wifi_name !== undefined ? body.wifi_name : body.wifiName;
    const rawIpRange = body.ip_range !== undefined ? body.ip_range : body.ipRange;
    const rawIsActive = body.is_active !== undefined ? body.is_active : body.isActive;

    const payload = {};

    if (body.code !== undefined) payload.code = parseCode(body.code);
    if (body.name !== undefined) payload.name = parseName(body.name);
    if (body.building !== undefined) payload.building = parseOptionalString(body.building, 100, 'Tòa nhà');
    if (body.floor !== undefined) payload.floor = parseFloor(body.floor);
    if (body.capacity !== undefined) payload.capacity = parseCapacity(body.capacity, false);
    if (rawRadius !== undefined) payload.defaultRadiusMeters = parseRadius(rawRadius, false);
    if (rawWifi !== undefined) payload.wifiName = parseOptionalString(rawWifi, 100, 'Tên Wi-Fi');
    if (rawIpRange !== undefined) payload.ipRange = parseIpRange(rawIpRange, false);
    if (rawIsActive !== undefined) payload.isActive = Boolean(rawIsActive);
    if (body.description !== undefined) payload.description = parseOptionalString(body.description, 1000, 'Mô tả');

    if (body.latitude !== undefined || body.longitude !== undefined) {
        const coords = parseCoordinates(body.latitude, body.longitude);
        if (coords.clearLocation) {
            payload.clearLocation = true;
        } else {
            payload.latitude = coords.latitude;
            payload.longitude = coords.longitude;
        }
    }

    if (Object.keys(payload).length === 0) {
        throw new AppError('Cần cung cấp ít nhất một thông tin cần cập nhật', 400);
    }

    req.body = payload;
    next();
};

const validateTestIp = (req, res, next) => {
    const body = req.body || {};
    const rawIpRange = body.ip_range !== undefined ? body.ip_range : body.ipRange;
    const rawTestIp = body.test_ip !== undefined ? body.test_ip : body.testIp;

    const ipRange = normalizeCidr(String(rawIpRange || '').trim());
    if (!ipRange) {
        throw new AppError('Dải IP CIDR không hợp lệ (ví dụ: 192.168.1.0/24)', 400);
    }

    const cleanIp = String(rawTestIp || '').trim();
    if (!cleanIp || !net.isIP(cleanIp)) {
        throw new AppError('Địa chỉ IP kiểm tra không hợp lệ (ví dụ: 192.168.1.45)', 400);
    }

    req.body = { ipRange, testIp: cleanIp };
    next();
};

module.exports = {
    validateCreateClassroom,
    validateUpdateClassroom,
    validateTestIp,
};
