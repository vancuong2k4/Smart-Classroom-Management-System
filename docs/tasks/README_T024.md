# Task T024: Import Danh Sách Sinh Viên Tự Động Bằng File Excel / CSV (Bulk Student Enrollment)

## Bảng Thông Tin

| Thuộc tính | Giá trị |
|---|---|
| **Task ID** | T024 |
| **Stream** | Frontend Web / Courses |
| **Epic** | Quản lý Lớp học phần & Sinh viên (Courses & Enrollments) |
| **Người phụ trách** | AI Assistant / Fullstack Engineer |
| **Trạng thái** | ✅ Hoàn thành |
| **Definition of Done** | - Hỗ trợ upload và đọc trực tiếp file Excel (`.xlsx`, `.xls`) và `.csv` trên trình duyệt.<br>- Nhận diện thông minh cột MSSV qua các từ khóa phổ biến hoặc fallback cột dữ liệu đầu tiên.<br>- Lọc khoảng trắng, chuẩn hóa chữ thường/hoa, tự động loại bỏ trùng lặp trong file.<br>- Cung cấp nút tải File Excel mẫu (`.xlsx`) chuẩn.<br>- Hiển thị bảng xem trước (Preview) danh sách sinh viên trích xuất trước khi xác nhận.<br>- Gọi API `POST /api/courses/:id/students` (chia lô nếu số lượng lớn).<br>- Báo cáo kết quả chi tiết: thành công, đã có sẵn, không tìm thấy tài khoản, không phải sinh viên.<br>- Tích hợp tùy chọn upload danh sách sinh viên ngay trong modal "Tạo Khóa Học Mới". |

---

## 1. Mục Tiêu

Trước đây, khi mở lớp học phần, giảng viên hoặc quản trị viên phải nhập từng Mã số sinh viên (MSSV) vào ô input thủ công để thêm vào lớp. Với quy mô lớp học đông (50 - 100+ sinh viên), việc này gây mất rất nhiều thời gian, dễ nhầm lẫn và bất tiện khi bắt đầu kỳ học.

**Task T024** giải quyết triệt để vấn đề này bằng cách:
1. Cho phép giảng viên/admin tải lên file Excel (`.xlsx`, `.xls`) hoặc file bảng tính (`.csv`) chứa danh sách toàn bộ sinh viên trong lớp.
2. Hệ thống tự động phân tích file, trích xuất MSSV, lọc trùng và nạp tự động vào lớp học phần chỉ trong vài giây.

---

## 2. Những Thay Đổi & File Thực Hiện

### File Tạo Mới:
- `frontend-web/src/utils/studentExcelParser.js`:
  - `downloadStudentExcelTemplate()`: Tạo và tải về file mẫu Excel `.xlsx` chuẩn gồm các cột STT, Mã Sinh Viên (MSSV), Họ và Tên, Email, Ghi chú với độ rộng cột tối ưu.
  - `parseStudentExcel(file)`: Phân tích file buffer qua thư viện `xlsx`, tự động tìm kiếm cột MSSV dựa trên các từ khóa (`mssv`, `ma_sv`, `masv`, `mã sinh viên`, `student_id`, `username`, `tài khoản`...) và cột Họ Tên, loại bỏ dòng tiêu đề và mã trùng lặp, trả về danh sách sinh viên chuẩn hóa.

### File Sửa Đổi:
- `frontend-web/package.json`:
  - Cài đặt thư viện `xlsx` (SheetJS) phục vụ đọc/ghi file Excel & CSV trực tiếp trên client.
- `frontend-web/src/pages/Courses.jsx`:
  - Thêm nút **"Nhập từ Excel/CSV"** với icon `FileSpreadsheet` ngay cạnh ô thêm sinh viên thủ công.
  - Xây dựng **Modal Nhập Danh Sách Sinh Viên**:
    - Khu vực upload kéo thả / chọn file.
    - Nút tải file Excel mẫu `.xlsx`.
    - Thẻ thống kê: Tổng MSSV nhận diện, số mã trùng lặp đã lọc.
    - Bảng xem trước (Preview Table) danh sách sinh viên được trích xuất từ file.
    - Xử lý gửi danh sách lên API `POST /api/courses/:id/students` theo lô an toàn (batch 150 items).
    - Khối báo cáo kết quả chi tiết: Số lượng thêm mới thành công, số lượng đã có sẵn trong lớp, cảnh báo danh sách MSSV chưa có tài khoản trên hệ thống.
  - Tích hợp thêm trường tải file danh sách sinh viên ban đầu (tùy chọn) ngay trong Modal **"Tạo Khóa Học Phần Mới"**.

---

## 3. Quy Trình Sử Dụng (User Flow)

### Cách 1: Nạp sinh viên vào lớp học đã tạo
1. Vào trang **Quản lý Lớp học** (`/courses`), click vào thẻ môn học để mở bảng danh sách sinh viên.
2. Bấm nút **"Nhập từ Excel/CSV"** màu xanh ngọc.
3. (Tùy chọn) Bấm **"Tải file mẫu (.xlsx)"** nếu chưa có định dạng file.
4. Kéo thả hoặc chọn file Excel/CSV danh sách sinh viên của lớp.
5. Kiểm tra thông tin thống kê và bảng xem trước (Preview) danh sách sinh viên.
6. Bấm **"Xác nhận nạp X SV"** để hệ thống tự động ghi danh toàn bộ sinh viên vào lớp.
7. Xem báo cáo kết quả tổng kết (Thành công / Đã có sẵn / Chưa có tài khoản).

### Cách 2: Nạp tự động ngay khi tạo lớp mới
1. Bấm **"Tạo Lớp Học Phần Mới"**.
2. Điền thông tin mã môn, tên môn, số buổi học, số buổi vắng tối đa.
3. Tại ô **"Danh sách sinh viên ban đầu (Tùy chọn)"**, chọn file Excel/CSV của lớp.
4. Bấm **"Tạo lớp ngay"**: Lớp học được tạo đồng thời toàn bộ sinh viên trong file được tự động thêm vào lớp.

---

## 4. Quyết Định Kỹ Thuật

1. **Phân tích file hoàn toàn ở Client-side (Frontend Parser)**:
   - Sử dụng thư viện `xlsx` đọc file dạng `ArrayBuffer` ngay trên trình duyệt.
   - Giúp giảng viên thấy ngay kết quả xem trước tức thì (instant preview) mà không cần upload file tạm lên server, giảm tải cho backend và bảo mật dữ liệu.
2. **Chia lô (Batching) an toàn**:
   - Backend khống chế tối đa `MAX_USERNAMES_PER_REQUEST = 200`. Frontend tự động chia danh sách sinh viên thành các lô (batch 150 SV/request) nếu lớp có sĩ số lớn, đảm bảo không bao giờ bị lỗi `400 Bad Request` hoặc tràn payload.
3. **Partial Success (Thành công một phần)**:
   - Dựa trên kiến trúc `enrollment.service.js`: một số mã sinh viên chưa có tài khoản sẽ không làm hủy bỏ việc ghi danh các sinh viên hợp lệ khác. Hệ thống báo cáo chi tiết các mã lỗi để giảng viên biết và xử lý.

---

## 5. Kết Quả Kiểm Thử

- **Unit Test Parser**: `scratch/test_excel_import.js` kiểm tra 3 kịch bản:
  - Nhận diện cột `MSSV` chuẩn và lọc mã trùng lặp: ✅ Passed
  - Nhận diện tiêu đề tiếng Việt có dấu (`Mã sinh viên`, `Họ và tên sinh viên`): ✅ Passed
  - File không có tiêu đề, fallback cột 0: ✅ Passed
- **Build & Lint Verification**:
  - `npm run lint --prefix frontend-web`: 0 errors, 0 warnings.
  - `npm run build --prefix frontend-web`: Vite build thành công trong 3.27s.
