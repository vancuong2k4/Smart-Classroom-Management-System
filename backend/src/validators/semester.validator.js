/**
 * Validator cho module Semesters (Quản lý Học kỳ & Niên khóa).
 */
const AppError = require('../utils/AppError');

const SEMESTER_CODE_REGEX = /^[A-Z0-9_.-]{2,50}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const pick = (body, snake, camel) => (body[snake] !== undefined ? body[snake] : body[camel]);

const parseCode = (code) => {
    if (typeof code !== 'string' || !SEMESTER_CODE_REGEX.test(code.trim().toUpperCase())) {
        throw new AppError('Mã học kỳ (code) phải gồm 2-50 ký tự chữ, số, "_", "." hoặc "-" (vd: HK1_2027_2028)', 400);
    }
    return code.trim().toUpperCase();
};

const parseRequiredText = (val, maxLen, fieldLabel) => {
    if (typeof val !== 'string' || !val.trim() || val.trim().length > maxLen) {
        throw new AppError(`${fieldLabel} là bắt buộc và tối đa ${maxLen} ký tự`, 400);
    }
    return val.trim();
};

const parseOptionalDate = (val, fieldLabel) => {
    if (val === undefined) return undefined;
    if (val === null || String(val).trim() === '') return null;
    const str = String(val).trim().slice(0, 10);
    if (!DATE_REGEX.test(str)) {
        throw new AppError(`${fieldLabel} phải theo định dạng YYYY-MM-DD`, 400);
    }
    const dateObj = new Date(`${str}T00:00:00Z`);
    if (Number.isNaN(dateObj.getTime()) || dateObj.toISOString().slice(0, 10) !== str) {
        throw new AppError(`${fieldLabel} không phải ngày hợp lệ`, 400);
    }
    return str;
};

const parseOptionalDescription = (val) => {
    if (val === undefined) return undefined;
    if (val === null || String(val).trim() === '') return null;
    const trimmed = String(val).trim();
    if (trimmed.length > 500) {
        throw new AppError('Mô tả tối đa 500 ký tự', 400);
    }
    return trimmed;
};

const validateCreateSemester = (req, res, next) => {
    const body = req.body || {};

    const code = parseCode(body.code);
    const name = parseRequiredText(body.name, 150, 'Tên học kỳ (name)');
    const academicYear = parseRequiredText(
        pick(body, 'academic_year', 'academicYear'),
        50,
        'Năm học (academic_year)'
    );
    const startDate = parseOptionalDate(pick(body, 'start_date', 'startDate'), 'Ngày bắt đầu') ?? null;
    const endDate = parseOptionalDate(pick(body, 'end_date', 'endDate'), 'Ngày kết thúc') ?? null;

    if (startDate && endDate && endDate < startDate) {
        throw new AppError('Ngày kết thúc phải sau hoặc bằng Ngày bắt đầu', 400);
    }

    const rawCurrent = pick(body, 'is_current', 'isCurrent');
    const rawActive = pick(body, 'is_active', 'isActive');

    req.body = {
        code,
        name,
        academicYear,
        startDate,
        endDate,
        isCurrent: rawCurrent !== undefined ? Boolean(rawCurrent) : false,
        isActive: rawActive !== undefined ? Boolean(rawActive) : true,
        description: parseOptionalDescription(body.description) ?? null,
    };

    next();
};

const validateUpdateSemester = (req, res, next) => {
    const body = req.body || {};
    const update = {};

    if (body.code !== undefined) {
        update.code = parseCode(body.code);
    }
    if (body.name !== undefined) {
        update.name = parseRequiredText(body.name, 150, 'Tên học kỳ (name)');
    }

    const rawYear = pick(body, 'academic_year', 'academicYear');
    if (rawYear !== undefined) {
        update.academicYear = parseRequiredText(rawYear, 50, 'Năm học (academic_year)');
    }

    const rawStart = pick(body, 'start_date', 'startDate');
    if (rawStart !== undefined) {
        update.startDate = parseOptionalDate(rawStart, 'Ngày bắt đầu');
    }

    const rawEnd = pick(body, 'end_date', 'endDate');
    if (rawEnd !== undefined) {
        update.endDate = parseOptionalDate(rawEnd, 'Ngày kết thúc');
    }

    if (update.startDate && update.endDate && update.endDate < update.startDate) {
        throw new AppError('Ngày kết thúc phải sau hoặc bằng Ngày bắt đầu', 400);
    }

    const rawCurrent = pick(body, 'is_current', 'isCurrent');
    if (rawCurrent !== undefined) {
        update.isCurrent = Boolean(rawCurrent);
    }

    const rawActive = pick(body, 'is_active', 'isActive');
    if (rawActive !== undefined) {
        update.isActive = Boolean(rawActive);
    }

    if (body.description !== undefined) {
        update.description = parseOptionalDescription(body.description);
    }

    if (Object.keys(update).length === 0) {
        throw new AppError('Không có dữ liệu nào để cập nhật học kỳ', 400);
    }

    req.body = update;
    next();
};

module.exports = {
    validateCreateSemester,
    validateUpdateSemester,
};
