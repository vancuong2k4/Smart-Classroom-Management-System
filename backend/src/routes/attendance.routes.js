const express = require('express');
const attendanceController = require('../controllers/attendance.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { validateIdParams } = require('../validators/common.validator');
const { validateCheckin, validateManualOverride } = require('../validators/attendance.validator');
const ROLES = require('../constants/roles');

const router = express.Router();
router.use(authenticate);

// POST  /api/attendance/checkin                     - API dành riêng cho Sinh viên điểm danh QR
router.post('/checkin', authorize(ROLES.STUDENT), validateCheckin, attendanceController.checkin);

// PATCH /api/attendance/manual                      - Giảng viên / Admin điểm danh thủ công có ghi nhật ký
router.patch('/manual', authorize(ROLES.ADMIN, ROLES.LECTURER), validateManualOverride, attendanceController.manualOverride);

// GET   /api/attendance/audit-logs/session/:sessionId - Nhật ký chỉnh sửa theo phiên/buổi học
router.get('/audit-logs/session/:sessionId', authorize(ROLES.ADMIN, ROLES.LECTURER), validateIdParams('sessionId'), attendanceController.getSessionAuditLogs);

// GET   /api/attendance/audit-logs/course/:courseId   - Nhật ký chỉnh sửa toàn môn học
router.get('/audit-logs/course/:courseId', authorize(ROLES.ADMIN, ROLES.LECTURER), validateIdParams('courseId'), attendanceController.getCourseAuditLogs);

module.exports = router;
