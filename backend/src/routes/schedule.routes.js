const express = require('express');
const scheduleController = require('../controllers/schedule.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { validateIdParams } = require('../validators/common.validator');
const {
    validateCreateSchedule,
    validateUpdateSchedule,
    validateCheckConflict,
} = require('../validators/schedule.validator');
const ROLES = require('../constants/roles');

const router = express.Router();
const { ADMIN, LECTURER, STUDENT } = ROLES;

router.use(authenticate);

// Lịch học hôm nay & Toàn tuần (mọi vai trò đã đăng nhập đều xem được theo phạm vi của mình)
router.get('/today', authorize(ADMIN, LECTURER, STUDENT), scheduleController.today);
router.get('/', authorize(ADMIN, LECTURER, STUDENT), scheduleController.list);

// Kiểm tra xung đột phòng học / giảng viên (Admin & Giảng viên)
router.post('/check-conflict', authorize(ADMIN, LECTURER), validateCheckConflict, scheduleController.checkConflict);

// CRUD Lịch học (Admin quản lý tất cả, Giảng viên quản lý lớp mình phụ trách)
router.post('/', authorize(ADMIN, LECTURER), validateCreateSchedule, scheduleController.create);
router.patch('/:id', authorize(ADMIN, LECTURER), validateIdParams('id'), validateUpdateSchedule, scheduleController.update);
router.delete('/:id', authorize(ADMIN, LECTURER), validateIdParams('id'), scheduleController.remove);

module.exports = router;
