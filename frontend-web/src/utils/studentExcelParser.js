import * as XLSX from 'xlsx';

/**
 * Danh sách từ khóa nhận diện cột MSSV / Username
 */
const MSSV_HEADER_KEYWORDS = [
  'mssv',
  'ma_sv',
  'masv',
  'ma sv',
  'mã sv',
  'ma sinh vien',
  'mã sinh viên',
  'ma_sinh_vien',
  'mã_sinh_viên',
  'ma so sinh vien',
  'mã số sinh viên',
  'student_id',
  'studentid',
  'student id',
  'student code',
  'username',
  'user_name',
  'tài khoản',
  'tai khoan'
];

/**
 * Danh sách từ khóa nhận diện cột Họ và Tên
 */
const NAME_HEADER_KEYWORDS = [
  'ho_ten',
  'hoten',
  'ho va ten',
  'họ và tên',
  'họ tên',
  'ho ten',
  'full_name',
  'fullname',
  'name',
  'student name',
  'tên sinh viên',
  'ten sinh vien'
];

/**
 * Chuẩn hóa chuỗi để so khớp không dấu, không khoảng trắng thừa
 */
const normalizeText = (text) => {
  if (text === null || text === undefined) return '';
  return String(text)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
};

/**
 * Tải file mẫu Excel (.xlsx) chuẩn cho giảng viên / Admin
 */
export const downloadStudentExcelTemplate = () => {
  const wb = XLSX.utils.book_new();

  const data = [
    ['STT', 'Mã Sinh Viên (MSSV) *', 'Họ và Tên (Tùy chọn)', 'Email (Tùy chọn)', 'Ghi chú'],
    [1, '21020001', 'Nguyễn Văn An', 'an.nv21@vhu.edu.vn', 'Lớp CNTT1'],
    [2, '21020002', 'Trần Thị Mai Lan', 'lan.ttm21@vhu.edu.vn', 'Lớp CNTT1'],
    [3, '21020003', 'Lê Hoàng Long', 'long.lh21@vhu.edu.vn', 'Lớp CNTT1'],
    [4, '21020004', 'Phạm Quỳnh Nga', 'nga.pq21@vhu.edu.vn', 'Lớp CNTT1'],
    [5, '21020005', 'Võ Quốc Huy', 'huy.vq21@vhu.edu.vn', 'Lớp CNTT1'],
  ];

  const ws = XLSX.utils.aoa_to_sheet(data);

  // Thiết lập độ rộng cột cho đẹp mắt
  ws['!cols'] = [
    { wch: 6 },  // STT
    { wch: 24 }, // MSSV
    { wch: 28 }, // Họ và Tên
    { wch: 30 }, // Email
    { wch: 20 }, // Ghi chú
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Danh_Sach_SV');
  XLSX.writeFile(wb, 'Mau_Danh_Sach_Sinh_Vien.xlsx');
};

/**
 * Đọc và trích xuất danh sách MSSV từ file Excel (.xlsx, .xls) hoặc .csv
 * @param {File} file - File được người dùng tải lên từ input
 * @returns {Promise<{
 *   fileName: string,
 *   total: number,
 *   usernames: string[],
 *   students: Array<{ username: string, fullName: string, rowNumber: number }>,
 *   duplicatesCount: number
 * }>}
 */
export const parseStudentExcel = (file) => {
  return new Promise((resolve, reject) => {
    if (!file) {
      return reject(new Error('Vui lòng chọn một file hợp lệ!'));
    }

    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const buffer = e.target?.result;
        if (!buffer) {
          throw new Error('Không thể đọc dữ liệu file!');
        }

        const workbook = XLSX.read(buffer, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          throw new Error('File không chứa trang tính (sheet) nào!');
        }

        const worksheet = workbook.Sheets[firstSheetName];
        const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        if (!Array.isArray(rawRows) || rawRows.length === 0) {
          throw new Error('File Excel rỗng, không có dữ liệu!');
        }

        // 1. Tìm dòng tiêu đề (header row) và chỉ số cột MSSV, Họ Tên
        let headerRowIndex = -1;
        let mssvColIndex = -1;
        let nameColIndex = -1;

        // Quét tối đa 10 dòng đầu để tìm header
        const maxHeaderScan = Math.min(10, rawRows.length);
        for (let r = 0; r < maxHeaderScan; r++) {
          const row = rawRows[r];
          if (!Array.isArray(row)) continue;

          for (let c = 0; c < row.length; c++) {
            const cellVal = normalizeText(row[c]);
            if (!cellVal) continue;

            if (mssvColIndex === -1 && MSSV_HEADER_KEYWORDS.some((kw) => cellVal.includes(kw))) {
              mssvColIndex = c;
              headerRowIndex = r;
            }

            if (nameColIndex === -1 && NAME_HEADER_KEYWORDS.some((kw) => cellVal.includes(kw))) {
              nameColIndex = c;
            }
          }

          if (mssvColIndex !== -1) {
            break;
          }
        }

        // Nếu không phát hiện header nào khớp từ khóa, mặc định lấy cột 0 (hoặc cột đầu tiên có dữ liệu)
        const startDataRow = headerRowIndex !== -1 ? headerRowIndex + 1 : 0;
        if (mssvColIndex === -1) {
          mssvColIndex = 0;
        }

        // 2. Trích xuất danh sách sinh viên
        const students = [];
        const seenUsernames = new Set();
        let duplicatesCount = 0;

        for (let i = startDataRow; i < rawRows.length; i++) {
          const row = rawRows[i];
          if (!Array.isArray(row) || row.length === 0) continue;

          const rawUsername = row[mssvColIndex];
          const rawName = nameColIndex !== -1 ? row[nameColIndex] : '';

          if (rawUsername === null || rawUsername === undefined) continue;

          // Chuyển username thành chuỗi và trim
          const username = String(rawUsername).trim();
          if (!username) continue;

          // Bỏ qua nếu là dòng lặp lại tiêu đề
          const normalizedVal = normalizeText(username);
          if (MSSV_HEADER_KEYWORDS.some((kw) => normalizedVal === kw)) {
            continue;
          }

          const cleanUsername = username.toLowerCase();
          if (seenUsernames.has(cleanUsername)) {
            duplicatesCount++;
            continue;
          }

          seenUsernames.add(cleanUsername);
          students.push({
            username: cleanUsername,
            displayUsername: username,
            fullName: rawName ? String(rawName).trim() : '',
            rowNumber: i + 1,
          });
        }

        if (students.length === 0) {
          throw new Error('Không tìm thấy mã số sinh viên hợp lệ nào trong file!');
        }

        resolve({
          fileName: file.name,
          total: students.length,
          usernames: students.map((s) => s.username),
          students,
          duplicatesCount,
        });
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = () => {
      reject(new Error('Lỗi khi đọc file. Vui lòng thử lại!'));
    };

    reader.readAsArrayBuffer(file);
  });
};
