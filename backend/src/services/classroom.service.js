/**
 * Classroom Service - Nghiệp vụ Quản lý Phòng học & Hạ tầng Mạng (Wi-Fi CIDR / GPS PostGIS).
 */
const classroomModel = require('../models/classroom.model');
const AppError = require('../utils/AppError');
const PG_ERROR = require('../utils/pgErrors');
const { suggestSubnet24 } = require('../utils/network');

const handleDuplicateCode = (err) => {
    if (err.code === PG_ERROR.UNIQUE_VIOLATION) {
        throw new AppError('Mã phòng học đã tồn tại trên hệ thống', 409);
    }
    throw err;
};

const listClassrooms = async (filters = {}) => {
    return classroomModel.findAll(filters);
};

const getClassroomById = async (id) => {
    const classroom = await classroomModel.findById(id);
    if (!classroom) {
        throw new AppError('Không tìm thấy phòng học', 404);
    }
    return classroom;
};

const createClassroom = async (data) => {
    let classroomId;
    try {
        classroomId = await classroomModel.create(data);
    } catch (err) {
        handleDuplicateCode(err);
    }
    return classroomModel.findById(classroomId);
};

const updateClassroom = async (id, data) => {
    await getClassroomById(id);
    try {
        await classroomModel.update(id, data);
    } catch (err) {
        handleDuplicateCode(err);
    }
    return classroomModel.findById(id);
};

const deleteClassroom = async (id) => {
    await getClassroomById(id);
    await classroomModel.remove(id);
};

const checkMyNetwork = async (clientIp) => {
    if (!clientIp) {
        return {
            clientIp: null,
            suggestedCidr: null,
            matchedClassrooms: [],
        };
    }
    const matchedClassrooms = await classroomModel.findMatchingByIp(clientIp);
    return {
        clientIp,
        suggestedCidr: suggestSubnet24(clientIp),
        matchedClassrooms,
    };
};

const testCidrMatch = async ({ ipRange, testIp }) => {
    return classroomModel.testIpMatch(ipRange, testIp);
};

module.exports = {
    listClassrooms,
    getClassroomById,
    createClassroom,
    updateClassroom,
    deleteClassroom,
    checkMyNetwork,
    testCidrMatch,
};
