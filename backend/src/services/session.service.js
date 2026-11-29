const sessionModel = require('../models/session.model');
const classroomModel = require('../models/classroom.model');
const courseService = require('./course.service');
const { withTransaction } = require('../utils/transaction');
const AppError = require('../utils/AppError');
const config = require('../config/session');

const openSession = async (user, courseId, data) => {
    // Chỉ ADMIN hoặc GV của lớp mới được mở phiên
    const course = await courseService.getManageableCourse(user, courseId);

    // Xác định phòng học áp dụng: ưu tiên phòng học GV chọn khi mở phiên, fallback phòng mặc định của lớp
    const targetClassroomId = data.classroomId !== undefined ? data.classroomId : course.default_classroom_id;
    let classroom = null;
    if (targetClassroomId) {
        classroom = await classroomModel.findById(targetClassroomId);
        if (!classroom && data.classroomId !== undefined) {
            throw new AppError('Phòng học được chọn không tồn tại', 404);
        }
        if (classroom && !classroom.is_active && data.classroomId !== undefined) {
            throw new AppError('Phòng học này đang tạm ngưng hoạt động', 400);
        }
    }

    const latitude = data.latitude !== undefined ? data.latitude : classroom?.latitude;
    const longitude = data.longitude !== undefined ? data.longitude : classroom?.longitude;

    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
        throw new AppError('Thiếu tọa độ GPS phòng học (vui lòng cấp quyền GPS trình duyệt hoặc chọn phòng học đã cấu hình GPS)', 400);
    }

    const radiusMeters = data.radiusMeters ?? classroom?.default_radius_meters ?? config.defaultRadiusMeters;
    const lateAfterMinutes = data.lateAfterMinutes ?? config.defaultLateAfterMinutes;
    const durationMinutes = data.durationMinutes ?? config.defaultDurationMinutes;
    const ipRange = data.ipRange ?? classroom?.ip_range ?? config.defaultIpRange;

    if (radiusMeters < config.minRadiusMeters || radiusMeters > config.maxRadiusMeters) {
        throw new AppError(`radius_meters must be between ${config.minRadiusMeters} and ${config.maxRadiusMeters}`, 400);
    }
    if (durationMinutes <= 0 || durationMinutes > config.maxDurationMinutes) {
        throw new AppError(`duration_minutes must be between 1 and ${config.maxDurationMinutes}`, 400);
    }
    if (!ipRange) {
        throw new AppError('ip_range is required (or set SCHOOL_IP_RANGE in .env)', 400);
    }

    const totalSessions = course.total_sessions || 10;
    let sessionNumber = data.sessionNumber;
    if (sessionNumber !== undefined && sessionNumber !== null) {
        sessionNumber = Number(sessionNumber);
        if (sessionNumber < 1 || sessionNumber > totalSessions) {
            throw new AppError(`session_number must be between 1 and ${totalSessions}`, 400);
        }
    }

    // Dùng transaction để lock course, đảm bảo tính tuần tự khi xử lý đồng thời
    return withTransaction(async (db) => {
        await sessionModel.lockCourse(courseId, db);

        const active = await sessionModel.findActiveByCourse(courseId, db);
        if (active) {
            throw new AppError('An active session already exists for this course', 409);
        }

        // Nếu giảng viên không chọn buổi cụ thể, tự động tính buổi tiếp theo
        if (sessionNumber === undefined || sessionNumber === null) {
            const { rows: maxRows } = await db.query(
                'SELECT COALESCE(MAX(session_number), 0) AS max_num FROM sessions WHERE course_id = $1',
                [courseId]
            );
            sessionNumber = Math.min(totalSessions, Number(maxRows[0]?.max_num || 0) + 1);
        }

        const sessionId = await sessionModel.create({
            courseId,
            lecturerId: user.id,
            classroomId: classroom ? classroom.id : null,
            latitude,
            longitude,
            ipRange,
            radiusMeters,
            lateAfterMinutes,
            durationMinutes,
            sessionNumber,
        }, db);

        // Tự động liên kết các đơn xin nghỉ phép đã được DUYỆT cho buổi học này và ghi nhận EXCUSED
        await db.query(`
            UPDATE leave_requests lr
            SET session_id = s.id
            FROM sessions s
            WHERE s.id = $1
              AND lr.course_id = $2
              AND lr.requested_date = DATE(s.start_time AT TIME ZONE 'Asia/Ho_Chi_Minh')
              AND lr.status = 'APPROVED'
              AND lr.session_id IS NULL;
        `, [sessionId, courseId]);

        await db.query(`
            INSERT INTO attendance_records (session_id, student_id, status)
            SELECT $1, student_id, 'EXCUSED'::attendance_status
            FROM leave_requests
            WHERE session_id = $1 AND status = 'APPROVED'
            ON CONFLICT (session_id, student_id)
            DO UPDATE SET status = 'EXCUSED';
        `, [sessionId]);

        return sessionModel.findById(sessionId, db);
    });
};

const getSession = async (user, sessionId) => {
    const session = await sessionModel.findById(sessionId);
    if (!session) throw new AppError('Session not found', 404);

    // Kiểm tra quyền (SV phải thuộc lớp mới xem được thông tin phiên)
    await courseService.getCourse(user, session.course_id);
    return session;
};

const listByCourse = async (user, courseId) => {
    await courseService.getCourse(user, courseId);
    return sessionModel.findByCourse(courseId);
};

const closeSession = async (user, sessionId) => {
    const session = await sessionModel.findById(sessionId);
    if (!session) throw new AppError('Session not found', 404);

    // Phải có quyền quản lý
    await courseService.getManageableCourse(user, session.course_id);

    const closed = await sessionModel.close(sessionId);
    if (!closed) throw new AppError('Session is already closed or expired', 400);
};

module.exports = { openSession, getSession, listByCourse, closeSession };
