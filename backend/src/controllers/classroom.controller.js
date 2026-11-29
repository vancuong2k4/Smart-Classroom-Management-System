/**
 * Classroom Controller - Nhận request và trả response chuẩn hóa cho module Phòng học & Hạ tầng Mạng.
 */
const classroomService = require('../services/classroom.service');
const { sendSuccess } = require('../utils/response');
const { extractClientIp } = require('../utils/network');

const list = async (req, res) => {
    const { building, is_active, search } = req.query;
    const isActive = is_active === 'true' ? true : is_active === 'false' ? false : undefined;

    const classrooms = await classroomService.listClassrooms({
        building,
        isActive,
        search,
    });

    return sendSuccess(res, {
        message: 'Lấy danh sách phòng học thành công',
        data: { classrooms },
    });
};

const getById = async (req, res) => {
    const classroom = await classroomService.getClassroomById(Number(req.params.id));
    return sendSuccess(res, {
        message: 'Lấy thông tin phòng học thành công',
        data: { classroom },
    });
};

const create = async (req, res) => {
    const classroom = await classroomService.createClassroom(req.body);
    return sendSuccess(res, {
        statusCode: 201,
        message: 'Tạo phòng học thành công',
        data: { classroom },
    });
};

const update = async (req, res) => {
    const classroom = await classroomService.updateClassroom(Number(req.params.id), req.body);
    return sendSuccess(res, {
        message: 'Cập nhật phòng học thành công',
        data: { classroom },
    });
};

const remove = async (req, res) => {
    await classroomService.deleteClassroom(Number(req.params.id));
    return sendSuccess(res, {
        message: 'Đã xóa phòng học khỏi hệ thống',
    });
};

const myNetwork = async (req, res) => {
    const clientIp = extractClientIp(req);
    const networkInfo = await classroomService.checkMyNetwork(clientIp);
    return sendSuccess(res, {
        message: 'Kiểm tra thông tin mạng hiện tại thành công',
        data: networkInfo,
    });
};

const testIp = async (req, res) => {
    const result = await classroomService.testCidrMatch(req.body);
    return sendSuccess(res, {
        message: 'Kiểm tra khớp dải IP CIDR thành công',
        data: result,
    });
};

module.exports = {
    list,
    getById,
    create,
    update,
    remove,
    myNetwork,
    testIp,
};
