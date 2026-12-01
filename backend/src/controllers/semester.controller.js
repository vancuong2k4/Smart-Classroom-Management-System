/**
 * Semester Controller - Tiếp nhận request và trả response cho module Học kỳ.
 */
const semesterService = require('../services/semester.service');
const { sendSuccess } = require('../utils/response');

const list = async (req, res) => {
    const { is_active } = req.query;
    const isActive = is_active === 'true' ? true : is_active === 'false' ? false : undefined;
    const data = await semesterService.listSemesters({ isActive });
    return sendSuccess(res, {
        message: 'Lấy danh sách học kỳ thành công',
        data,
    });
};

const current = async (req, res) => {
    const semester = await semesterService.getCurrentSemester();
    return sendSuccess(res, {
        message: 'Lấy học kỳ hiện tại thành công',
        data: { semester },
    });
};

const getById = async (req, res) => {
    const semester = await semesterService.getSemesterById(Number(req.params.id));
    return sendSuccess(res, {
        message: 'Lấy thông tin học kỳ thành công',
        data: { semester },
    });
};

const create = async (req, res) => {
    const semester = await semesterService.createSemester(req.body);
    return sendSuccess(res, {
        statusCode: 201,
        message: 'Tạo học kỳ mới thành công',
        data: { semester },
    });
};

const update = async (req, res) => {
    const semester = await semesterService.updateSemester(Number(req.params.id), req.body);
    return sendSuccess(res, {
        message: 'Cập nhật học kỳ thành công',
        data: { semester },
    });
};

const setCurrent = async (req, res) => {
    const semester = await semesterService.setCurrentSemester(Number(req.params.id));
    return sendSuccess(res, {
        message: `Đã chuyển học kỳ hiện tại sang ${semester.name} • ${semester.academic_year}`,
        data: { semester },
    });
};

const remove = async (req, res) => {
    await semesterService.deleteSemester(Number(req.params.id));
    return sendSuccess(res, {
        message: 'Đã xóa học kỳ khỏi hệ thống',
    });
};

module.exports = {
    list,
    current,
    getById,
    create,
    update,
    setCurrent,
    remove,
};
