# README_T023 — Điểm Danh Thủ Công Có Nhật Ký (Manual Attendance Override & Audit Log)

## 1. Bảng Thông Tin

| Thuộc tính | Chi tiết |
|---|---|
| **Task ID** | T023 |
| **Stream** | Fullstack / Database / Backend API / Frontend Web |
| **Epic** | Cứu Hộ Điểm Danh Thực Tế & Minh Bạch Hóa Lịch Sử Chỉnh Sửa |
| **Người phụ trách** | Trần Văn Cường (Solo Maintainer) |
| **Trạng thái** | ✅ Hoàn thành (Migration DB OK, Integration Test 11/11 Passed, Web Build & ESLint 0 lỗi) |
| **Definition of Done** | - Tạo migration thêm bảng `attendance_audit_logs` và các index truy vấn theo phiên, môn học, sinh viên.<br>- API `PATCH /api/attendance/manual` cho phép Giảng viên phụ trách lớp / Admin ghi đè trạng thái điểm danh trong DB transaction, bắt buộc nhập lý do (3–500 ký tự), chống ghi đè trùng trạng thái.<br>- API `GET /api/attendance/audit-logs/session/:sessionId` và `GET /api/attendance/audit-logs/course/:courseId` trả về nhật ký chỉnh sửa chi tiết.<br>- Bổ sung thông tin `override_count`, `last_override_reason`, `last_override_at`, `last_override_by_name` vào `getFullSessionRoster`.<br>- Web `Statistics.jsx`: Nút **"Sửa"** ngay trên từng sinh viên trong Sổ Điểm danh Chi tiết, Sub-modal chọn trạng thái + gợi ý lý do nhanh, Tab Nhật ký phiên học và Bảng Nhật ký Toàn Môn học.<br>- Cập nhật `README.md` và tài liệu Task `T023`. |

---

## 2. Mục Tiêu

1. **Xử lý tình huống bất khả kháng trên giảng đường:** Giải quyết triệt để các trường hợp sinh viên có mặt thực tế nhưng không thể tự điểm danh qua QR (điện thoại hết pin, vỡ camera, lỗi GPS trong phòng học bê tông dày).
2. **Đảm bảo tính minh bạch, chống gian lận nội bộ:** Mọi thao tác chỉnh sửa thủ công trạng thái điểm danh đều bắt buộc ghi lý do cụ thể và được lưu vết vĩnh viễn vào bảng `attendance_audit_logs` (Ai sửa, trạng thái cũ $\rightarrow$ mới, lý do, thời gian) theo nguyên tắc nguyên tử (Database Transaction).
3. **Đồng bộ tự động số liệu:** Khi giảng viên chỉnh sửa điểm danh thủ công, tỷ lệ chuyên cần, cờ cảnh báo **`CẤM THI`**, file xuất CSV và lịch sử điểm danh trên App Mobile của sinh viên tự động phản ánh trạng thái mới ngay lập tức.

---

## 3. Những Gì Đã Làm (Files Created & Modified)

### A. Database & Migration
- `backend/migrations/20261128221500-add-attendance-audit-logs.js`
- `backend/migrations/sqls/20261128221500-add-attendance-audit-logs-up.sql`
- `backend/migrations/sqls/20261128221500-add-attendance-audit-logs-down.sql`
  - Tạo bảng `attendance_audit_logs` (`session_id`, `student_id`, `course_id`, `changed_by`, `old_status`, `new_status`, `reason`, `created_at`) kèm ràng buộc `CHECK (char_length(trim(reason)) >= 3)` và 3 chỉ mục (`idx_audit_logs_session_id`, `idx_audit_logs_course_id`, `idx_audit_logs_student_id`).

### B. Backend API (`backend/src/`)
- [`backend/src/models/attendance.model.js`](file:///d:/github/Smart-Classroom-Management-System/backend/src/models/attendance.model.js):
  - Nâng cấp `getFullSessionRoster(sessionId)` trả về thêm `override_count`, `last_override_reason`, `last_override_at`, `last_override_by_name`.
  - Bổ sung `findBySessionAndStudentForUpdate`, `upsertManualRecord` (giữ nguyên tọa độ GPS và IP gốc nếu SV đã quét QR trước đó), `createAuditLog`, `findAuditLogsBySession`, `findAuditLogsByCourse` dùng chung `AUDIT_LOG_BASE_SELECT`.
- [`backend/src/validators/attendance.validator.js`](file:///d:/github/Smart-Classroom-Management-System/backend/src/validators/attendance.validator.js):
  - Bổ sung `validateManualOverride`: kiểm tra `sessionId`, `studentId` nguyên dương, `status` thuộc 5 trạng thái hợp lệ (`PRESENT`, `LATE`, `EXCUSED`, `ABSENT`, `INVALID_LOCATION`), và `reason` dài 3–500 ký tự.
- [`backend/src/services/attendance.service.js`](file:///d:/github/Smart-Classroom-Management-System/backend/src/services/attendance.service.js):
  - Tách helper `assertManageableSession(currentUser, sessionId)` kiểm tra tồn tại phiên & quyền sở hữu lớp (`ADMIN` hoặc `LECTURER` phụ trách).
  - Bổ sung `manualOverride`: kiểm tra SV có thuộc danh sách lớp (`enrollmentModel.isEnrolled`), mở `withTransaction` khóa bản ghi `FOR UPDATE`, chặn no-op (`oldStatus === status`), cập nhật `attendance_records` và ghi `attendance_audit_logs` trong cùng 1 transaction.
  - Bổ sung `getSessionAuditLogs` và `getCourseAuditLogs`.
- [`backend/src/controllers/attendance.controller.js`](file:///d:/github/Smart-Classroom-Management-System/backend/src/controllers/attendance.controller.js) & [`backend/src/routes/attendance.routes.js`](file:///d:/github/Smart-Classroom-Management-System/backend/src/routes/attendance.routes.js):
  - Đăng ký `PATCH /api/attendance/manual`, `GET /api/attendance/audit-logs/session/:sessionId`, `GET /api/attendance/audit-logs/course/:courseId`.

### C. Frontend Web (`frontend-web/src/pages/Statistics.jsx`)
- Bổ sung cột **"Thao tác"** với nút **"Sửa"** cho từng sinh viên trong **Modal Sổ Điểm danh Chi tiết** và huy hiệu `Đã sửa tay (N)` kèm tooltip lý do mới nhất.
- Xây dựng **Sub-modal Điểm danh Thủ công**: hiển thị thông tin sinh viên, trạng thái hiện tại, 5 nút chọn trạng thái mới, nút điền nhanh lý do thường gặp và ô nhập lý do bắt buộc.
- Bổ sung **Tab Nhật ký chỉnh sửa** ngay trong Modal buổi học và thẻ **Nhật ký Chỉnh sửa Điểm danh Toàn Môn học (Audit Log)** dùng chung `renderAuditLogsTable`.

---

## 4. Cách Chạy & Cách Sử Dụng

1. **Chạy migration (nếu đồng bộ DB mới):**
   ```bash
   cd backend
   npm run migrate
   ```
2. **API mới:**
   * `PATCH /api/attendance/manual` — Body JSON: `{ "sessionId": 1, "studentId": 2, "status": "PRESENT", "reason": "SV hết pin, GV xác nhận có mặt" }`
   * `GET /api/attendance/audit-logs/session/:sessionId`
   * `GET /api/attendance/audit-logs/course/:courseId`

---

## 5. Quyết Định Kỹ Thuật

1. **Atomic Transaction (`withTransaction` + `FOR UPDATE`):** Đảm bảo thao tác đọc trạng thái cũ, cập nhật `attendance_records` và ghi vào `attendance_audit_logs` luôn nhất quán, không bị race condition hoặc thiếu nhật ký khi có sự cố giữa chừng.
2. **Giữ nguyên bằng chứng quét QR gốc khi ghi đè thủ công:** Trong `upsertManualRecord`, nếu sinh viên từng quét QR (có `scanned_location` và `scanned_ip`, ví dụ trường hợp bị `INVALID_LOCATION`), thao tác sửa thủ công chỉ đổi `status` và giữ nguyên tọa độ/IP gốc để đối chiếu hậu kiểm về sau.
3. **Tách `PATCH /api/attendance/manual` khỏi `/api/attendance/checkin`:** Tránh bị giới hạn rate limit khắt khe (`checkinLimiter`: 10 lần/phút) của luồng sinh viên quét QR.

---

## 6. Kết Quả Kiểm Thử

- **Migration trên Supabase Cloud:** Chạy `npm run migrate --prefix backend` thành công (`20261128221500-add-attendance-audit-logs`).
- **Kiểm thử tích hợp API (11/11 Assertions Passed):** Kiểm tra phân quyền 403 cho `STUDENT` và `LECTURER` lớp khác, validate 400 cho lý do ngắn / trạng thái sai / no-op, ghi đè đa lần trong transaction, kiểm tra `full_roster.override_count` và các endpoint Audit Log theo phiên/môn.
- **Frontend Web Build & Lint:** `npm run build --prefix frontend-web` (`✓ built in 3.72s`) và `npm run lint --prefix frontend-web` (0 lỗi, 0 cảnh báo).

---

## 7. ⚠️ Lưu Ý & Việc Còn Tồn Đọng

- [x] Toàn bộ chức năng cốt lõi Điểm danh thủ công & Audit Log đã hoàn tất và chạy ổn định.
- [ ] Có thể mở rộng thêm nút xuất nhật ký chỉnh sửa (Audit Log) thành một sheet/file CSV riêng nếu quy chế đào tạo yêu cầu nộp kèm cuối kỳ.
