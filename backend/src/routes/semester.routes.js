const express = require('express');
const semesterController = require('../controllers/semester.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { validateIdParams } = require('../validators/common.validator');
const {
    validateCreateSemester,
    validateUpdateSemester,
} = require('../validators/semester.validator');
const ROLES = require('../constants/roles');

const router = express.Router();
const { ADMIN, LECTURER, STUDENT } = ROLES;

router.use(authenticate);

// Tất cả người dùng đã đăng nhập đều xem được danh sách học kỳ & học kỳ hiện tại
router.get('/current', authorize(ADMIN, LECTURER, STUDENT), semesterController.current);
router.get('/', authorize(ADMIN, LECTURER, STUDENT), semesterController.list);
router.get('/:id', authorize(ADMIN, LECTURER, STUDENT), validateIdParams('id'), semesterController.getById);

// Quản trị viên quản lý & chuyển đổi học kỳ hiện tại
router.post('/', authorize(ADMIN), validateCreateSemester, semesterController.create);
router.patch('/:id', authorize(ADMIN), validateIdParams('id'), validateUpdateSemester, semesterController.update);
router.post('/:id/set-current', authorize(ADMIN), validateIdParams('id'), semesterController.setCurrent);
router.delete('/:id', authorize(ADMIN), validateIdParams('id'), semesterController.remove);

module.exports = router;
