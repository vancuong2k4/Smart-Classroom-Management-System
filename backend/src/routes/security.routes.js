const express = require('express');
const securityController = require('../controllers/security.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const ROLES = require('../constants/roles');

const router = express.Router();
const { ADMIN, LECTURER } = ROLES;

// Chỉ ADMIN và LECTURER mới được truy cập Trung Tâm Giám Sát & Nhật Ký Bảo Mật
router.use(authenticate, authorize(ADMIN, LECTURER));

router.get('/overview', securityController.overview);
router.get('/logs', securityController.listLogs);
router.get('/audit-logs', securityController.listAuditLogs);

module.exports = router;
