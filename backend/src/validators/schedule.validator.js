/**
 * Validator cho module Schedules (Lịch học & Thời khóa biểu Tuần).
 */
const AppError = require('../utils/AppError');

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const DAY_NAMES = {
    1: 'Thứ 2',
    2: 'Thứ 3',
    3: 'Thứ 4',
    4: 'Thứ 5',
    5: 'Thứ 6',
    6: 'Thứ 7',
    7: 'Chủ nhật',
};

const parsePositiveInt = (val, fieldLabel, isRequired = false) => {
    if (val === undefined) {
        if (isRequired) throw new AppError(`${fieldLabel} là bắt buộc`, 400);
        return undefined;
    }
    if (val === null || val === '') {
        if (isRequired) throw new AppError(`${fieldLabel} là bắt buộc`, 400);
        return null;
    }
    const n = Number(val);
    if (!Number.isInteger(n) || n <= 0) {
        throw new AppError(`${fieldLabel} phải là số nguyên dương hợp lệ`, 400);
    }
    return n;
};

const parseDayOfWeek = (val, isRequired = false) => {
    if (val === undefined) {
        if (isRequired) throw new AppError('Thứ trong tuần (day_of_week) là bắt buộc', 400);
        return undefined;
    }
    const n = Number(val);
    if (!Number.isInteger(n) || n < 1 || n > 7) {
        throw new AppError('Thứ trong tuần (day_of_week) phải là số nguyên từ 1 (Thứ 2) đến 7 (Chủ nhật)', 400);
    }
    return n;
};

const parseTime = (val, fieldLabel, isRequired = false) => {
    if (val === undefined) {
        if (isRequired) throw new AppError(`${fieldLabel} là bắt buộc`, 400);
        return undefined;
    }
    if (typeof val !== 'string' || !TIME_REGEX.test(val.trim())) {
        throw new AppError(`${fieldLabel} phải theo định dạng HH:MM (ví dụ: 07:30)`, 400);
    }
    const match = TIME_REGEX.exec(val.trim());
    return `${match[1]}:${match[2]}`;
};

const timeToMinutes = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
};

const parsePeriods = (rawStart, rawEnd) => {
    const startEmpty = rawStart === undefined || rawStart === null || rawStart === '';
    const endEmpty = rawEnd === undefined || rawEnd === null || rawEnd === '';

    if (startEmpty && endEmpty) {
        const provided = rawStart !== undefined || rawEnd !== undefined;
        return {
            provided,
            startPeriod: provided ? null : undefined,
            endPeriod: provided ? null : undefined,
        };
    }

    if (startEmpty !== endEmpty) {
        throw new AppError('Vui lòng nhập đầy đủ cả Tiết bắt đầu và Tiết kết thúc', 400);
    }

    const startPeriod = Number(rawStart);
    const endPeriod = Number(rawEnd);

    if (!Number.isInteger(startPeriod) || startPeriod < 1 || startPeriod > 16) {
        throw new AppError('Tiết bắt đầu phải là số nguyên từ 1 đến 16', 400);
    }
    if (!Number.isInteger(endPeriod) || endPeriod < startPeriod || endPeriod > 16) {
        throw new AppError('Tiết kết thúc phải lớn hơn hoặc bằng Tiết bắt đầu và tối đa 16', 400);
    }

    return { provided: true, startPeriod, endPeriod };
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

const parseNote = (val) => {
    if (val === undefined) return undefined;
    if (val === null || String(val).trim() === '') return null;
    const trimmed = String(val).trim();
    if (trimmed.length > 500) {
        throw new AppError('Ghi chú (note) tối đa 500 ký tự', 400);
    }
    return trimmed;
};

const pick = (body, snake, camel) => (body[snake] !== undefined ? body[snake] : body[camel]);

const validateCreateSchedule = (req, res, next) => {
    const body = req.body || {};

    const courseId = parsePositiveInt(pick(body, 'course_id', 'courseId'), 'Môn học (course_id)', true);
    const classroomId = parsePositiveInt(pick(body, 'classroom_id', 'classroomId'), 'Phòng học (classroom_id)', false) ?? null;
    const dayOfWeek = parseDayOfWeek(pick(body, 'day_of_week', 'dayOfWeek'), true);
    const startTime = parseTime(pick(body, 'start_time', 'startTime'), 'Giờ bắt đầu (start_time)', true);
    const endTime = parseTime(pick(body, 'end_time', 'endTime'), 'Giờ kết thúc (end_time)', true);

    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
        throw new AppError('Giờ kết thúc phải sau Giờ bắt đầu', 400);
    }

    const periods = parsePeriods(pick(body, 'start_period', 'startPeriod'), pick(body, 'end_period', 'endPeriod'));
    const effectiveFrom = parseOptionalDate(pick(body, 'effective_from', 'effectiveFrom'), 'Ngày bắt đầu áp dụng') ?? null;
    const effectiveTo = parseOptionalDate(pick(body, 'effective_to', 'effectiveTo'), 'Ngày kết thúc áp dụng') ?? null;

    if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
        throw new AppError('Ngày kết thúc áp dụng phải sau hoặc bằng Ngày bắt đầu áp dụng', 400);
    }

    const rawActive = pick(body, 'is_active', 'isActive');

    req.body = {
        courseId,
        classroomId,
        dayOfWeek,
        startTime,
        endTime,
        startPeriod: periods.startPeriod ?? null,
        endPeriod: periods.endPeriod ?? null,
        effectiveFrom,
        effectiveTo,
        note: parseNote(body.note) ?? null,
        isActive: rawActive !== undefined ? Boolean(rawActive) : true,
    };

    next();
};

const validateUpdateSchedule = (req, res, next) => {
    const body = req.body || {};
    const update = {};

    const rawCourseId = pick(body, 'course_id', 'courseId');
    if (rawCourseId !== undefined) {
        update.courseId = parsePositiveInt(rawCourseId, 'Môn học (course_id)', true);
    }

    const rawClassroomId = pick(body, 'classroom_id', 'classroomId');
    if (rawClassroomId !== undefined) {
        update.classroomId = parsePositiveInt(rawClassroomId, 'Phòng học (classroom_id)', false);
    }

    const rawDay = pick(body, 'day_of_week', 'dayOfWeek');
    if (rawDay !== undefined) {
        update.dayOfWeek = parseDayOfWeek(rawDay, true);
    }

    const rawStartTime = pick(body, 'start_time', 'startTime');
    if (rawStartTime !== undefined) {
        update.startTime = parseTime(rawStartTime, 'Giờ bắt đầu (start_time)', true);
    }

    const rawEndTime = pick(body, 'end_time', 'endTime');
    if (rawEndTime !== undefined) {
        update.endTime = parseTime(rawEndTime, 'Giờ kết thúc (end_time)', true);
    }

    if (update.startTime && update.endTime && timeToMinutes(update.endTime) <= timeToMinutes(update.startTime)) {
        throw new AppError('Giờ kết thúc phải sau Giờ bắt đầu', 400);
    }

    const rawStartPeriod = pick(body, 'start_period', 'startPeriod');
    const rawEndPeriod = pick(body, 'end_period', 'endPeriod');
    if (rawStartPeriod !== undefined || rawEndPeriod !== undefined) {
        const periods = parsePeriods(rawStartPeriod, rawEndPeriod);
        update.startPeriod = periods.startPeriod;
        update.endPeriod = periods.endPeriod;
    }

    const rawEffFrom = pick(body, 'effective_from', 'effectiveFrom');
    if (rawEffFrom !== undefined) {
        update.effectiveFrom = parseOptionalDate(rawEffFrom, 'Ngày bắt đầu áp dụng');
    }

    const rawEffTo = pick(body, 'effective_to', 'effectiveTo');
    if (rawEffTo !== undefined) {
        update.effectiveTo = parseOptionalDate(rawEffTo, 'Ngày kết thúc áp dụng');
    }

    if (update.effectiveFrom && update.effectiveTo && update.effectiveTo < update.effectiveFrom) {
        throw new AppError('Ngày kết thúc áp dụng phải sau hoặc bằng Ngày bắt đầu áp dụng', 400);
    }

    if (body.note !== undefined) {
        update.note = parseNote(body.note);
    }

    const rawActive = pick(body, 'is_active', 'isActive');
    if (rawActive !== undefined) {
        update.isActive = Boolean(rawActive);
    }

    if (Object.keys(update).length === 0) {
        throw new AppError('Không có dữ liệu nào để cập nhật lịch học', 400);
    }

    req.body = update;
    next();
};

const validateCheckConflict = (req, res, next) => {
    const body = req.body || {};

    const courseId = parsePositiveInt(pick(body, 'course_id', 'courseId'), 'Môn học (course_id)', true);
    const classroomId = parsePositiveInt(pick(body, 'classroom_id', 'classroomId'), 'Phòng học (classroom_id)', false) ?? null;
    const dayOfWeek = parseDayOfWeek(pick(body, 'day_of_week', 'dayOfWeek'), true);
    const startTime = parseTime(pick(body, 'start_time', 'startTime'), 'Giờ bắt đầu (start_time)', true);
    const endTime = parseTime(pick(body, 'end_time', 'endTime'), 'Giờ kết thúc (end_time)', true);

    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
        throw new AppError('Giờ kết thúc phải sau Giờ bắt đầu', 400);
    }

    const effectiveFrom = parseOptionalDate(pick(body, 'effective_from', 'effectiveFrom'), 'Ngày bắt đầu áp dụng') ?? null;
    const effectiveTo = parseOptionalDate(pick(body, 'effective_to', 'effectiveTo'), 'Ngày kết thúc áp dụng') ?? null;
    const excludeId = parsePositiveInt(pick(body, 'exclude_id', 'excludeId'), 'exclude_id', false) ?? null;

    if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
        throw new AppError('Ngày kết thúc áp dụng phải sau hoặc bằng Ngày bắt đầu áp dụng', 400);
    }

    req.body = {
        courseId,
        classroomId,
        dayOfWeek,
        startTime,
        endTime,
        effectiveFrom,
        effectiveTo,
        excludeId,
    };

    next();
};

module.exports = {
    DAY_NAMES,
    timeToMinutes,
    validateCreateSchedule,
    validateUpdateSchedule,
    validateCheckConflict,
};
