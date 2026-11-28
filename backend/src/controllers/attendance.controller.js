const attendanceService = require('../services/attendance.service');
const { sendSuccess } = require('../utils/response');

const checkin = async (req, res) => {
    const result = await attendanceService.checkin(req.user, req.body);
    
    return sendSuccess(res, {
        message: 'Điểm danh thành công',
        data: result
    });
};

const manualOverride = async (req, res) => {
    const result = await attendanceService.manualOverride(req.user, req.body);

    return sendSuccess(res, {
        message: 'Cập nhật trạng thái điểm danh thành công',
        data: result
    });
};

const getSessionAuditLogs = async (req, res) => {
    const logs = await attendanceService.getSessionAuditLogs(req.user, Number(req.params.sessionId));

    return sendSuccess(res, {
        message: 'Lấy nhật ký chỉnh sửa phiên học thành công',
        data: { logs }
    });
};

const getCourseAuditLogs = async (req, res) => {
    const logs = await attendanceService.getCourseAuditLogs(req.user, Number(req.params.courseId));

    return sendSuccess(res, {
        message: 'Lấy nhật ký chỉnh sửa môn học thành công',
        data: { logs }
    });
};

module.exports = { checkin, manualOverride, getSessionAuditLogs, getCourseAuditLogs };
