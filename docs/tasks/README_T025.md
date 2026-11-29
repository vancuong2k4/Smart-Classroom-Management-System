# Task T025: Quản Lý Phòng Học & Hạ Tầng Mạng (Classrooms & Wi-Fi IP)

## Bảng Thông Tin

| Thuộc tính | Giá trị |
|---|---|
| **Task ID** | T025 |
| **Stream** | Fullstack (Database + Backend + Frontend Web) |
| **Epic** | Quản lý Hạ tầng Phòng học, GPS PostGIS & Mạng Wi-Fi CIDR |
| **Người phụ trách** | AI Assistant / Fullstack Engineer |
| **Trạng thái** | ✅ Hoàn thành |
| **Definition of Done** | - Migration tạo bảng `classrooms` (PostGIS `GEOMETRY(Point, 4326)`, `ip_range CIDR`, `default_radius_meters`, `wifi_name`, `building`, `floor`, `capacity`) và liên kết `courses.default_classroom_id`, `sessions.classroom_id`.<br>- Backend CRUD API `/api/classrooms` + Tiện ích `/api/classrooms/my-network` & `/api/classrooms/test-ip` kiểm tra khớp CIDR trực tiếp trên PostgreSQL.<br>- Khóa học (`courses`) và Phiên điểm danh (`sessions`) tự động kế thừa dải IP Wi-Fi, bán kính và tọa độ GPS phòng học.<br>- Giao diện Web `Classrooms.jsx` đầy đủ chức năng + Tổ chức lại Sidebar Navigation thành 2 nhóm rõ ràng.<br>- Tích hợp chọn phòng học vào `Courses.jsx` và `QRProjector.jsx`. |

---

## 1. Mục Tiêu

Hệ thống SCMS chống gian lận đa lớp dựa trên GPS bục giảng (PostGIS) và dải mạng Wi-Fi phòng học (`ip_range` CIDR). Tuy nhiên trước đây hệ thống chưa có bảng quản lý danh mục phòng học cũng như giao diện cấu hình hạ tầng mạng trên Web Portal.

**Task T025** hoàn thiện mảnh ghép này:
1. Cho phép Admin quản lý tập trung các giảng đường, tòa nhà, sức chứa, tên Wi-Fi (SSID), dải mạng IP chuẩn CIDR và tọa độ GPS bục giảng.
2. Cung cấp công cụ chẩn đoán mạng trực tiếp ("Kiểm tra IP hiện tại của tôi" & "CIDR Simulator") giúp quản trị viên và giảng viên kiểm chứng dải IP trước khi áp dụng cho lớp học.
3. Gắn phòng học mặc định cho Môn học và cho phép Máy chiếu QR tự động kế thừa cấu hình Wi-Fi/GPS từ phòng học chỉ với 1 click.
4. Bố cục lại Sidebar Navigation thành 2 nhóm phân cấp rõ ràng, chuyên nghiệp.

---

## 2. Những Thay Đổi & File Thực Hiện

### Database Migration:
- `backend/migrations/20261129150000-add-classrooms.js`
- `backend/migrations/sqls/20261129150000-add-classrooms-up.sql`
- `backend/migrations/sqls/20261129150000-add-classrooms-down.sql`

### Backend:
- `backend/src/utils/network.js`: Bổ sung `extractClientIp(req)` và `suggestSubnet24(ip)` dùng chung.
- `backend/src/models/classroom.model.js`: Tầng truy vấn PostgreSQL/PostGIS & CIDR cho bảng `classrooms`.
- `backend/src/validators/classroom.validator.js`: Kiểm tra dữ liệu tạo/sửa phòng học & giả lập CIDR.
- `backend/src/services/classroom.service.js`: Xử lý nghiệp vụ, chống trùng mã `code` (409), chẩn đoán mạng.
- `backend/src/controllers/classroom.controller.js` & `backend/src/routes/classroom.routes.js`: Đăng ký tại `backend/src/routes/index.js`.
- `backend/src/models/course.model.js`, `backend/src/validators/course.validator.js`, `backend/src/services/course.service.js`: Hỗ trợ `default_classroom_id` và trả thông tin phòng học kèm theo khóa học.
- `backend/src/models/session.model.js`, `backend/src/validators/session.validator.js`, `backend/src/services/session.service.js`: Hỗ trợ `classroom_id`, tự động thừa hưởng `ip_range`, `default_radius_meters` và tọa độ GPS phòng học nếu giảng viên chọn phòng hoặc fallback từ phòng mặc định của lớp.
- `backend/src/models/attendance.model.js`: Cập nhật điều kiện kiểm tra IP hỗ trợ an toàn cho dải mạng mở `0.0.0.0/0` và `::/0`.

### Frontend Web:
- `frontend-web/src/pages/Classrooms.jsx`: Trang Quản lý Phòng học & Hạ tầng Mạng hoàn chỉnh (Thống kê, Chẩn đoán mạng hiện tại, Công cụ Test CIDR, Lọc theo tòa nhà/trạng thái, Modal Tạo/Sửa kèm lấy GPS trình duyệt 1 chạm & gợi ý Subnet `/24`).
- `frontend-web/src/components/Layout.jsx`: Sắp xếp lại Sidebar Navigation thành 2 nhóm (`Hoạt động giảng dạy` và `Hạ tầng & Quản trị`) và bổ sung mục **Phòng học & Wi-Fi** (`/classrooms`).
- `frontend-web/src/App.jsx`: Đăng ký route `/classrooms`.
- `frontend-web/src/pages/Courses.jsx`: Cho phép chọn phòng học mặc định khi tạo lớp và hiển thị huy hiệu phòng học/CIDR trên thẻ môn học.
- `frontend-web/src/pages/QRProjector.jsx`: Thêm bộ chọn phòng học & hạ tầng Wi-Fi khi mở phiên, tùy chọn dùng tọa độ GPS cố định của phòng, hiển thị huy hiệu phòng học & dải IP đang áp dụng trực tiếp trên màn hình chiếu.

---

## 3. API Endpoints Mới

- `GET    /api/classrooms` — Danh sách phòng học (lọc theo `building`, `is_active`, `search`) — *ADMIN, LECTURER*.
- `GET    /api/classrooms/my-network` — Kiểm tra IP hiện tại của thiết bị, gợi ý subnet `/24` và các phòng học khớp dải IP — *ADMIN, LECTURER*.
- `POST   /api/classrooms/test-ip` — Mô phỏng kiểm tra 1 IP bất kỳ có nằm trong dải CIDR bằng toán tử `<<=` của PostgreSQL — *ADMIN, LECTURER*.
- `GET    /api/classrooms/:id` — Xem chi tiết phòng học — *ADMIN, LECTURER*.
- `POST   /api/classrooms` — Tạo phòng học mới — *ADMIN*.
- `PATCH  /api/classrooms/:id` — Cập nhật cấu hình/trạng thái phòng học — *ADMIN*.
- `DELETE /api/classrooms/:id` — Xóa phòng học — *ADMIN*.

---

## 4. Kết Quả Kiểm Thử

- **Migration Supabase Cloud DB**: `20261129150000-add-classrooms` thực thi thành công (`Done`).
- **Backend Integration Test** (kiểm thử trực tiếp trên Supabase DB):
  - Tạo phòng học PostGIS + chuẩn hóa CIDR: ✅ PASSED
  - Chặn trùng mã phòng (409 Conflict): ✅ PASSED
  - Tìm kiếm & lọc danh sách phòng học: ✅ PASSED
  - PostgreSQL CIDR Simulator (`testIpMatch`): ✅ PASSED
  - Chẩn đoán mạng `checkMyNetwork`: ✅ PASSED
  - Tích hợp `Course` + `Session` tự động kế thừa Phòng học, Wi-Fi CIDR, GPS & Bán kính: ✅ PASSED
  - Cập nhật trạng thái & thông tin phòng học: ✅ PASSED
- **Frontend ESLint (`npm run lint`)**: 0 errors, 0 warnings.
- **Frontend Production Build (`npm run build`)**: Thành công trong 1.58s.
