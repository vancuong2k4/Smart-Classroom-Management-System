import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { 
  Plus, 
  Search, 
  BookOpen, 
  Users, 
  UserPlus, 
  X, 
  Trash2, 
  Loader2, 
  AlertCircle,
  GraduationCap,
  UserCheck,
  ClipboardList,
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle,
  AlertTriangle,
  Building2,
  CalendarDays,
  CalendarRange
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { parseStudentExcel, downloadStudentExcelTemplate } from '../utils/studentExcelParser';
import { useSemester } from '../context/semesterContextValue';

const DAY_SHORT_MAP = { 1: 'T2', 2: 'T3', 3: 'T4', 4: 'T5', 5: 'T6', 6: 'T7', 7: 'CN' };

function Courses() {
  const { semesters, currentSemester, selectedSemesterId, selectedSemester, refreshSemesters } = useSemester();
  // 1. Đọc currentUser từ localStorage.getItem('user') để xác định isAdmin
  let currentUser = null;
  try {
    const userString = localStorage.getItem('user');
    currentUser = userString ? JSON.parse(userString) : null;
  } catch (error) {
    console.error('Lỗi khi đọc currentUser từ localStorage:', error);
  }
  const role = (currentUser?.role || '').toUpperCase();
  const isAdmin = role === 'ADMIN';

  // Trạng thái lưu từ khóa tìm kiếm môn học
  const [searchQuery, setSearchQuery] = useState('');
  
  // Trạng thái đóng/mở Modal tạo lớp học phần mới
  const [showAddCourseModal, setShowAddCourseModal] = useState(false);
  
  // Trạng thái lớp học phần đang được chọn để xem chi tiết danh sách sinh viên
  const [selectedCourse, setSelectedCourse] = useState(null);
  
  // Trạng thái Form tạo lớp học phần mới
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseLecturerId, setNewCourseLecturerId] = useState('');
  const [newCourseClassroomId, setNewCourseClassroomId] = useState('');
  const [newCourseSemesterId, setNewCourseSemesterId] = useState('');
  const [newCourseTotalSessions, setNewCourseTotalSessions] = useState('10');
  const [newCourseMaxAbsences, setNewCourseMaxAbsences] = useState('2');
  const [submittingCourse, setSubmittingCourse] = useState(false);
  const [createCourseError, setCreateCourseError] = useState('');

  // Trạng thái Modal & Form Phân công lại giảng viên (Reassign Lecturer - ADMIN)
  const [reassignCourse, setReassignCourse] = useState(null);
  const [reassignLecturerId, setReassignLecturerId] = useState('');
  const [submittingReassign, setSubmittingReassign] = useState(false);
  const [reassignError, setReassignError] = useState('');

  // Trạng thái Form nhập thêm sinh viên (Username / MSSV)
  const [studentInput, setStudentInput] = useState('');

  // Trạng thái Modal Import Danh sách Sinh viên từ Excel / CSV
  const [showImportModal, setShowImportModal] = useState(false);
  const [importingCourse, setImportingCourse] = useState(null);
  const [selectedImportFile, setSelectedImportFile] = useState(null);
  const [parsedStudentData, setParsedStudentData] = useState(null);
  const [parsingExcel, setParsingExcel] = useState(false);
  const [importExcelError, setImportExcelError] = useState('');
  const [submittingImportStudents, setSubmittingImportStudents] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // Trạng thái đính kèm file Excel khi Tạo Lớp Học Mới (Tùy chọn)
  const [createCourseParsedData, setCreateCourseParsedData] = useState(null);
  const [createCourseFileError, setCreateCourseFileError] = useState('');
  const [parsingCreateCourseFile, setParsingCreateCourseFile] = useState(false);

  // Danh sách môn học / lớp học phần từ Backend
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Danh sách sinh viên thuộc lớp học phần đang chọn
  const [students, setStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  // 3. Lấy danh sách giảng viên (Nếu là Admin): GET /api/users?role=LECTURER
  const [lecturers, setLecturers] = useState([]);
  // Danh sách phòng học hoạt động để gán mặc định cho môn học
  const [classrooms, setClassrooms] = useState([]);

  const fetchClassrooms = useCallback(async () => {
    try {
      const res = await axiosClient.get('/classrooms?is_active=true');
      const list = res.data?.classrooms || res.classrooms || [];
      setClassrooms(Array.isArray(list) ? list : []);
    } catch (err) {
      console.warn('Lỗi khi tải danh sách phòng học:', err);
      setClassrooms([]);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const initClassrooms = async () => {
      await Promise.resolve();
      if (isMounted) {
        await fetchClassrooms();
      }
    };
    initClassrooms();
    return () => {
      isMounted = false;
    };
  }, [fetchClassrooms]);

  const fetchLecturers = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await axiosClient.get('/users?role=LECTURER');
      const list = res.data?.data?.users || res.data?.users || res.users || [];
      setLecturers(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Lỗi khi tải danh sách giảng viên:', err);
      setLecturers([]);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      const loadLecturers = async () => {
        await fetchLecturers();
      };
      loadLecturers();
    }
  }, [isAdmin, fetchLecturers]);

  // Tải danh sách lớp học thật từ Backend theo Học kỳ đang chọn
  const fetchCourses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const semQuery =
        selectedSemesterId && selectedSemesterId !== 'ALL'
          ? `?semester_id=${encodeURIComponent(selectedSemesterId)}`
          : '';
      const response = await axiosClient.get(`/courses${semQuery}`);
      const courseList = response.data?.courses || response?.courses || response.data || (Array.isArray(response) ? response : []);
      const validCourses = Array.isArray(courseList) ? courseList : [];
      setCourses(validCourses);
      if (validCourses.length > 0) {
        setSelectedCourse((prev) => {
          if (!prev) return validCourses[0];
          const matched = validCourses.find((c) => c.id === prev.id);
          return matched || validCourses[0];
        });
      } else {
        setSelectedCourse(null);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách lớp học:', err);
      const errMsg = err.response?.data?.message || err.response?.data?.error || err.message || 'Không thể tải danh sách khóa học.';
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, [selectedSemesterId]);

  useEffect(() => {
    const loadCourses = async () => {
      await fetchCourses();
    };
    loadCourses();
  }, [fetchCourses]);

  // Tải danh sách sinh viên khi chọn lớp học phần
  const fetchStudents = useCallback(async (courseId) => {
    if (!courseId) {
      setStudents([]);
      return;
    }
    setLoadingStudents(true);
    try {
      const response = await axiosClient.get(`/courses/${courseId}/students`);
      const studentList = response.data?.students || response?.students || (Array.isArray(response) ? response : []);
      setStudents(studentList);
    } catch (err) {
      console.error('Lỗi khi tải danh sách sinh viên:', err);
      setStudents([]);
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  const selectedCourseId = selectedCourse?.id;

  useEffect(() => {
    const loadStudents = async () => {
      await fetchStudents(selectedCourseId);
    };
    loadStudents();
  }, [selectedCourseId, fetchStudents]);

  // Xử lý chọn file Excel khi tạo lớp học phần mới
  const handleCreateCourseFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setCreateCourseParsedData(null);
      setCreateCourseFileError('');
      return;
    }

    setParsingCreateCourseFile(true);
    setCreateCourseFileError('');
    try {
      const result = await parseStudentExcel(file);
      setCreateCourseParsedData(result);
    } catch (err) {
      console.error('Lỗi đọc file Excel khi tạo lớp:', err);
      setCreateCourseFileError(err.message || 'Không thể đọc file Excel/CSV!');
      setCreateCourseParsedData(null);
    } finally {
      setParsingCreateCourseFile(false);
    }
  };

  // 4. Modal "Thêm khóa học":
  // - Chuẩn hóa payload: code (trim()), name (trim())
  // - Nếu là ADMIN và có chọn giảng viên: gửi thêm lecturerId: Number(newCourseLecturerId)
  // - Nếu là LECTURER (hoặc Admin không chọn GV): chỉ gửi { code, name }
  const handleCreateCourse = async (e) => {
    e.preventDefault();
    const code = newCourseCode.trim();
    const name = newCourseName.trim();

    if (!code || !name) {
      const msg = 'Vui lòng nhập đầy đủ mã lớp và tên môn học!';
      setCreateCourseError(msg);
      alert(msg);
      return;
    }

    setSubmittingCourse(true);
    setCreateCourseError('');

    const payload = {
      code,
      name,
      totalSessions: Number(newCourseTotalSessions) || 10,
      maxAbsences: Number(newCourseMaxAbsences) >= 0 ? Number(newCourseMaxAbsences) : 2,
    };

    if (isAdmin && newCourseLecturerId) {
      const lecturerId = Number(newCourseLecturerId);
      payload.lecturerId = lecturerId;
      payload.lecturer_id = lecturerId;
    }

    if (newCourseClassroomId) {
      payload.default_classroom_id = Number(newCourseClassroomId);
    }

    const targetSemId =
      newCourseSemesterId ||
      (selectedSemesterId && selectedSemesterId !== 'ALL' ? selectedSemesterId : currentSemester?.id);
    if (targetSemId) {
      payload.semester_id = Number(targetSemId);
    }

    try {
      const response = await axiosClient.post('/courses', payload);
      const createdCourse = response.data?.course || response?.course || response.data || response;

      // Nếu có đính kèm file danh sách sinh viên ban đầu, nạp tự động vào lớp
      if (createdCourse?.id && createCourseParsedData?.usernames?.length > 0) {
        try {
          const targetUsernames = createCourseParsedData.usernames;
          const BATCH_SIZE = 150;
          for (let i = 0; i < targetUsernames.length; i += BATCH_SIZE) {
            const chunk = targetUsernames.slice(i, i + BATCH_SIZE);
            await axiosClient.post(`/courses/${createdCourse.id}/students`, {
              usernames: chunk,
            });
          }
        } catch (enrollErr) {
          console.error('Lỗi khi tự động nạp sinh viên từ file:', enrollErr);
        }
      }

      setNewCourseName('');
      setNewCourseCode('');
      setNewCourseLecturerId('');
      setNewCourseClassroomId('');
      setNewCourseSemesterId('');
      setNewCourseTotalSessions('10');
      setNewCourseMaxAbsences('2');
      setCreateCourseParsedData(null);
      setCreateCourseFileError('');
      setShowAddCourseModal(false);
      await fetchCourses();
      await refreshSemesters();
      if (createdCourse?.id) {
        setSelectedCourse(createdCourse);
      }
    } catch (err) {
      console.error('Lỗi khi tạo lớp học:', err);
      const errMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Không thể tạo lớp học mới. Vui lòng kiểm tra lại thông tin!';
      setCreateCourseError(errMsg);
      alert(`Lỗi tạo lớp học: ${errMsg}`);
    } finally {
      setSubmittingCourse(false);
    }
  };

  // 4b. Các hàm xử lý Import Sinh viên từ Excel / CSV
  const handleOpenImportModal = (course) => {
    setImportingCourse(course);
    setSelectedImportFile(null);
    setParsedStudentData(null);
    setImportExcelError('');
    setImportResult(null);
    setShowImportModal(true);
  };

  const handleCloseImportModal = () => {
    setShowImportModal(false);
    setImportingCourse(null);
    setSelectedImportFile(null);
    setParsedStudentData(null);
    setImportExcelError('');
    setImportResult(null);
  };

  const handleImportFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedImportFile(file);
    setParsingExcel(true);
    setImportExcelError('');
    setImportResult(null);

    try {
      const result = await parseStudentExcel(file);
      setParsedStudentData(result);
    } catch (err) {
      console.error('Lỗi đọc file Excel/CSV:', err);
      setImportExcelError(err.message || 'Không thể đọc file danh sách sinh viên!');
      setParsedStudentData(null);
    } finally {
      setParsingExcel(false);
    }
  };

  const handleExecuteImportStudents = async () => {
    if (!importingCourse?.id || !parsedStudentData?.usernames?.length) return;

    setSubmittingImportStudents(true);
    setImportExcelError('');
    setImportResult(null);

    try {
      const targetUsernames = parsedStudentData.usernames;
      const BATCH_SIZE = 150;
      const totalAdded = [];
      const totalAlreadyEnrolled = [];
      const totalNotFound = [];
      const totalNotStudent = [];

      for (let i = 0; i < targetUsernames.length; i += BATCH_SIZE) {
        const chunk = targetUsernames.slice(i, i + BATCH_SIZE);
        const res = await axiosClient.post(`/courses/${importingCourse.id}/students`, {
          usernames: chunk,
        });
        const data = res.data?.data || res.data || {};
        if (Array.isArray(data.added)) totalAdded.push(...data.added);
        if (Array.isArray(data.already_enrolled)) totalAlreadyEnrolled.push(...data.already_enrolled);
        if (Array.isArray(data.not_found)) totalNotFound.push(...data.not_found);
        if (Array.isArray(data.not_student)) totalNotStudent.push(...data.not_student);
      }

      setImportResult({
        added: totalAdded,
        already_enrolled: totalAlreadyEnrolled,
        not_found: totalNotFound,
        not_student: totalNotStudent,
      });

      // Tải lại danh sách sinh viên và lớp học để cập nhật sĩ số
      if (selectedCourse?.id === importingCourse.id) {
        await fetchStudents(importingCourse.id);
      }
      await fetchCourses();
    } catch (err) {
      console.error('Lỗi khi import sinh viên vào lớp:', err);
      const errMsg = err.response?.data?.message || err.message || 'Có lỗi xảy ra trong quá trình thêm sinh viên vào lớp!';
      setImportExcelError(errMsg);
    } finally {
      setSubmittingImportStudents(false);
    }
  };

  // 5. Nút "Phân công lại" (Reassign Lecturer - ADMIN)
  const handleOpenReassignModal = (course) => {
    setReassignCourse(course);
    setReassignLecturerId(course.lecturer_id || course.lecturerId || '');
    setReassignError('');
  };

  const handleReassignLecturer = async (e) => {
    e.preventDefault();
    if (!reassignCourse?.id) return;

    setSubmittingReassign(true);
    setReassignError('');

    const selectedId = reassignLecturerId ? Number(reassignLecturerId) : null;
    const body = {
      lecturerId: selectedId ? Number(selectedId) : null,
      lecturer_id: selectedId ? Number(selectedId) : null,
    };

    try {
      await axiosClient.patch(`/courses/${reassignCourse.id}`, body);
      setReassignCourse(null);
      await fetchCourses();
    } catch (err) {
      console.error('Lỗi khi phân công lại giảng viên:', err);
      const errMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Không thể phân công lại giảng viên!';
      setReassignError(errMsg);
      alert(`Lỗi phân công lại: ${errMsg}`);
    } finally {
      setSubmittingReassign(false);
    }
  };

  // 6. Nút "Xóa lớp học" (Delete Course - ADMIN)
  const handleDeleteCourse = async (courseId, courseName) => {
    if (!isAdmin) return;
    if (window.confirm(`Bạn có chắc chắn muốn xóa lớp học "${courseName || courseId}"?`)) {
      try {
        await axiosClient.delete(`/courses/${courseId}`);
        if (selectedCourse?.id === courseId) {
          setSelectedCourse(null);
          setStudents([]);
        }
        await fetchCourses();
        await refreshSemesters();
      } catch (err) {
        console.error('Lỗi khi xóa lớp học:', err);
        const errMsg =
          err.response?.data?.message ||
          err.response?.data?.error ||
          err.message ||
          'Không thể xóa lớp học phần này!';
        alert(errMsg);
      }
    }
  };

  // Thêm sinh viên mới vào lớp bằng MSSV / Username
  const handleAddStudent = async (e) => {
    e.preventDefault();
    if (!studentInput.trim() || !selectedCourse?.id) return;

    const username = studentInput.trim();
    try {
      await axiosClient.post(`/courses/${selectedCourse.id}/students`, {
        usernames: [username],
      });
      setStudentInput('');
      fetchStudents(selectedCourse.id);
      fetchCourses();
    } catch (err) {
      console.error('Lỗi khi thêm sinh viên:', err);
      const errMsg = err.response?.data?.message || err.message || 'Không thể thêm sinh viên vào lớp học!';
      alert(errMsg);
    }
  };

  // Xóa sinh viên khỏi lớp học phần
  const handleDeleteStudent = async (studentId) => {
    if (!selectedCourse?.id) return;
    if (window.confirm('Bạn có chắc chắn muốn xóa sinh viên này khỏi lớp học phần?')) {
      try {
        await axiosClient.delete(`/courses/${selectedCourse.id}/students/${studentId}`);
        fetchStudents(selectedCourse.id);
        fetchCourses();
      } catch (err) {
        console.error('Lỗi khi xóa sinh viên:', err);
        const errMsg = err.response?.data?.message || err.message || 'Không thể xóa sinh viên khỏi lớp!';
        alert(errMsg);
      }
    }
  };

  // Lọc danh sách lớp học theo từ khóa tìm kiếm
  const filteredCourses = Array.isArray(courses)
    ? courses.filter((c) =>
        (c.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.code || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  return (
    <div style={{ padding: '24px', maxWidth: '1280px', margin: '0 auto' }}>
      {/* Tiêu đề trang & Nút bật Modal tạo khóa học */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#081c36', margin: 0 }}>Quản lý Khóa học & Lớp học phần</h1>
            <span style={{ fontSize: '12px', fontWeight: '600', backgroundColor: '#eff6ff', color: '#0068ff', border: '1px solid #bfdbfe', borderRadius: '999px', padding: '3px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <CalendarRange size={13} />
              {selectedSemesterId === 'ALL'
                ? 'Tất cả học kỳ'
                : selectedSemester
                  ? `${selectedSemester.name} • ${selectedSemester.academic_year}`
                  : 'Học kỳ hiện tại'}
            </span>
          </div>
          <p style={{ fontSize: '13px', color: '#7589a3', margin: '4px 0 0 0' }}>
            {isAdmin 
              ? 'Chế độ Quản trị viên: Quản lý toàn bộ lớp học, phân công giảng viên và cấu hình môn học.' 
              : 'Danh sách các lớp học phần phụ trách và quản lý tiến trình điểm danh sinh viên.'}
          </p>
        </div>
        <button 
          onClick={() => {
            setCreateCourseError('');
            setNewCourseLecturerId('');
            setNewCourseSemesterId(
              selectedSemesterId && selectedSemesterId !== 'ALL'
                ? String(selectedSemesterId)
                : currentSemester?.id
                  ? String(currentSemester.id)
                  : ''
            );
            setShowAddCourseModal(true);
          }}
          style={{ backgroundColor: '#0068ff', color: '#ffffff', border: 'none', borderRadius: '12px', padding: '10px 18px', fontSize: '14px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', boxShadow: '0 4px 12px rgba(0, 104, 255, 0.2)' }}
        >
          <Plus size={18} /> Thêm Khóa học
        </button>
      </div>

      {/* Thông báo lỗi nếu tải dữ liệu thất bại */}
      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '12px 16px', color: '#ef4444', fontSize: '13px', marginBottom: '20px' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={fetchCourses} style={{ marginLeft: 'auto', background: 'none', border: 'underline', color: '#ef4444', cursor: 'pointer', fontWeight: '600' }}>
            Thử lại
          </button>
        </div>
      )}

      {/* Thanh tìm kiếm môn học / mã lớp */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '16px', marginBottom: '24px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search size={18} style={{ position: 'absolute', left: '12px', color: '#7589a3' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm môn học, mã lớp học phần..."
            style={{ width: '100%', paddingLeft: '40px', paddingRight: '16px', paddingTop: '10px', paddingBottom: '10px', borderRadius: '12px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '14px', outline: 'none' }}
          />
        </div>
      </div>

      {/* Trạng thái Loading hoặc Danh sách Card Khóa học */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '48px 0', color: '#0068ff', gap: '10px' }}>
          <Loader2 size={24} className="animate-spin" />
          <span style={{ fontSize: '14px', color: '#7589a3' }}>Đang tải danh sách lớp học từ hệ thống...</span>
        </div>
      ) : filteredCourses.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '48px 16px', backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e1e4e8', marginBottom: '32px' }}>
          <BookOpen size={40} style={{ margin: '0 auto 12px auto', color: '#c3cbd6' }} />
          <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#081c36', margin: '0 0 6px 0' }}>Chưa tìm thấy lớp học phần nào</h3>
          <p style={{ fontSize: '13px', color: '#7589a3', margin: 0 }}>Nhấn nút "Thêm Khóa học" để khởi tạo lớp học phần mới trên hệ thống.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px', marginBottom: '32px' }}>
          {filteredCourses.map((course) => {
            const isUnassigned = course.lecturer_id === null || course.lecturerId === null || (!course.lecturer_id && !course.lecturerId);
            return (
              <div 
                key={course.id}
                onClick={() => setSelectedCourse(course)}
                style={{ 
                  backgroundColor: '#ffffff', 
                  border: selectedCourse?.id === course.id ? '2px solid #0068ff' : '1px solid #e1e4e8', 
                  borderRadius: '16px', 
                  padding: '20px', 
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: '#e5efff', color: '#0068ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <BookOpen size={20} />
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', color: '#0068ff', backgroundColor: '#e5efff', padding: '2px 8px', borderRadius: '6px' }}>{course.code}</span>
                          {course.semester_name && (
                            <span style={{ fontSize: '10px', fontWeight: '600', color: '#475569', backgroundColor: '#f1f5f9', padding: '2px 7px', borderRadius: '6px' }}>
                              {course.semester_name} • {course.semester_academic_year}
                            </span>
                          )}
                        </div>
                        <h3 style={{ fontSize: '15px', fontWeight: '600', color: '#081c36', margin: '4px 0 0 0' }}>{course.name}</h3>
                      </div>
                    </div>

                    {/* 6. Nút Xóa lớp học (chỉ hiển thị cho ADMIN) */}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCourse(course.id, course.name);
                        }}
                        title="Xóa lớp học (Admin)"
                        style={{
                          backgroundColor: '#fef2f2',
                          color: '#ef4444',
                          border: '1px solid #fecaca',
                          borderRadius: '8px',
                          padding: '6px 8px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  {/* 2. Hiển thị thông tin giảng viên trên thẻ lớp học */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', margin: '12px 0 6px 0', fontSize: '12px', backgroundColor: '#f8fafc', padding: '8px 10px', borderRadius: '10px', border: '1px solid #f1f5f9' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#334155' }}>
                      <GraduationCap size={14} style={{ color: '#0068ff', flexShrink: 0 }} />
                      <span>Giảng viên: {course.lecturer_username || 'Chưa phân công'}</span>
                    </div>
                    {isUnassigned && (
                      <span style={{ fontSize: '11px', fontWeight: '600', backgroundColor: '#fff7ed', color: '#ea580c', border: '1px solid #ffedd5', padding: '2px 8px', borderRadius: '6px' }}>
                        Chưa phân công
                      </span>
                    )}
                  </div>

                  {/* Tóm tắt quy chế buổi học, vắng tối đa & phòng học mặc định */}
                  <div style={{ fontSize: '11px', color: '#7589a3', marginTop: '6px', paddingLeft: '2px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span>
                      Kế hoạch: {course.total_sessions || course.totalSessions || 10} buổi • Vắng tối đa: {course.max_absences ?? course.maxAbsences ?? 2} buổi
                    </span>
                    {course.classroom_code && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#059669', fontWeight: '600' }}>
                        <Building2 size={12} />
                        Phòng mặc định: {course.classroom_code} ({course.classroom_ip_range || '0.0.0.0/0'})
                      </span>
                    )}
                    {Array.isArray(course.weekly_schedules) && course.weekly_schedules.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '2px' }}>
                        {course.weekly_schedules.slice(0, 3).map((ws) => (
                          <span
                            key={ws.id}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '10px',
                              fontWeight: '600',
                              backgroundColor: '#eff6ff',
                              color: '#1d4ed8',
                              border: '1px solid #bfdbfe',
                              borderRadius: '6px',
                              padding: '1px 6px',
                            }}
                          >
                            <CalendarDays size={10} />
                            {DAY_SHORT_MAP[ws.day_of_week] || `T${ws.day_of_week}`} {ws.start_time}-{ws.end_time}
                            {ws.classroom_code ? ` (${ws.classroom_code})` : ''}
                          </span>
                        ))}
                        {course.weekly_schedules.length > 3 && (
                          <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '600' }}>
                            +{course.weekly_schedules.length - 3} ca
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer thẻ lớp: Sĩ số & Nút Phân công lại cho ADMIN */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '12px', color: '#7589a3', borderTop: '1px solid #f0f2f5', paddingTop: '12px', marginTop: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Users size={14} />
                    <span>Sĩ số: {selectedCourse?.id === course.id ? students.length : (course.student_count ?? course.totalStudents ?? 0)} sinh viên</span>
                  </div>

                  {/* 5. Nút Phân công lại (chỉ hiển thị cho ADMIN) */}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenReassignModal(course);
                      }}
                      title="Phân công lại giảng viên"
                      style={{
                        backgroundColor: '#eff6ff',
                        color: '#0068ff',
                        border: '1px solid #bfdbfe',
                        borderRadius: '8px',
                        padding: '4px 10px',
                        fontSize: '11px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <UserCheck size={13} />
                      Phân công lại
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bảng Quản lý Danh sách Sinh viên thuộc lớp đang được chọn */}
      {selectedCourse && (
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '24px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '20px', borderBottom: '1px solid #e1e4e8', paddingBottom: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#081c36', margin: 0 }}>
                  Danh sách Sinh viên: {selectedCourse.name}
                </h2>
                {(!selectedCourse.lecturer_id && !selectedCourse.lecturerId) && (
                  <span style={{ fontSize: '11px', fontWeight: '600', backgroundColor: '#fff7ed', color: '#ea580c', border: '1px solid #ffedd5', padding: '2px 8px', borderRadius: '6px' }}>
                    Chưa phân công GV
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '6px', flexWrap: 'wrap' }}>
                <p style={{ fontSize: '12px', color: '#7589a3', margin: 0 }}>
                  Mã lớp: <strong>{selectedCourse.code}</strong> • Giảng viên: <strong>{selectedCourse.lecturer_username || 'Chưa phân công'}</strong> • Quy mô: <strong>{selectedCourse.total_sessions ?? selectedCourse.totalSessions ?? 10} buổi</strong> (Vắng tối đa: <strong>{selectedCourse.max_absences ?? selectedCourse.maxAbsences ?? 2}</strong>)
                </p>
                <Link
                  to={`/leave-requests?courseId=${selectedCourse.id}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    backgroundColor: '#eff6ff',
                    color: '#0068ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: '8px',
                    padding: '3px 8px',
                    fontSize: '11px',
                    fontWeight: '600',
                    textDecoration: 'none',
                    transition: 'all 0.2s ease',
                  }}
                  title="Xem và duyệt đơn nghỉ phép của lớp này"
                >
                  <ClipboardList size={13} /> Đơn nghỉ phép lớp này
                </Link>
                <Link
                  to={`/timetable?courseId=${selectedCourse.id}`}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    backgroundColor: '#f0fdf4',
                    color: '#047857',
                    border: '1px solid #bbf7d0',
                    borderRadius: '8px',
                    padding: '3px 8px',
                    fontSize: '11px',
                    fontWeight: '600',
                    textDecoration: 'none',
                    transition: 'all 0.2s ease',
                  }}
                  title="Xem và sắp xếp thời khóa biểu cho lớp này"
                >
                  <CalendarDays size={13} /> Thời khóa biểu lớp
                </Link>
              </div>
            </div>

            {/* Form Thêm Sinh viên bằng MSSV/Username & Nút Import Excel/CSV */}
            <form onSubmit={handleAddStudent} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                value={studentInput}
                onChange={(e) => setStudentInput(e.target.value)}
                placeholder="Nhập MSSV / Username..."
                style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
              />
              <button 
                type="submit"
                style={{ backgroundColor: '#0068ff', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '8px 14px', fontSize: '13px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <UserPlus size={16} /> Thêm SV
              </button>
              <button
                type="button"
                onClick={() => handleOpenImportModal(selectedCourse)}
                style={{
                  backgroundColor: '#ecfdf5',
                  color: '#059669',
                  border: '1px solid #a7f3d0',
                  borderRadius: '10px',
                  padding: '8px 14px',
                  fontSize: '13px',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
                title="Nhập danh sách sinh viên tự động từ file Excel (.xlsx, .xls) hoặc CSV"
              >
                <FileSpreadsheet size={16} /> Nhập từ Excel/CSV
              </button>
            </form>
          </div>

          {/* Table Danh sách sinh viên */}
          {loadingStudents ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '32px 0', color: '#0068ff', gap: '8px' }}>
              <Loader2 size={20} className="animate-spin" />
              <span style={{ fontSize: '13px', color: '#7589a3' }}>Đang tải danh sách sinh viên...</span>
            </div>
          ) : students.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 16px', color: '#7589a3', fontSize: '13px' }}>
              Chưa có sinh viên nào trong lớp học phần này. Hãy nhập MSSV ở trên để thêm sinh viên.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f5f7fb', borderBottom: '1px solid #e1e4e8', color: '#081c36', fontWeight: '600' }}>
                    <th style={{ padding: '12px 16px' }}>STT</th>
                    <th style={{ padding: '12px 16px' }}>Mã Sinh Viên (Username)</th>
                    <th style={{ padding: '12px 16px' }}>Họ và Tên</th>
                    <th style={{ padding: '12px 16px' }}>Email</th>
                    <th style={{ padding: '12px 16px', textAlign: 'center' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student, idx) => (
                    <tr key={student.id || idx} style={{ borderBottom: '1px solid #f0f2f5' }}>
                      <td style={{ padding: '12px 16px', color: '#7589a3' }}>{idx + 1}</td>
                      <td style={{ padding: '12px 16px', fontWeight: '600', color: '#0068ff' }}>{student.username}</td>
                      <td style={{ padding: '12px 16px', color: '#081c36', fontWeight: '500' }}>{student.fullName || student.name || student.username}</td>
                      <td style={{ padding: '12px 16px', color: '#7589a3' }}>{student.email || `${student.username.toLowerCase()}@vhu.edu.vn`}</td>
                      <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                        <button
                          onClick={() => handleDeleteStudent(student.id)}
                          style={{ backgroundColor: '#fef2f2', color: '#ef4444', border: 'none', borderRadius: '8px', padding: '6px 10px', cursor: 'pointer' }}
                          title="Xóa sinh viên khỏi lớp"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 4. Modal Tạo Khóa Học Mới */}
      {showAddCourseModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '20px', padding: '24px', width: '100%', maxWidth: '460px', maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#081c36', margin: 0 }}>Tạo Khóa Học Phần Mới</h3>
              <button
                onClick={() => {
                  setShowAddCourseModal(false);
                  setNewCourseTotalSessions('10');
                  setNewCourseMaxAbsences('2');
                }}
                style={{ background: 'none', border: 'none', color: '#7589a3', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {createCourseError && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', color: '#ef4444', fontSize: '12px', marginBottom: '14px' }}>
                <AlertCircle size={16} className="shrink-0" />
                <span>{createCourseError}</span>
              </div>
            )}

            <form onSubmit={handleCreateCourse} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>Mã môn học / Lớp phần *</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: WEB302..."
                  value={newCourseCode}
                  onChange={(e) => setNewCourseCode(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>Tên môn học / Nhóm lớp *</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Lập trình Web nâng cao - Nhóm 01..."
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                />
              </div>

              {/* Học kỳ áp dụng */}
              {semesters.length > 0 && (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                    Học kỳ & Niên khóa *
                  </label>
                  <select
                    value={newCourseSemesterId}
                    onChange={(e) => setNewCourseSemesterId(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                  >
                    {semesters.filter((s) => s.is_active || String(s.id) === String(newCourseSemesterId)).map((sem) => (
                      <option key={sem.id} value={sem.id}>
                        {sem.name} • {sem.academic_year} {sem.is_current ? '(Kỳ hiện tại)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Cấu hình Tổng số buổi & Số buổi vắng tối đa cho phép */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                    Tổng số buổi học phần *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="10 hoặc 15"
                    value={newCourseTotalSessions}
                    onChange={(e) => setNewCourseTotalSessions(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                  />
                  <span style={{ fontSize: '11px', color: '#7589a3', marginTop: '2px', display: 'block' }}>Gợi ý: 10 hoặc 15 buổi</span>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                    Số buổi vắng tối đa cho phép *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    placeholder="2"
                    value={newCourseMaxAbsences}
                    onChange={(e) => setNewCourseMaxAbsences(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                  />
                  <span style={{ fontSize: '11px', color: '#7589a3', marginTop: '2px', display: 'block' }}>Vượt quá sẽ bị cấm thi</span>
                </div>
              </div>

              {/* Dropdown Giảng viên phụ trách chỉ hiển thị nếu là ADMIN */}
              {isAdmin && (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                    Giảng viên phụ trách (Tùy chọn)
                  </label>
                  <select
                    value={newCourseLecturerId}
                    onChange={(e) => setNewCourseLecturerId(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                  >
                    <option value="">-- Chưa phân công --</option>
                    {lecturers.map((lecturer) => (
                      <option key={lecturer.id} value={lecturer.id}>
                        {lecturer.username} {lecturer.fullName ? `(${lecturer.fullName})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Dropdown Phòng học mặc định (Gắn sẵn Wi-Fi CIDR & GPS) */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                  Phòng học mặc định (Tùy chọn)
                </label>
                <select
                  value={newCourseClassroomId}
                  onChange={(e) => setNewCourseClassroomId(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                >
                  <option value="">-- Chọn khi mở điểm danh --</option>
                  {classrooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.code} - {room.name} ({room.ip_range})
                    </option>
                  ))}
                </select>
              </div>

              {/* Tùy chọn nạp danh sách sinh viên ban đầu bằng file Excel/CSV */}
              <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px dashed #cbd5e1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: '600', color: '#081c36', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FileSpreadsheet size={15} style={{ color: '#059669' }} />
                    Danh sách sinh viên ban đầu (Tùy chọn)
                  </label>
                  <button
                    type="button"
                    onClick={downloadStudentExcelTemplate}
                    style={{ background: 'none', border: 'none', color: '#0068ff', fontSize: '11px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', padding: 0 }}
                    title="Tải file mẫu Excel chuẩn"
                  >
                    <Download size={12} /> File mẫu
                  </button>
                </div>
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleCreateCourseFileChange}
                  style={{ width: '100%', fontSize: '12px', color: '#475569' }}
                />
                {parsingCreateCourseFile && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#0068ff', marginTop: '6px' }}>
                    <Loader2 size={12} className="animate-spin" />
                    <span>Đang phân tích file...</span>
                  </div>
                )}
                {createCourseFileError && (
                  <div style={{ fontSize: '11px', color: '#ef4444', marginTop: '4px' }}>
                    ⚠️ {createCourseFileError}
                  </div>
                )}
                {createCourseParsedData && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#059669', marginTop: '6px', fontWeight: '500' }}>
                    <CheckCircle size={13} />
                    <span>Đã nhận diện <strong>{createCourseParsedData.total}</strong> sinh viên từ file {createCourseParsedData.fileName}</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddCourseModal(false);
                    setNewCourseTotalSessions('10');
                    setNewCourseMaxAbsences('2');
                    setCreateCourseParsedData(null);
                    setCreateCourseFileError('');
                  }}
                  style={{ backgroundColor: '#f5f7fb', color: '#081c36', border: '1px solid #e1e4e8', borderRadius: '10px', padding: '10px 16px', fontSize: '13px', fontWeight: '500', cursor: 'pointer' }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submittingCourse}
                  style={{ backgroundColor: '#0068ff', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '10px 18px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', opacity: submittingCourse ? 0.7 : 1 }}
                >
                  {submittingCourse ? 'Đang tạo...' : 'Tạo lớp ngay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Modal Phân Công Lại Giảng Viên (Reassign Lecturer - ADMIN) */}
      {reassignCourse && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '20px', padding: '24px', width: '100%', maxWidth: '440px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#081c36', margin: 0 }}>Phân Công Giảng Viên</h3>
                <p style={{ fontSize: '12px', color: '#7589a3', margin: '2px 0 0 0' }}>Lớp: <strong>{reassignCourse.code}</strong> - {reassignCourse.name}</p>
              </div>
              <button onClick={() => setReassignCourse(null)} style={{ background: 'none', border: 'none', color: '#7589a3', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            {reassignError && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', color: '#ef4444', fontSize: '12px', marginBottom: '14px' }}>
                <AlertCircle size={16} className="shrink-0" />
                <span>{reassignError}</span>
              </div>
            )}

            <form onSubmit={handleReassignLecturer} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                  Chọn giảng viên mới
                </label>
                <select
                  value={reassignLecturerId}
                  onChange={(e) => setReassignLecturerId(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                >
                  <option value="">-- Chưa phân công (Hủy phân công) --</option>
                  {lecturers.map((lecturer) => (
                    <option key={lecturer.id} value={lecturer.id}>
                      {lecturer.username} {lecturer.fullName ? `(${lecturer.fullName})` : ''}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '11px', color: '#7589a3', marginTop: '4px', display: 'block' }}>
                  Chọn rỗng để hủy phân công giảng viên cho lớp học này.
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setReassignCourse(null)}
                  style={{ backgroundColor: '#f5f7fb', color: '#081c36', border: '1px solid #e1e4e8', borderRadius: '10px', padding: '10px 16px', fontSize: '13px', fontWeight: '500', cursor: 'pointer' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingReassign}
                  style={{ backgroundColor: '#0068ff', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '10px 18px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', opacity: submittingReassign ? 0.7 : 1 }}
                >
                  {submittingReassign ? 'Đang lưu...' : 'Lưu phân công'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Modal Import Danh Sách Sinh Viên Từ Excel / CSV */}
      {showImportModal && importingCourse && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '20px', padding: '24px', width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
            
            {/* Header Modal */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', borderBottom: '1px solid #f0f2f5', paddingBottom: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ backgroundColor: '#ecfdf5', color: '#059669', padding: '6px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <FileSpreadsheet size={20} />
                  </div>
                  <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#081c36', margin: 0 }}>
                    Nhập Danh Sách Sinh Viên Vào Lớp
                  </h3>
                </div>
                <p style={{ fontSize: '12px', color: '#7589a3', margin: '4px 0 0 0' }}>
                  Lớp: <strong>{importingCourse.code}</strong> - {importingCourse.name}
                </p>
              </div>
              <button 
                onClick={handleCloseImportModal}
                style={{ background: 'none', border: 'none', color: '#7589a3', cursor: 'pointer', padding: '4px' }}
                title="Đóng modal"
              >
                <X size={20} />
              </button>
            </div>

            {/* Hộp hướng dẫn & Nút tải template */}
            <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '12px 16px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ fontSize: '12px', color: '#166534', flex: '1 1 300px' }}>
                💡 Hỗ trợ file <strong>.xlsx, .xls, .csv</strong>. Hệ thống tự động nhận diện cột MSSV, mã sinh viên, username hoặc cột dữ liệu đầu tiên.
              </div>
              <button
                type="button"
                onClick={downloadStudentExcelTemplate}
                style={{
                  backgroundColor: '#ffffff',
                  color: '#059669',
                  border: '1px solid #86efac',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '12px',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <Download size={14} /> Tải file mẫu (.xlsx)
              </button>
            </div>

            {/* Khu vực chọn file */}
            <div style={{ border: '2px dashed #cbd5e1', borderRadius: '14px', padding: '20px', textAlign: 'center', backgroundColor: '#f8fafc', marginBottom: '16px', transition: 'border-color 0.2s' }}>
              <input
                id="excel-file-input"
                type="file"
                accept=".xlsx, .xls, .csv"
                onChange={handleImportFileChange}
                style={{ display: 'none' }}
              />
              <label 
                htmlFor="excel-file-input"
                style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}
              >
                <div style={{ backgroundColor: '#e2e8f0', color: '#475569', padding: '10px', borderRadius: '50%' }}>
                  <Upload size={22} />
                </div>
                <div>
                  <span style={{ fontSize: '13px', fontWeight: '600', color: '#0068ff' }}>Bấm để chọn file Excel / CSV</span>
                  <span style={{ fontSize: '12px', color: '#7589a3' }}> hoặc kéo thả file vào đây</span>
                </div>
                <span style={{ fontSize: '11px', color: '#94a3b8' }}>Chấp nhận .xlsx, .xls, .csv (Tối đa 10MB)</span>
              </label>

              {selectedImportFile && (
                <div style={{ marginTop: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '500' }}>
                  <FileSpreadsheet size={14} />
                  <span>{selectedImportFile.name} ({(selectedImportFile.size / 1024).toFixed(1)} KB)</span>
                </div>
              )}
            </div>

            {/* Trạng thái đang phân tích file */}
            {parsingExcel && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '16px', color: '#0068ff', fontSize: '13px' }}>
                <Loader2 size={18} className="animate-spin" />
                <span>Đang phân tích cấu trúc file và nhận diện danh sách sinh viên...</span>
              </div>
            )}

            {/* Báo lỗi nếu có */}
            {importExcelError && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', color: '#ef4444', fontSize: '12px', marginBottom: '14px' }}>
                <AlertCircle size={16} className="shrink-0" />
                <span>{importExcelError}</span>
              </div>
            )}

            {/* Bảng xem trước dữ liệu trích xuất (Preview) */}
            {parsedStudentData && !importResult && (
              <div style={{ marginBottom: '16px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', marginBottom: '12px' }}>
                  <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px' }}>
                    <div style={{ fontSize: '11px', color: '#7589a3' }}>Tổng MSSV nhận diện</div>
                    <div style={{ fontSize: '18px', fontWeight: '700', color: '#059669', marginTop: '2px' }}>
                      {parsedStudentData.total} <span style={{ fontSize: '12px', fontWeight: 'normal', color: '#7589a3' }}>sinh viên</span>
                    </div>
                  </div>
                  <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px' }}>
                    <div style={{ fontSize: '11px', color: '#7589a3' }}>Trùng lặp đã loại bỏ</div>
                    <div style={{ fontSize: '18px', fontWeight: '700', color: '#d97706', marginTop: '2px' }}>
                      {parsedStudentData.duplicatesCount} <span style={{ fontSize: '12px', fontWeight: 'normal', color: '#7589a3' }}>mã trùng</span>
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '6px' }}>
                  Danh sách xem trước ({Math.min(50, parsedStudentData.students.length)} / {parsedStudentData.total} sinh viên):
                </div>
                <div style={{ maxHeight: '180px', overflowY: 'auto', border: '1px solid #e1e4e8', borderRadius: '10px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                    <thead style={{ position: 'sticky', top: 0, backgroundColor: '#f1f5f9', borderBottom: '1px solid #e2e8f0', zIndex: 1 }}>
                      <tr>
                        <th style={{ padding: '8px 12px', width: '40px', color: '#475569' }}>STT</th>
                        <th style={{ padding: '8px 12px', width: '50px', color: '#475569' }}>Dòng</th>
                        <th style={{ padding: '8px 12px', color: '#475569' }}>Mã Sinh Viên (MSSV)</th>
                        <th style={{ padding: '8px 12px', color: '#475569' }}>Họ và Tên</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedStudentData.students.slice(0, 50).map((st, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '6px 12px', color: '#94a3b8' }}>{idx + 1}</td>
                          <td style={{ padding: '6px 12px', color: '#94a3b8' }}>{st.rowNumber}</td>
                          <td style={{ padding: '6px 12px', fontWeight: '600', color: '#0068ff' }}>{st.displayUsername || st.username}</td>
                          <td style={{ padding: '6px 12px', color: '#334155' }}>{st.fullName || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Không có</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {parsedStudentData.students.length > 50 && (
                  <div style={{ textAlign: 'center', fontSize: '11px', color: '#7589a3', marginTop: '4px' }}>
                    ... và {parsedStudentData.students.length - 50} sinh viên khác sẽ được thêm tự động vào lớp.
                  </div>
                )}
              </div>
            )}

            {/* Báo cáo kết quả sau khi Import */}
            {importResult && (
              <div style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #86efac', borderRadius: '12px', padding: '14px', color: '#166534' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '14px', marginBottom: '8px' }}>
                    <CheckCircle size={18} style={{ color: '#16a34a' }} />
                    Quá trình Import hoàn tất!
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', fontSize: '12px' }}>
                    <div>✅ Thêm mới thành công: <strong>{importResult.added?.length || 0}</strong></div>
                    <div>ℹ️ Đã có sẵn trong lớp: <strong>{importResult.already_enrolled?.length || 0}</strong></div>
                    <div>⚠️ Không tìm thấy tài khoản: <strong>{importResult.not_found?.length || 0}</strong></div>
                    {importResult.not_student?.length > 0 && (
                      <div>🚫 Không phải sinh viên: <strong>{importResult.not_student.length}</strong></div>
                    )}
                  </div>
                </div>

                {importResult.not_found?.length > 0 && (
                  <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '12px 14px', fontSize: '12px', color: '#92400e' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', marginBottom: '4px' }}>
                      <AlertTriangle size={15} style={{ color: '#d97706' }} />
                      Các MSSV không tồn tại trong hệ thống ({importResult.not_found.length}):
                    </div>
                    <div style={{ maxHeight: '80px', overflowY: 'auto', backgroundColor: '#ffffff', padding: '6px 10px', borderRadius: '8px', border: '1px solid #fef3c7', fontSize: '11px', wordBreak: 'break-all' }}>
                      {importResult.not_found.join(', ')}
                    </div>
                    <p style={{ margin: '6px 0 0 0', fontSize: '11px', color: '#b45309' }}>
                      Gợi ý: Hãy vào mục "Quản lý Người Dùng" để tạo tài khoản hoặc import CSV tài khoản cho các sinh viên trên.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Footer Modal: Các nút thao tác */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #f0f2f5', paddingTop: '14px' }}>
              <button
                type="button"
                onClick={handleCloseImportModal}
                style={{ backgroundColor: '#f5f7fb', color: '#081c36', border: '1px solid #e1e4e8', borderRadius: '10px', padding: '10px 16px', fontSize: '13px', fontWeight: '500', cursor: 'pointer' }}
              >
                {importResult ? 'Đóng' : 'Hủy bỏ'}
              </button>

              {!importResult && (
                <button
                  type="button"
                  onClick={handleExecuteImportStudents}
                  disabled={!parsedStudentData || parsedStudentData.total === 0 || submittingImportStudents}
                  style={{
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '10px 20px',
                    fontSize: '13px',
                    fontWeight: '600',
                    cursor: (!parsedStudentData || parsedStudentData.total === 0 || submittingImportStudents) ? 'not-allowed' : 'pointer',
                    opacity: (!parsedStudentData || parsedStudentData.total === 0 || submittingImportStudents) ? 0.6 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {submittingImportStudents ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Đang nạp sinh viên...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus size={16} />
                      <span>Xác nhận nạp {parsedStudentData ? `${parsedStudentData.total} SV` : ''}</span>
                    </>
                  )}
                </button>
              )}
            </div>

          </div>
        </div>
      )}
    </div>
  );
}

export default Courses;
