/**
 * Schedule Service - Nghiệp vụ Thời khóa biểu Tuần & Phát hiện Xung đột Lịch học.
 */
const scheduleModel = require('../models/schedule.model');
const classroomModel = require('../models/classroom.model');
const courseService = require('./course.service');
const AppError = require('../utils/AppError');
const ROLES = require('../constants/roles');
const { DAY_NAMES, timeToMinutes } = require('../validators/schedule.validator');

/**
 * Phân tích danh sách bản ghi trùng khung giờ thành thông báo xung đột chi tiết.
 */
const buildConflictList = ({ overlaps, course, classroomId }) => {
    const conflicts = [];
    const dayLabel = DAY_NAMES[course.dayOfWeek] || `Thứ ${course.dayOfWeek}`;

    for (const item of overlaps) {
        if (classroomId && item.classroom_id === classroomId) {
            conflicts.push({
                type: 'CLASSROOM',
                message: `Trùng phòng học: Phòng ${item.classroom_code} (${item.classroom_name}) đã có lớp [${item.course_code} - ${item.course_name}] từ ${item.start_time} - ${item.end_time} vào ${dayLabel}.`,
                conflicting_schedule: item,
            });
        }

        if (course.lecturer_id && item.lecturer_id === course.lecturer_id && item.course_id !== course.id) {
            const lecturerLabel = item.lecturer_full_name || item.lecturer_username || `#${item.lecturer_id}`;
            conflicts.push({
                type: 'LECTURER',
                message: `Trùng lịch giảng viên: Giảng viên ${lecturerLabel} đã có lịch dạy lớp [${item.course_code} - ${item.course_name}] từ ${item.start_time} - ${item.end_time} vào ${dayLabel}.`,
                conflicting_schedule: item,
            });
        }

        if (item.course_id === course.id) {
            conflicts.push({
                type: 'COURSE',
                message: `Trùng khung giờ của chính lớp [${item.course_code}]: Lớp này đã có lịch từ ${item.start_time} - ${item.end_time} vào ${dayLabel}.`,
                conflicting_schedule: item,
            });
        }
    }

    return conflicts;
};

const verifyNoConflicts = async ({
    course,
    classroomId,
    dayOfWeek,
    startTime,
    endTime,
    effectiveFrom,
    effectiveTo,
    excludeId = null,
    throwOnConflict = true,
}) => {
    const overlaps = await scheduleModel.findOverlappingSchedules({
        courseId: course.id,
        semesterId: course.semester_id ?? null,
        classroomId,
        lecturerId: course.lecturer_id,
        dayOfWeek,
        startTime,
        endTime,
        effectiveFrom,
        effectiveTo,
        excludeId,
    });

    const conflicts = buildConflictList({
        overlaps,
        course: { ...course, dayOfWeek },
        classroomId,
    });

    if (conflicts.length > 0 && throwOnConflict) {
        throw new AppError(conflicts[0].message, 409, { conflicts });
    }

    return conflicts;
};

const listSchedules = async (user, filters = {}) => {
    const queryFilters = { ...filters };

    if (user.role === ROLES.LECTURER) {
        queryFilters.lecturerId = user.id;
    } else if (user.role === ROLES.STUDENT) {
        queryFilters.studentId = user.id;
        queryFilters.isActive = true;
    }

    return scheduleModel.findAll(queryFilters);
};

const getTodaySchedules = async (user, { semesterId } = {}) => {
    const meta = await scheduleModel.getVietnamTodayMeta();
    const filter = { semesterId };

    if (user.role === ROLES.LECTURER) {
        filter.lecturerId = user.id;
    } else if (user.role === ROLES.STUDENT) {
        filter.studentId = user.id;
    }

    const schedules = await scheduleModel.findToday(filter);
    return {
        today: {
            date: meta.date,
            day_of_week: meta.day_of_week,
            day_label: DAY_NAMES[meta.day_of_week] || '',
            current_time: meta.current_time,
        },
        schedules,
    };
};

const checkConflict = async (user, payload) => {
    const course = await courseService.getManageableCourse(user, payload.courseId);

    const conflicts = await verifyNoConflicts({
        course,
        classroomId: payload.classroomId,
        dayOfWeek: payload.dayOfWeek,
        startTime: payload.startTime,
        endTime: payload.endTime,
        effectiveFrom: payload.effectiveFrom,
        effectiveTo: payload.effectiveTo,
        excludeId: payload.excludeId,
        throwOnConflict: false,
    });

    return {
        has_conflict: conflicts.length > 0,
        conflicts,
    };
};

const createSchedule = async (user, payload) => {
    const course = await courseService.getManageableCourse(user, payload.courseId);

    if (payload.classroomId) {
        const room = await classroomModel.findById(payload.classroomId);
        if (!room) {
            throw new AppError('Phòng học được chọn không tồn tại', 404);
        }
        if (!room.is_active) {
            throw new AppError('Phòng học này đang tạm ngưng hoạt động', 400);
        }
    }

    if (payload.isActive) {
        await verifyNoConflicts({
            course,
            classroomId: payload.classroomId,
            dayOfWeek: payload.dayOfWeek,
            startTime: payload.startTime,
            endTime: payload.endTime,
            effectiveFrom: payload.effectiveFrom,
            effectiveTo: payload.effectiveTo,
            throwOnConflict: true,
        });
    }

    const id = await scheduleModel.create(payload);
    return scheduleModel.findById(id);
};

const updateSchedule = async (user, scheduleId, updateFields) => {
    const existing = await scheduleModel.findById(scheduleId);
    if (!existing) {
        throw new AppError('Không tìm thấy lịch học', 404);
    }

    const targetCourseId = updateFields.courseId !== undefined ? updateFields.courseId : existing.course_id;
    const course = await courseService.getManageableCourse(user, targetCourseId);
    // Nếu đổi môn học, kiểm tra luôn quyền trên môn học cũ (trường hợp Lecturer)
    if (targetCourseId !== existing.course_id) {
        await courseService.getManageableCourse(user, existing.course_id);
    }

    const mergedClassroomId = updateFields.classroomId !== undefined ? updateFields.classroomId : existing.classroom_id;
    if (updateFields.classroomId !== undefined && updateFields.classroomId !== null) {
        const room = await classroomModel.findById(updateFields.classroomId);
        if (!room) {
            throw new AppError('Phòng học được chọn không tồn tại', 404);
        }
        if (!room.is_active) {
            throw new AppError('Phòng học này đang tạm ngưng hoạt động', 400);
        }
    }

    const mergedDayOfWeek = updateFields.dayOfWeek !== undefined ? updateFields.dayOfWeek : existing.day_of_week;
    const mergedStartTime = updateFields.startTime !== undefined ? updateFields.startTime : existing.start_time;
    const mergedEndTime = updateFields.endTime !== undefined ? updateFields.endTime : existing.end_time;
    const mergedEffFrom = updateFields.effectiveFrom !== undefined ? updateFields.effectiveFrom : existing.effective_from;
    const mergedEffTo = updateFields.effectiveTo !== undefined ? updateFields.effectiveTo : existing.effective_to;
    const mergedIsActive = updateFields.isActive !== undefined ? updateFields.isActive : existing.is_active;

    if (timeToMinutes(mergedEndTime) <= timeToMinutes(mergedStartTime)) {
        throw new AppError('Giờ kết thúc phải sau Giờ bắt đầu', 400);
    }
    if (mergedEffFrom && mergedEffTo && mergedEffTo < mergedEffFrom) {
        throw new AppError('Ngày kết thúc áp dụng phải sau hoặc bằng Ngày bắt đầu áp dụng', 400);
    }

    if (mergedIsActive) {
        await verifyNoConflicts({
            course,
            classroomId: mergedClassroomId,
            dayOfWeek: mergedDayOfWeek,
            startTime: mergedStartTime,
            endTime: mergedEndTime,
            effectiveFrom: mergedEffFrom,
            effectiveTo: mergedEffTo,
            excludeId: scheduleId,
            throwOnConflict: true,
        });
    }

    await scheduleModel.update(scheduleId, updateFields);
    return scheduleModel.findById(scheduleId);
};

const deleteSchedule = async (user, scheduleId) => {
    const existing = await scheduleModel.findById(scheduleId);
    if (!existing) {
        throw new AppError('Không tìm thấy lịch học', 404);
    }
    await courseService.getManageableCourse(user, existing.course_id);
    await scheduleModel.remove(scheduleId);
};

module.exports = {
    listSchedules,
    getTodaySchedules,
    checkConflict,
    createSchedule,
    updateSchedule,
    deleteSchedule,
};
