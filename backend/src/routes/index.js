/**
 * Router tổng - gom tất cả các module route lại một chỗ.
 * Khi thêm module mới (courses, sessions, attendance, leave-requests...) chỉ cần đăng ký tại đây.
 */
const express = require('express');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const courseRoutes = require('./course.routes');
const sessionRoutes = require('./session.routes');
const attendanceRoutes = require('./attendance.routes');
const reportRoutes = require('./report.routes');
const leaveRequestRoutes = require('./leaveRequest.routes');
const classroomRoutes = require('./classroom.routes');
const securityRoutes = require('./security.routes');
const scheduleRoutes = require('./schedule.routes');
const semesterRoutes = require('./semester.routes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/courses', courseRoutes);
router.use('/sessions', sessionRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/reports', reportRoutes);
router.use('/leave-requests', leaveRequestRoutes);
router.use('/classrooms', classroomRoutes);
router.use('/security', securityRoutes);
router.use('/schedules', scheduleRoutes);
router.use('/semesters', semesterRoutes);

module.exports = router;
