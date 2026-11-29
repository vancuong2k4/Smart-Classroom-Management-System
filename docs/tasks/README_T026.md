# Task T026: Trung Tâm Giám Sát & Nhật Ký Bảo Mật (Fraud Detection & Security Audit)

## Bảng Thông Tin

| Thuộc tính | Giá trị |
|---|---|
| **Task ID** | T026 |
| **Stream** | Fullstack (Database + Backend + Frontend Web) |
| **Epic** | Chống Gian Lận Đa Lớp, Giám Sát An Ninh & Nhật Ký Kiểm Toán |
| **Người phụ trách** | AI Assistant / Fullstack Engineer |
| **Trạng thái** | ✅ Hoàn thành |
| **Definition of Done** | - Migration tạo bảng `security_logs` + đồng bộ lịch sử `INVALID_LOCATION` từ `attendance_records`.<br>- Tự động ghi log mọi nỗ lực vi phạm tại `attendance.service.js` (`DEVICE_MISMATCH`, `INVALID_IP`, `OUT_OF_GPS_RANGE`, `EXPIRED_QR`, `LOCKED_ACCOUNT_ATTEMPT`, `NOT_ENROLLED_ATTEMPT`) và thao tác quản trị tại `user.service.js` (`DEVICE_UNBIND`, `ACCOUNT_LOCK_TOGGLE`).<br>- Bộ API `/api/security/overview`, `/api/security/logs`, `/api/security/audit-logs` có phân quyền chuẩn RBAC (`ADMIN` xem toàn hệ thống, `LECTURER` chỉ xem lớp mình dạy).<br>- Giao diện Web `SecurityAudit.jsx` (`/security`): Thẻ KPI, Biểu đồ xu hướng theo ngày, Danh sách Sinh viên Cần Lưu ý (kèm nút Khóa/Mở khóa nhanh cho Admin), 3 Tab Nhật ký Bảo mật / Sửa điểm danh thủ công / Trạng thái 4 Lớp Bảo vệ. |

---

## 1. Mục Tiêu

Hệ thống SCMS có hàng rào bảo vệ 4 lớp (Dynamic QR 10s + PostGIS GPS + Wi-Fi CIDR + Device Binding), nhưng trước đây phần lớn các lượt chặn gian lận (sai thiết bị, QR hết hạn, tài khoản bị khóa) chỉ trả về lỗi cho sinh viên mà **chưa được lưu vết tập trung** để Admin/Giảng viên theo dõi.

**Task T026** xây dựng **Trung Tâm Giám Sát & Nhật Ký Bảo Mật** giúp:
1. Lưu vết 100% các nỗ lực gian lận bị chặn và hành động bảo mật quan trọng.
2. Phân tích xu hướng theo ngày và phát hiện các tài khoản sinh viên có dấu hiệu vi phạm lặp lại nhiều lần.
3. Gom toàn bộ **Nhật ký Sửa điểm danh thủ công (`attendance_audit_logs`)** và **Nhật ký Chặn gian lận (`security_logs`)** vào một trung tâm giám sát minh bạch duy nhất.

---

## 2. Những Thay Đổi & File Thực Hiện

### Database Migration:
- `backend/migrations/20261129160000-add-security-logs.js`
- `backend/migrations/sqls/20261129160000-add-security-logs-up.sql`
- `backend/migrations/sqls/20261129160000-add-security-logs-down.sql`

### Backend:
- `backend/src/models/securityLog.model.js`:
  - `createLog` / `recordSafe`: Ghi log bảo mật an toàn (non-blocking) kèm tọa độ PostGIS, `INET`, `device_id`, `registered_device_id`, khoảng cách GPS.
  - `getOverviewStats`: Tổng hợp KPI, biểu đồ xu hướng theo ngày (`generate_series`), Top sinh viên bị cảnh báo nhiều lần.
  - `findSecurityLogs` & `findGlobalAuditLogs`: Truy vấn phân trang có lọc đa điều kiện (`eventType`, `severity`, `courseId`, `days`, `search`) và phân quyền theo vai trò.
- `backend/src/services/security.service.js`, `backend/src/controllers/security.controller.js`, `backend/src/routes/security.routes.js`, `backend/src/routes/index.js`: Expose `/api/security/*`.
- `backend/src/services/attendance.service.js`: Tự động ghi log cho 6 tình huống chặn điểm danh.
- `backend/src/services/user.service.js`: Tự động ghi log cho `DEVICE_UNBIND` và `ACCOUNT_LOCK_TOGGLE`.

### Frontend Web:
- `frontend-web/src/pages/SecurityAudit.jsx`: Trang Trung Tâm Giám Sát & Nhật Ký Bảo Mật hoàn chỉnh.
- `frontend-web/src/App.jsx` & `frontend-web/src/components/Layout.jsx`: Đăng ký route `/security` và bổ sung mục **Giám sát & Bảo mật** vào nhóm **Hạ tầng & Quản trị** trên Sidebar.

---

## 3. API Endpoints Mới

- `GET /api/security/overview` — Thống kê KPI bảo mật, xu hướng theo ngày (`dailyTrend`), Top sinh viên vi phạm (`topFlaggedStudents`) — *ADMIN, LECTURER*.
- `GET /api/security/logs` — Danh sách nhật ký chặn gian lận & sự kiện bảo mật (hỗ trợ lọc `eventType`, `severity`, `courseId`, `days`, `search`, `limit`, `offset`) — *ADMIN, LECTURER*.
- `GET /api/security/audit-logs` — Danh sách nhật ký chỉnh sửa điểm danh thủ công toàn hệ thống / theo lớp phụ trách — *ADMIN, LECTURER*.

---

## 4. Kết Quả Kiểm Thử

- **Migration Supabase Cloud DB**: `20261129160000-add-security-logs` thực thi thành công (`Done`).
- **Backend Integration Test** (chạy trực tiếp trên Supabase DB):
  - Ghi nhận `security_logs` (PostGIS, INET, Device ID): ✅ PASSED
  - Tổng hợp KPI, `dailyTrend` 14 ngày & `topFlaggedStudents`: ✅ PASSED
  - Bộ lọc Security Logs (`eventType`, `severity`, `search`, `host(ip_address)`): ✅ PASSED
  - Truy vấn Audit Logs toàn hệ thống: ✅ PASSED
- **Frontend ESLint (`npm run lint`)**: 0 errors, 0 warnings.
- **Frontend Production Build (`npm run build`)**: Thành công trong 2.59s.
