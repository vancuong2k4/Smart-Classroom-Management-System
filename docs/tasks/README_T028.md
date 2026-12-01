# Task T028: Quản Lý Học Kỳ & Lọc Dữ Liệu Theo Từng Kỳ (Semesters & Multi-Year Filtering)

## Bảng Thông Tin

| Thuộc tính | Giá trị |
|---|---|
| **Task ID** | T028 |
| **Stream** | Fullstack (Database + Backend + Frontend Web + Frontend Mobile) |
| **Epic** | Quản lý Học kỳ, Niên khóa & Phân tách Dữ liệu Theo Kỳ |
| **Người phụ trách** | AI Assistant / Fullstack Engineer |
| **Trạng thái** | ✅ Hoàn thành |
| **Definition of Done** | - Migration tạo bảng `semesters` (ràng buộc ngày hợp lệ, partial unique index `uq_semesters_single_current` bảo đảm tối đa 1 học kỳ hiện tại), seed mặc định `HK1_2026_2027`, thêm `courses.semester_id` + backfill dữ liệu hiện có, và đổi ràng buộc mã môn thành duy nhất theo từng học kỳ (`uq_courses_code_semester`).<br>- Backend CRUD `/api/semesters` + `/api/semesters/current` + `/api/semesters/:id/set-current` xử lý nguyên tử trong transaction.<br>- Hỗ trợ lọc `semester_id` xuyên suốt các API `courses`, `schedules` (`/schedules`, `/schedules/today`, kiểm tra xung đột độc lập theo học kỳ), `leave-requests`, `security`, và `reports/me`.<br>- Web Portal thay thế badge tĩnh ở Sidebar bằng **Dynamic Semester Switcher**, bổ sung trang quản trị `/semesters` (`Semesters.jsx`), banner nhắc khi xem kỳ lịch sử và đồng bộ lọc học kỳ tại `Courses`, `Timetable`, `Statistics`, `LeaveRequests`, `QRProjector`, `SecurityAudit`.<br>- Mobile App tự động hiển thị học kỳ hiện tại trên thẻ sinh viên (`App.tsx`) kèm bộ lọc học kỳ ở danh sách môn học và `TimetableScreen.tsx`. |

---

## 1. Mục Tiêu

Trước đây Sidebar của Web Portal hiển thị cố định chữ `Học kỳ 1 • 2026 - 2027` và toàn bộ các môn học trong Database nằm chung một danh sách không phân tách theo năm học. Khi hệ thống vận hành qua các năm `2027 - 2028`, `2028 - 2029`..., dữ liệu cũ và mới sẽ bị trộn lẫn.

**Task T028** giải quyết triệt để bài toán vận hành đa học kỳ:
1. Cho phép Admin tạo, chỉnh sửa, tạm ngưng và chuyển đổi **Học kỳ hiện tại** ngay trên Web mà không cần đụng code.
2. Cho phép tạo lại cùng mã môn học ở các học kỳ/năm học khác nhau (chỉ chặn trùng mã trong cùng 1 học kỳ), đồng thời cô lập kiểm tra xung đột phòng/giảng viên theo từng học kỳ.
3. Cung cấp **Bộ chuyển đổi Học kỳ (Semester Switcher)** ở Sidebar để Giảng viên/Admin xem lại dữ liệu các kỳ cũ hoặc làm việc ở kỳ mới chỉ với 1 chạm.
4. Tự động đồng bộ học kỳ đang mở sang Mobile App của sinh viên.

---

## 2. Những Thay Đổi & File Thực Hiện

### Database Migration:
- `backend/migrations/20261201103000-add-semesters.js`
- `backend/migrations/sqls/20261201103000-add-semesters-up.sql`
- `backend/migrations/sqls/20261201103000-add-semesters-down.sql`

### Backend:
- `backend/src/models/semester.model.js`, `backend/src/validators/semester.validator.js`, `backend/src/services/semester.service.js`, `backend/src/controllers/semester.controller.js`, `backend/src/routes/semester.routes.js`: Module CRUD học kỳ, chuyển kỳ hiện tại an toàn bằng transaction, chặn xóa kỳ đang hiện tại hoặc kỳ đã có lớp.
- `backend/src/routes/index.js`: Đăng ký `/api/semesters`.
- `backend/src/models/course.model.js`, `backend/src/validators/course.validator.js`, `backend/src/services/course.service.js`, `backend/src/controllers/course.controller.js`: Tự động gán học kỳ hiện tại nếu không truyền `semester_id`, hỗ trợ lọc `?semester_id=`, cho phép chuyển/cập nhật `semester_id`.
- `backend/src/models/schedule.model.js`, `backend/src/services/schedule.service.js`, `backend/src/controllers/schedule.controller.js`: Lọc thời khóa biểu theo `semester_id`, mặc định `/schedules/today` lọc theo học kỳ hiện tại, và cô lập kiểm tra xung đột lịch theo từng học kỳ.
- `backend/src/models/leaveRequest.model.js`, `backend/src/services/leaveRequest.service.js`, `backend/src/models/securityLog.model.js`, `backend/src/services/security.service.js`, `backend/src/controllers/security.controller.js`, `backend/src/models/report.model.js`, `backend/src/services/report.service.js`, `backend/src/controllers/report.controller.js`: Hỗ trợ tham số lọc `semesterId`/`semester_id` và trả thông tin học kỳ kèm dữ liệu.

### Frontend Web:
- `frontend-web/src/context/semesterContextValue.js` & `frontend-web/src/context/SemesterProvider.jsx`: Context quản lý trạng thái học kỳ toàn cục và lưu lựa chọn người dùng.
- `frontend-web/src/pages/Semesters.jsx`: Trang Quản trị Học kỳ & Niên khóa (`/semesters`) kèm preset tạo nhanh học kỳ 2026–2029, Spotlight kỳ hiện tại và nút chuyển kỳ tức thì.
- `frontend-web/src/components/Layout.jsx` & `frontend-web/src/App.jsx`: Nâng cấp Sidebar Badge thành **Semester Switcher Dropdown**, thêm menu **Quản lý học kỳ** (Admin), và thanh nhắc trên Header khi người dùng đang xem dữ liệu học kỳ cũ.
- `frontend-web/src/pages/Courses.jsx`, `Timetable.jsx`, `Statistics.jsx`, `LeaveRequests.jsx`, `QRProjector.jsx`, `SecurityAudit.jsx`: Tự động lọc dữ liệu theo học kỳ đang chọn; `Courses.jsx` thêm trường chọn Học kỳ khi tạo lớp và hiển thị huy hiệu học kỳ trên thẻ môn học.

### Frontend Mobile:
- `frontend-mobile/App.tsx`: Tự động lấy học kỳ hiện tại từ `/semesters` hiển thị trên thẻ sinh viên, bổ sung dải lọc học kỳ ở danh sách **Môn học của bạn**.
- `frontend-mobile/TimetableScreen.tsx`: Hỗ trợ lọc Thời khóa biểu cả tuần theo từng học kỳ.

---

## 3. API Endpoints Mới

- `GET    /api/semesters` — Lấy danh sách tất cả học kỳ (kèm số lượng lớp & ca học) và `current_semester`.
- `GET    /api/semesters/current` — Lấy thông tin học kỳ đang hoạt động hiện tại.
- `GET    /api/semesters/:id` — Chi tiết học kỳ.
- `POST   /api/semesters` — Admin tạo học kỳ mới.
- `PATCH  /api/semesters/:id` — Admin cập nhật học kỳ.
- `POST   /api/semesters/:id/set-current` — Admin đặt học kỳ làm mặc định hiện tại (atomic transaction).
- `DELETE /api/semesters/:id` — Admin xóa học kỳ (khi không phải kỳ hiện tại và không có lớp gắn kèm).

---

## 4. Kết Quả Kiểm Thử & Xác Minh

- **Migration Supabase Cloud DB:** `20261201103000-add-semesters` thực thi thành công (`Done`).
- **Backend Integration Test (`scratch/test_t028_semesters.js`):** 8/8 kịch bản test trên Supabase DB đều **PASSED** (học kỳ mặc định, tạo học kỳ 2028-2029, tự động gán kỳ hiện tại cho khóa học mới, trùng mã môn theo từng kỳ, lọc khóa học theo kỳ, kiểm tra xung đột lịch cô lập theo kỳ, chuyển kỳ hiện tại nguyên tử & bảo vệ khi xóa, lọc thống kê bảo mật theo kỳ).
- **Backend Syntax Check (`node -c`):** Tất cả 21 file Backend liên quan đều hợp lệ.
- **Frontend Web ESLint (`npm run lint --prefix frontend-web`):** 0 errors, 0 warnings.
- **Frontend Web Production Build (`npm run build --prefix frontend-web`):** Thành công trong 19.68s.
- **Frontend Mobile TypeScript (`tsc -p frontend-mobile/tsconfig.json --noEmit`):** Exit code 0 (0 lỗi TypeScript strict).
