/**
 * Security Controller - API Trung Tâm Giám Sát & Nhật Ký Bảo Mật (T026).
 */
const securityService = require('../services/security.service');
const { sendSuccess } = require('../utils/response');

const overview = async (req, res) => {
    const { courseId, semesterId, semester_id, days } = req.query;
    const data = await securityService.getOverview(req.user, {
        courseId,
        semesterId: semesterId ?? semester_id,
        days,
    });
    return sendSuccess(res, {
        message: 'Lấy thống kê tổng quan bảo mật thành công',
        data,
    });
};

const listLogs = async (req, res) => {
    const { eventType, severity, courseId, semesterId, semester_id, search, days, limit, offset } = req.query;
    const data = await securityService.listSecurityLogs(req.user, {
        eventType,
        severity,
        courseId,
        semesterId: semesterId ?? semester_id,
        search,
        days,
        limit,
        offset,
    });
    return sendSuccess(res, {
        message: 'Lấy nhật ký chặn gian lận & bảo mật thành công',
        data,
    });
};

const listAuditLogs = async (req, res) => {
    const { courseId, semesterId, semester_id, search, days, limit, offset } = req.query;
    const data = await securityService.listAuditLogs(req.user, {
        courseId,
        semesterId: semesterId ?? semester_id,
        search,
        days,
        limit,
        offset,
    });
    return sendSuccess(res, {
        message: 'Lấy nhật ký chỉnh sửa điểm danh thủ công thành công',
        data,
    });
};

module.exports = {
    overview,
    listLogs,
    listAuditLogs,
};
