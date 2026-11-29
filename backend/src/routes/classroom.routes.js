const express = require('express');
const classroomController = require('../controllers/classroom.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { validateIdParams } = require('../validators/common.validator');
const {
    validateCreateClassroom,
    validateUpdateClassroom,
    validateTestIp,
} = require('../validators/classroom.validator');
const ROLES = require('../constants/roles');

const router = express.Router();
const { ADMIN, LECTURER } = ROLES;

// Tất cả API phòng học đều yêu cầu đăng nhập
router.use(authenticate);

// Tiện ích kiểm tra mạng (đặt trước /:id để tránh trùng route param)
router.get('/my-network', authorize(ADMIN, LECTURER), classroomController.myNetwork);
router.post('/test-ip', authorize(ADMIN, LECTURER), validateTestIp, classroomController.testIp);

// CRUD Phòng học
router.get('/', authorize(ADMIN, LECTURER), classroomController.list);
router.get('/:id', authorize(ADMIN, LECTURER), validateIdParams('id'), classroomController.getById);
router.post('/', authorize(ADMIN), validateCreateClassroom, classroomController.create);
router.patch('/:id', authorize(ADMIN), validateIdParams('id'), validateUpdateClassroom, classroomController.update);
router.delete('/:id', authorize(ADMIN), validateIdParams('id'), classroomController.remove);

module.exports = router;
