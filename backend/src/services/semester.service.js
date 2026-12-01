/**
 * Semester Service - Nghiệp vụ Quản lý Học kỳ & Chuyển đổi kỳ hiện tại.
 */
const semesterModel = require('../models/semester.model');
const { withTransaction } = require('../utils/transaction');
const AppError = require('../utils/AppError');
const PG_ERROR = require('../utils/pgErrors');

const handleDuplicateCode = (err) => {
    if (err.code === PG_ERROR.UNIQUE_VIOLATION) {
        throw new AppError('Mã học kỳ đã tồn tại trên hệ thống', 409);
    }
    throw err;
};

const listSemesters = async (filters = {}) => {
    const semesters = await semesterModel.findAll(filters);
    const currentSemester = semesters.find((s) => s.is_current) || semesters[0] || null;
    return {
        semesters,
        current_semester: currentSemester,
    };
};

const getCurrentSemester = async () => {
    const current = await semesterModel.findCurrent();
    if (!current) {
        throw new AppError('Hệ thống chưa cấu hình học kỳ nào', 404);
    }
    return current;
};

const getSemesterById = async (id) => {
    const semester = await semesterModel.findById(id);
    if (!semester) {
        throw new AppError('Không tìm thấy học kỳ', 404);
    }
    return semester;
};

const createSemester = async (data) => {
    if (data.isCurrent && !data.isActive) {
        throw new AppError('Học kỳ đang hoạt động hiện tại phải ở trạng thái kích hoạt', 400);
    }

    try {
        const createdId = await withTransaction(async (db) => {
            if (data.isCurrent) {
                await semesterModel.clearCurrent(db);
            }
            return semesterModel.create(data, db);
        });
        return semesterModel.findById(createdId);
    } catch (err) {
        handleDuplicateCode(err);
    }
};

const updateSemester = async (id, updateFields) => {
    const existing = await getSemesterById(id);

    const mergedStart = updateFields.startDate !== undefined ? updateFields.startDate : existing.start_date;
    const mergedEnd = updateFields.endDate !== undefined ? updateFields.endDate : existing.end_date;
    const mergedIsActive = updateFields.isActive !== undefined ? updateFields.isActive : existing.is_active;

    if (mergedStart && mergedEnd && mergedEnd < mergedStart) {
        throw new AppError('Ngày kết thúc phải sau hoặc bằng Ngày bắt đầu', 400);
    }

    if (existing.is_current && updateFields.isCurrent === false) {
        throw new AppError('Không thể bỏ đánh dấu học kỳ hiện tại trực tiếp. Hãy chọn một học kỳ khác làm kỳ hiện tại!', 400);
    }

    if (existing.is_current && updateFields.isActive === false) {
        throw new AppError('Không thể tạm ngưng học kỳ đang hoạt động hiện tại. Hãy chuyển sang học kỳ khác trước!', 400);
    }

    if (updateFields.isCurrent === true && !mergedIsActive) {
        throw new AppError('Không thể đặt học kỳ đang tạm ngưng làm học kỳ hiện tại', 400);
    }

    try {
        await withTransaction(async (db) => {
            if (updateFields.isCurrent === true) {
                await semesterModel.clearCurrent(db);
            }
            await semesterModel.update(id, updateFields, db);
        });
        return semesterModel.findById(id);
    } catch (err) {
        handleDuplicateCode(err);
    }
};

const setCurrentSemester = async (id) => {
    await getSemesterById(id);
    await withTransaction(async (db) => {
        await semesterModel.clearCurrent(db);
        await semesterModel.setCurrent(id, db);
    });
    return semesterModel.findById(id);
};

const deleteSemester = async (id) => {
    const existing = await getSemesterById(id);
    if (existing.is_current) {
        throw new AppError('Không thể xóa học kỳ đang hoạt động hiện tại', 400);
    }
    if (Number(existing.course_count || 0) > 0) {
        throw new AppError(
            `Không thể xóa học kỳ này vì đang có ${existing.course_count} lớp học phần thuộc học kỳ`,
            409
        );
    }
    await semesterModel.remove(id);
};

module.exports = {
    listSemesters,
    getCurrentSemester,
    getSemesterById,
    createSemester,
    updateSemester,
    setCurrentSemester,
    deleteSemester,
};
