/**
 * Security Service - Nghiệp vụ Trung Tâm Giám Sát & Nhật Ký Bảo Mật (T026).
 */
const securityLogModel = require('../models/securityLog.model');
const courseService = require('./course.service');
const ROLES = require('../constants/roles');

const resolveScope = async (currentUser, courseId) => {
    if (courseId) {
        await courseService.getManageableCourse(currentUser, Number(courseId));
    }
    return currentUser.role === ROLES.ADMIN ? null : currentUser.id;
};

const getOverview = async (currentUser, { courseId, semesterId, days } = {}) => {
    const lecturerId = await resolveScope(currentUser, courseId);
    return securityLogModel.getOverviewStats({
        lecturerId,
        semesterId: semesterId && /^\d+$/.test(String(semesterId)) ? Number(semesterId) : undefined,
        courseId: courseId ? Number(courseId) : undefined,
        days: days !== undefined ? Number(days) : 14,
    });
};

const listSecurityLogs = async (currentUser, { eventType, severity, courseId, semesterId, search, days, limit, offset } = {}) => {
    const lecturerId = await resolveScope(currentUser, courseId);
    return securityLogModel.findSecurityLogs({
        lecturerId,
        semesterId: semesterId && /^\d+$/.test(String(semesterId)) ? Number(semesterId) : undefined,
        eventType,
        severity,
        courseId: courseId ? Number(courseId) : undefined,
        search,
        days: days !== undefined ? Number(days) : undefined,
        limit: Math.min(100, Number(limit) || 50),
        offset: Math.max(0, Number(offset) || 0),
    });
};

const listAuditLogs = async (currentUser, { courseId, semesterId, search, days, limit, offset } = {}) => {
    const lecturerId = await resolveScope(currentUser, courseId);
    return securityLogModel.findGlobalAuditLogs({
        lecturerId,
        semesterId: semesterId && /^\d+$/.test(String(semesterId)) ? Number(semesterId) : undefined,
        courseId: courseId ? Number(courseId) : undefined,
        search,
        days: days !== undefined ? Number(days) : undefined,
        limit: Math.min(100, Number(limit) || 50),
        offset: Math.max(0, Number(offset) || 0),
    });
};

module.exports = {
    getOverview,
    listSecurityLogs,
    listAuditLogs,
};
