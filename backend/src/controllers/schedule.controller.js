/**
 * Schedule Controller - Tiếp nhận và trả response cho API Thời khóa biểu Tuần.
 */
const scheduleService = require('../services/schedule.service');
const { sendSuccess } = require('../utils/response');

const list = async (req, res) => {
    const {
        course_id,
        semester_id,
        semesterId,
        classroom_id,
        lecturer_id,
        day_of_week,
        building,
        is_active,
        search,
    } = req.query;

    const toPosInt = (v) => (v && /^\d+$/.test(String(v)) ? Number(v) : undefined);

    const schedules = await scheduleService.listSchedules(req.user, {
        courseId: toPosInt(course_id),
        semesterId: toPosInt(semester_id ?? semesterId),
        classroomId: toPosInt(classroom_id),
        lecturerId: toPosInt(lecturer_id),
        dayOfWeek: toPosInt(day_of_week),
        building,
        isActive: is_active === 'true' ? true : is_active === 'false' ? false : undefined,
        search,
    });

    return sendSuccess(res, {
        message: 'Lấy thời khóa biểu thành công',
        data: { schedules },
    });
};

const today = async (req, res) => {
    const rawSem = req.query.semester_id ?? req.query.semesterId;
    const semesterId = rawSem === 'ALL'
        ? 'ALL'
        : rawSem && /^\d+$/.test(String(rawSem))
            ? Number(rawSem)
            : undefined;
    const result = await scheduleService.getTodaySchedules(req.user, { semesterId });
    return sendSuccess(res, {
        message: 'Lấy lịch học hôm nay thành công',
        data: result,
    });
};

const checkConflict = async (req, res) => {
    const result = await scheduleService.checkConflict(req.user, req.body);
    return sendSuccess(res, {
        message: result.has_conflict ? 'Phát hiện xung đột lịch học' : 'Không có xung đột lịch học',
        data: result,
    });
};

const create = async (req, res) => {
    const schedule = await scheduleService.createSchedule(req.user, req.body);
    return sendSuccess(res, {
        statusCode: 201,
        message: 'Thêm lịch học vào thời khóa biểu thành công',
        data: { schedule },
    });
};

const update = async (req, res) => {
    const schedule = await scheduleService.updateSchedule(req.user, Number(req.params.id), req.body);
    return sendSuccess(res, {
        message: 'Cập nhật lịch học thành công',
        data: { schedule },
    });
};

const remove = async (req, res) => {
    await scheduleService.deleteSchedule(req.user, Number(req.params.id));
    return sendSuccess(res, {
        message: 'Đã xóa lịch học khỏi thời khóa biểu',
    });
};

module.exports = {
    list,
    today,
    checkConflict,
    create,
    update,
    remove,
};
