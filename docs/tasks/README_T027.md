# Task T027: Lịch Học & Thời Khóa Biểu Tuần (Class Schedule & Timetable)

## Bảng Thông Tin

| Thuộc tính | Giá trị |
|---|---|
| **Task ID** | T027 |
| **Stream** | Fullstack (Database + Backend + Frontend Web + Frontend Mobile) |
| **Epic** | Quản lý Lịch học, Phát hiện Xung đột & Thời khóa biểu Sinh viên |
| **Người phụ trách** | AI Assistant / Fullstack Engineer |
| **Trạng thái** | ✅ Hoàn thành |
| **Definition of Done** | - Migration tạo bảng `course_schedules` (ràng buộc thứ `1..7`, `end_time > start_time`, tiết `1..16`, khoảng ngày áp dụng) kèm index tối ưu.<br>- Backend API `/api/schedules` CRUD + `/api/schedules/today` (múi giờ `Asia/Ho_Chi_Minh`) + `/api/schedules/check-conflict` kiểm tra tự động 3 loại xung đột (Phòng học, Giảng viên, Cùng lớp học phần).<br>- Mở rộng `course.model.js` trả về `weekly_schedules` kèm theo khóa học.<br>- Web Portal thêm trang `Timetable.jsx` (`/timetable`), Sidebar navigation, tích hợp mở nhanh Máy chiếu QR (`QRProjector.jsx`) từ lịch hôm nay và hiển thị tóm tắt lịch trên `Courses.jsx`.<br>- Mobile App thêm tab `TimetableScreen.tsx` (Hôm nay / Cả tuần) và widget **Lịch học hôm nay** kèm nút `Quét QR` ngay trên `App.tsx`. |

---

## 1. Mục Tiêu

Trước đây môn học đã có phòng học mặc định nhưng chưa có khung giờ học cố định hàng tuần. Giảng viên phải tự chọn lớp và buổi thủ công khi bật máy chiếu QR, còn sinh viên chưa có giao diện xem hôm nay học ca nào, tại phòng nào.

**Task T027** hoàn thiện luồng quản lý lịch đào tạo xuyên suốt Web và Mobile:
1. Lên lịch học hàng tuần cho từng môn học theo Thứ (`Thứ 2` – `Chủ nhật`), khung giờ (`HH:MM`), số tiết học, phòng học và ngày hiệu lực.
2. **Phát hiện xung đột lịch học thông minh (Conflict Detection):** Chặn trùng phòng học, trùng lịch giảng dạy của cùng giảng viên, hoặc trùng ca học của chính lớp đó; hỗ trợ xếp các ca học nối tiếp nhau (ví dụ `07:30-09:30` và `09:30-11:30`).
3. **Tự động hóa mở phiên điểm danh 1 chạm:** Giảng viên chọn ca học hôm nay trên Thời khóa biểu hoặc ngay trên Máy chiếu QR để tự điền sẵn lớp học, phòng học và số buổi tiếp theo.
4. **Thời khóa biểu Sinh viên trên Mobile:** Sinh viên xem được lịch học hôm nay và cả tuần, biết rõ phòng học, tên Wi-Fi, giảng viên, trạng thái đã điểm danh hay có phiên QR đang mở để bấm quét ngay.

---

## 2. Những Thay Đổi & File Thực Hiện

### Database Migration:
- `backend/migrations/20261130140000-add-course-schedules.js`
- `backend/migrations/sqls/20261130140000-add-course-schedules-up.sql`
- `backend/migrations/sqls/20261130140000-add-course-schedules-down.sql`

### Backend:
- `backend/src/utils/AppError.js` & `backend/src/middlewares/error.middleware.js`: Mở rộng tùy chọn `data` trên `AppError` để trả kèm chi tiết `conflicts` khi gặp lỗi `409 Conflict`.
- `backend/src/models/schedule.model.js`: Tầng Data Access cho bảng `course_schedules`, truy vấn `/today` theo múi giờ `Asia/Ho_Chi_Minh`, kiểm tra giao thoa khung giờ/ngày áp dụng và làm giàu thông tin `active_session`, `next_session_number`, trạng thái điểm danh trong ngày của sinh viên (`my_attendance_status`).
- `backend/src/models/course.model.js`: Bổ sung `weekly_schedules` (JSON aggregation) trong `BASE_SELECT`.
- `backend/src/validators/schedule.validator.js`: Kiểm tra hợp lệ `day_of_week`, `start_time`, `end_time`, `start_period`, `end_period`, `effective_from`, `effective_to`, `note`.
- `backend/src/services/schedule.service.js`: Phân quyền theo vai trò (`ADMIN`, `LECTURER`, `STUDENT`), kiểm tra phòng học hoạt động và phát hiện 3 nhóm xung đột (`CLASSROOM`, `LECTURER`, `COURSE`).
- `backend/src/controllers/schedule.controller.js` & `backend/src/routes/schedule.routes.js`: Đăng ký tại `backend/src/routes/index.js` (`/api/schedules`).

### Frontend Web:
- `frontend-web/src/pages/Timetable.jsx`: Trang Quản lý Thời khóa biểu hoàn chỉnh (KPI cards, Banner lịch học hôm nay kèm nút mở nhanh Máy chiếu QR, chế độ Lưới tuần 7 ngày & Danh sách bảng, Modal tạo/sửa với nút chọn nhanh Ca 1–4/Ca tối và hộp kiểm tra xung đột thời gian thực).
- `frontend-web/src/components/Layout.jsx` & `frontend-web/src/App.jsx`: Thêm mục Sidebar **Thời khóa biểu** và route `/timetable`, `/schedules`.
- `frontend-web/src/pages/QRProjector.jsx`: Đọc query params (`courseId`, `classroomId`, `sessionNumber`) và thêm thanh chọn nhanh **"Lịch dạy hôm nay"** ngay trên màn hình cấu hình chiếu.
- `frontend-web/src/pages/Courses.jsx`: Hiển thị nhãn lịch học hàng tuần trên thẻ môn học và nút liên kết **Thời khóa biểu lớp** (`/timetable?courseId=...`).

### Frontend Mobile:
- `frontend-mobile/TimetableScreen.tsx`: Màn hình Thời khóa biểu Sinh viên với 2 chế độ **Hôm nay** / **Cả tuần**, bộ lọc theo Thứ (`T2`–`CN`), thông tin phòng/Wi-Fi/giảng viên, trạng thái điểm danh hôm nay và nút **Quét QR ngay** khi có phiên đang mở.
- `frontend-mobile/App.tsx`: Thêm tab **Lịch học** (`Timetable`) vào thanh điều hướng đáy và khối **Lịch học hôm nay** trên `HomeScreen`.

---

## 3. API Endpoints Mới

- `GET    /api/schedules` — Lấy danh sách lịch học (tự động lọc theo quyền: Admin xem toàn trường, Giảng viên xem lớp dạy, Sinh viên xem lớp đã đăng ký; hỗ trợ lọc `course_id`, `classroom_id`, `lecturer_id`, `day_of_week`, `building`, `is_active`, `search`).
- `GET    /api/schedules/today` — Lấy thông tin ngày hiện tại tại Việt Nam (`Asia/Ho_Chi_Minh`) và các ca học diễn ra hôm nay kèm trạng thái phiên QR & điểm danh.
- `POST   /api/schedules/check-conflict` — Kiểm tra trước xem lịch học dự kiến có bị trùng phòng học, trùng giảng viên hay trùng giờ của chính lớp học phần hay không (*ADMIN, LECTURER*).
- `POST   /api/schedules` — Thêm ca học mới vào thời khóa biểu (*ADMIN, LECTURER*).
- `PATCH  /api/schedules/:id` — Cập nhật lịch học và kiểm tra xung đột tự động (*ADMIN, LECTURER*).
- `DELETE /api/schedules/:id` — Xóa lịch học khỏi thời khóa biểu (*ADMIN, LECTURER*).

---

## 4. Kết Quả Kiểm Thử & Xác Minh

- **Migration Supabase Cloud DB**: `20261130140000-add-course-schedules` thực thi thành công (`Done`).
- **Backend Integration Test** (`scratch/test_t027_schedules.js` trên Supabase DB):
  - Tạo lịch học theo quyền Giảng viên sở hữu lớp: ✅ PASSED
  - Chặn Giảng viên tạo lịch cho lớp không phụ trách (`403 Forbidden`): ✅ PASSED
  - Phát hiện trùng phòng học (`409 Conflict` + `CLASSROOM`): ✅ PASSED
  - Phát hiện trùng lịch giảng viên (`409 Conflict` + `LECTURER`): ✅ PASSED
  - Cho phép xếp ca học nối tiếp (`07:30-09:30` & `09:30-11:30`): ✅ PASSED
  - Cập nhật lịch học loại trừ chính bản ghi đang sửa: ✅ PASSED
  - Phân quyền xem `listSchedules`, truy vấn `getTodaySchedules` theo giờ VN và trường `weekly_schedules` trên `courseModel`: ✅ PASSED
  - Xóa lịch học: ✅ PASSED
- **Backend JS Syntax Check (`node -c`)**: Toàn bộ 9 file Backend tạo mới/chỉnh sửa hợp lệ.
- **Frontend Web ESLint (`npm run lint --prefix frontend-web`)**: 0 errors, 0 warnings.
- **Frontend Web Production Build (`npm run build --prefix frontend-web`)**: Build thành công trong 2.00s.
- **Frontend Mobile TypeScript (`tsc -p frontend-mobile/tsconfig.json --noEmit`)**: Exit code 0 (0 lỗi TypeScript strict).
