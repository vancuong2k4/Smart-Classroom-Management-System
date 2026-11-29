const attendanceModel = require('../models/attendance.model');
const enrollmentModel = require('../models/enrollment.model');
const sessionModel = require('../models/session.model');
const userModel = require('../models/user.model');
const securityLogModel = require('../models/securityLog.model');
const courseService = require('./course.service');
const qrService = require('./qr.service');
const { withTransaction } = require('../utils/transaction');
const AppError = require('../utils/AppError');

const checkin = async (user, { token, latitude, longitude, ipAddress, deviceId }) => {
    // 0. Kiểm tra tài khoản & Khóa thiết bị (Device Binding chống điểm danh hộ)
    const dbUser = await userModel.findById(user.id);
    if (!dbUser) {
        throw new AppError('User not found', 404);
    }
    if (dbUser.is_locked) {
        await securityLogModel.recordSafe({
            eventType: 'LOCKED_ACCOUNT_ATTEMPT',
            severity: 'HIGH',
            userId: user.id,
            ipAddress,
            deviceId: typeof deviceId === 'string' ? deviceId.trim() : null,
            latitude,
            longitude,
            details: `Tài khoản đang bị khóa (${dbUser.username}) cố gắng thực hiện điểm danh.`,
        });
        throw new AppError('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Admin!', 403);
    }

    if (!deviceId || typeof deviceId !== 'string' || deviceId.trim() === '') {
        throw new AppError('Mã định danh thiết bị (deviceId) là bắt buộc khi điểm danh', 400);
    }
    const cleanDeviceId = deviceId.trim();

    if (!dbUser.device_id) {
        // Lần đầu điểm danh trên thiết bị: Tự động liên kết thiết bị
        await userModel.update(user.id, { deviceId: cleanDeviceId });
    } else if (dbUser.device_id !== cleanDeviceId) {
        // Thiết bị không khớp với thiết bị đã đăng ký -> Ghi nhận nghi vấn quét hộ
        await securityLogModel.recordSafe({
            eventType: 'DEVICE_MISMATCH',
            severity: 'HIGH',
            userId: user.id,
            ipAddress,
            deviceId: cleanDeviceId,
            registeredDeviceId: dbUser.device_id,
            latitude,
            longitude,
            details: `Cảnh báo dùng thiết bị lạ quét mã (Thiết bị gửi: ${cleanDeviceId.slice(0, 16)}..., Thiết bị đã khóa: ${dbUser.device_id.slice(0, 16)}...)`,
        });
        throw new AppError('Tài khoản này đã được liên kết với một thiết bị khác. Vui lòng liên hệ Admin để đổi thiết bị!', 403);
    }

    // 1. Xác thực Token quét được
    const sessionId = await qrService.verifyToken(token);
    if (!sessionId) {
        await securityLogModel.recordSafe({
            eventType: 'EXPIRED_QR',
            severity: 'MEDIUM',
            userId: user.id,
            ipAddress,
            deviceId: cleanDeviceId,
            latitude,
            longitude,
            details: 'Quét mã QR không hợp lệ hoặc đã hết hạn xoay vòng 10 giây (nghi vấn dùng ảnh chụp màn hình cũ).',
        });
        throw new AppError('Mã QR không hợp lệ hoặc đã hết hạn', 400);
    }

    // 2. Fetch thông tin phiên + Tính toán ngay trên Database (Khoảng cách, IP)
    let context;
    try {
        context = await attendanceModel.checkSessionContext(sessionId, longitude, latitude, ipAddress);
    } catch (err) {
        if (err.message.includes('Invalid IP address format')) {
            throw new AppError('Định dạng IP không tương thích với mạng của nhà trường', 400);
        }
        throw err;
    }

    if (!context) throw new AppError('Không tìm thấy phiên điểm danh', 404);

    if (context.session_status !== 'ACTIVE') {
        throw new AppError('Phiên điểm danh đã kết thúc', 403);
    }

    // 3. Phân quyền: Sinh viên phải nằm trong danh sách lớp
    const isEnrolled = await enrollmentModel.isEnrolled(context.course_id, user.id);
    if (!isEnrolled) {
        await securityLogModel.recordSafe({
            eventType: 'NOT_ENROLLED_ATTEMPT',
            severity: 'LOW',
            userId: user.id,
            courseId: context.course_id,
            sessionId,
            ipAddress,
            deviceId: cleanDeviceId,
            latitude,
            longitude,
            details: `Sinh viên không thuộc danh sách lớp ${context.course_code} nhưng cố gắng quét mã phiên #${sessionId}.`,
        });
        throw new AppError('Bạn không có trong danh sách đăng ký của lớp học này', 403);
    }

    // 4. Xử lý logic nghiệp vụ chống gian lận
    let finalStatus = 'PRESENT';
    let errorMessage = null;
    let fraudEventType = null;

    if (!context.is_ip_valid) {
        finalStatus = 'INVALID_LOCATION';
        fraudEventType = 'INVALID_IP';
        errorMessage = 'Điểm danh thất bại: Bạn đang không kết nối vào mạng Wi-Fi của trường.';
    } else if (context.distance_meters > context.radius_meters) {
        finalStatus = 'INVALID_LOCATION';
        fraudEventType = 'OUT_OF_GPS_RANGE';
        errorMessage = `Điểm danh thất bại: Bạn cách bục giảng ${Math.round(context.distance_meters)}m (Cho phép tối đa ${context.radius_meters}m). Vui lòng di chuyển vào trong lớp.`;
    } else {
        // Kiểm tra đi muộn
        const minutesSinceStart = (Date.now() - new Date(context.start_time).getTime()) / 60000;
        if (minutesSinceStart > context.late_after_minutes) {
            finalStatus = 'LATE';
        }
    }

    // 5. Luôn ghi lại kết quả quét mã (Dù ngoài khoảng cách vẫn lưu để GV kiểm tra lịch sử gian lận)
    const record = await attendanceModel.upsertRecord({
        sessionId,
        studentId: user.id,
        lon: longitude,
        lat: latitude,
        ipAddress,
        status: finalStatus
    });

    if (fraudEventType) {
        await securityLogModel.recordSafe({
            eventType: fraudEventType,
            severity: 'HIGH',
            userId: user.id,
            courseId: context.course_id,
            sessionId,
            ipAddress,
            deviceId: cleanDeviceId,
            distanceMeters: Math.round(context.distance_meters),
            allowedRadiusMeters: context.radius_meters,
            latitude,
            longitude,
            details: errorMessage,
        });
    }

    // 6. Trả lỗi nếu vi phạm nội quy để Front-end hiển thị popup đỏ
    if (errorMessage) {
        throw new AppError(errorMessage, 400);
    }

    return {
        status: finalStatus,
        distanceMeters: Math.round(context.distance_meters),
        sessionNumber: context.session_number,
        courseCode: context.course_code,
        courseName: context.course_name,
        record
    };
};

/**
 * Đảm bảo phiên học tồn tại và người dùng có quyền quản lý lớp học phần của phiên đó (ADMIN hoặc GV phụ trách).
 */
const assertManageableSession = async (currentUser, sessionId) => {
    const session = await sessionModel.findById(sessionId);
    if (!session) {
        throw new AppError('Không tìm thấy phiên điểm danh', 404);
    }
    await courseService.getManageableCourse(currentUser, session.course_id);
    return session;
};

/**
 * Điểm danh thủ công / Sửa trạng thái điểm danh của sinh viên kèm ghi nhật ký (Audit Log).
 * Dùng transaction để đảm bảo cập nhật bảng điểm danh và ghi log luôn đồng bộ nguyên tử.
 */
const manualOverride = async (currentUser, { sessionId, studentId, status, reason }) => {
    const session = await assertManageableSession(currentUser, sessionId);

    const isEnrolled = await enrollmentModel.isEnrolled(session.course_id, studentId);
    if (!isEnrolled) {
        throw new AppError('Sinh viên không thuộc danh sách đăng ký của lớp học này', 400);
    }

    return withTransaction(async (db) => {
        const existing = await attendanceModel.findBySessionAndStudentForUpdate(sessionId, studentId, db);
        const oldStatus = existing ? existing.status : 'ABSENT';

        if (oldStatus === status) {
            throw new AppError('Sinh viên hiện đã ở trạng thái này, không cần cập nhật', 400);
        }

        const record = await attendanceModel.upsertManualRecord(
            { sessionId, studentId, status },
            db
        );

        const auditLog = await attendanceModel.createAuditLog(
            {
                sessionId,
                studentId,
                courseId: session.course_id,
                changedBy: currentUser.id,
                oldStatus,
                newStatus: status,
                reason,
            },
            db
        );

        return { record, auditLog };
    });
};

const getSessionAuditLogs = async (currentUser, sessionId) => {
    await assertManageableSession(currentUser, sessionId);
    return attendanceModel.findAuditLogsBySession(sessionId);
};

const getCourseAuditLogs = async (currentUser, courseId) => {
    await courseService.getManageableCourse(currentUser, courseId);
    return attendanceModel.findAuditLogsByCourse(courseId);
};

module.exports = { checkin, manualOverride, getSessionAuditLogs, getCourseAuditLogs };
