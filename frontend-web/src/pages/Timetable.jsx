import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  Clock,
  Building2,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Trash2,
  Loader2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  QrCode,
  LayoutGrid,
  List,
  BookOpen,
  GraduationCap,
  X,
  Play,
  Sparkles,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useSemester } from '../context/semesterContextValue';

const DAYS_OF_WEEK = [
  { value: 1, short: 'T2', label: 'Thứ 2' },
  { value: 2, short: 'T3', label: 'Thứ 3' },
  { value: 3, short: 'T4', label: 'Thứ 4' },
  { value: 4, short: 'T5', label: 'Thứ 5' },
  { value: 5, short: 'T6', label: 'Thứ 6' },
  { value: 6, short: 'T7', label: 'Thứ 7' },
  { value: 7, short: 'CN', label: 'Chủ nhật' },
];

const SHIFT_PRESETS = [
  { label: 'Ca 1 (Tiết 1-3)', startTime: '07:00', endTime: '09:30', startPeriod: '1', endPeriod: '3' },
  { label: 'Ca 2 (Tiết 4-6)', startTime: '09:35', endTime: '12:05', startPeriod: '4', endPeriod: '6' },
  { label: 'Ca 3 (Tiết 7-9)', startTime: '12:30', endTime: '15:00', startPeriod: '7', endPeriod: '9' },
  { label: 'Ca 4 (Tiết 10-12)', startTime: '15:05', endTime: '17:35', startPeriod: '10', endPeriod: '12' },
  { label: 'Ca Tối (Tiết 13-15)', startTime: '18:00', endTime: '20:30', startPeriod: '13', endPeriod: '15' },
];

const DAY_LABEL_MAP = Object.fromEntries(DAYS_OF_WEEK.map((d) => [d.value, d.label]));

const COURSE_COLORS = [
  { bg: '#eff6ff', border: '#bfdbfe', accent: '#1d4ed8', badgeBg: '#dbeafe' },
  { bg: '#ecfdf5', border: '#a7f3d0', accent: '#047857', badgeBg: '#d1fae5' },
  { bg: '#faf5ff', border: '#e9d5ff', accent: '#7e22ce', badgeBg: '#f3e8ff' },
  { bg: '#fff7ed', border: '#fed7aa', accent: '#c2410c', badgeBg: '#ffedd5' },
  { bg: '#f0fdfa', border: '#99f6e4', accent: '#0f766e', badgeBg: '#ccfbf1' },
  { bg: '#fef2f2', border: '#fecaca', accent: '#b91c1c', badgeBg: '#fee2e2' },
];

function getCoursePalette(courseId) {
  const idx = Math.abs(Number(courseId) || 0) % COURSE_COLORS.length;
  return COURSE_COLORS[idx];
}

function formatDateVi(yyyyMmDd) {
  if (!yyyyMmDd) return '';
  const parts = String(yyyyMmDd).slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : yyyyMmDd;
}

function Timetable() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryCourseId = searchParams.get('courseId') || '';
  const { selectedSemesterId } = useSemester();

  let currentUser = null;
  try {
    const raw = localStorage.getItem('user');
    currentUser = raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.error('Lỗi đọc thông tin user:', err);
  }
  const role = (currentUser?.role || '').toUpperCase();
  const isAdmin = role === 'ADMIN';

  // Dữ liệu chính
  const [schedules, setSchedules] = useState([]);
  const [todayMeta, setTodayMeta] = useState(null);
  const [todaySchedules, setTodaySchedules] = useState([]);
  const [courses, setCourses] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [lecturers, setLecturers] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Bộ lọc & Chế độ hiển thị
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState(queryCourseId);
  const [classroomFilter, setClassroomFilter] = useState('');
  const [lecturerFilter, setLecturerFilter] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  // Modal Tạo / Sửa Lịch học
  const [showModal, setShowModal] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [formCourseId, setFormCourseId] = useState('');
  const [formClassroomId, setFormClassroomId] = useState('');
  const [formDayOfWeek, setFormDayOfWeek] = useState('1');
  const [formStartTime, setFormStartTime] = useState('07:00');
  const [formEndTime, setFormEndTime] = useState('09:30');
  const [formStartPeriod, setFormStartPeriod] = useState('1');
  const [formEndPeriod, setFormEndPeriod] = useState('3');
  const [formEffectiveFrom, setFormEffectiveFrom] = useState('');
  const [formEffectiveTo, setFormEffectiveTo] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Kiểm tra xung đột trực tiếp trong Modal
  const [checkingConflict, setCheckingConflict] = useState(false);
  const [conflictResult, setConflictResult] = useState(null);

  const fetchAllData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const semParam =
        selectedSemesterId && selectedSemesterId !== 'ALL'
          ? `?semester_id=${encodeURIComponent(selectedSemesterId)}`
          : '';
      const todaySemParam =
        selectedSemesterId === 'ALL'
          ? '?semester_id=ALL'
          : semParam;

      const requests = [
        axiosClient.get(`/schedules${semParam}`),
        axiosClient.get(`/schedules/today${todaySemParam}`),
        axiosClient.get(`/courses${semParam}`),
        axiosClient.get('/classrooms?is_active=true'),
      ];
      if (isAdmin) {
        requests.push(axiosClient.get('/users?role=LECTURER').catch(() => ({ data: { users: [] } })));
      }

      const [schedRes, todayRes, courseRes, roomRes, userRes] = await Promise.all(requests);

      const schedList = schedRes.data?.schedules || schedRes.schedules || [];
      const todayPayload = todayRes.data || todayRes || {};
      const courseList = courseRes.data?.courses || courseRes.courses || [];
      const roomList = roomRes.data?.classrooms || roomRes.classrooms || [];

      setSchedules(Array.isArray(schedList) ? schedList : []);
      setTodayMeta(todayPayload.today || null);
      setTodaySchedules(Array.isArray(todayPayload.schedules) ? todayPayload.schedules : []);
      setCourses(Array.isArray(courseList) ? courseList : []);
      setClassrooms(Array.isArray(roomList) ? roomList : []);

      if (isAdmin && userRes) {
        const userList = userRes.data?.users || userRes.users || [];
        setLecturers(Array.isArray(userList) ? userList : []);
      }
    } catch (err) {
      console.error('Lỗi tải thời khóa biểu:', err);
      setError(err.response?.data?.message || 'Không thể tải dữ liệu thời khóa biểu.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, selectedSemesterId]);

  useEffect(() => {
    let isMounted = true;
    const init = async () => {
      await Promise.resolve();
      if (isMounted) {
        await fetchAllData();
      }
    };
    init();
    return () => {
      isMounted = false;
    };
  }, [fetchAllData]);

  // Kiểm tra xung đột tự động khi người dùng thay đổi cấu hình lịch trong Modal
  useEffect(() => {
    if (!showModal) return;

    const isTimeValid = Boolean(formCourseId && formDayOfWeek && formStartTime && formEndTime && formEndTime > formStartTime);
    const isDateValid = !(formEffectiveFrom && formEffectiveTo && formEffectiveTo < formEffectiveFrom);

    let active = true;
    const timer = setTimeout(async () => {
      if (!active) return;
      if (!isTimeValid || !isDateValid) {
        setConflictResult(null);
        return;
      }
      if (!formIsActive) {
        setConflictResult({ has_conflict: false, conflicts: [], skipped: true });
        return;
      }

      setCheckingConflict(true);
      try {
        const res = await axiosClient.post('/schedules/check-conflict', {
          course_id: Number(formCourseId),
          classroom_id: formClassroomId ? Number(formClassroomId) : null,
          day_of_week: Number(formDayOfWeek),
          start_time: formStartTime,
          end_time: formEndTime,
          effective_from: formEffectiveFrom || null,
          effective_to: formEffectiveTo || null,
          exclude_id: editingSchedule?.id || null,
        });
        if (active) {
          setConflictResult(res.data || res);
        }
      } catch (err) {
        if (active) {
          console.warn('Không kiểm tra được xung đột tự động:', err);
          setConflictResult(null);
        }
      } finally {
        if (active) {
          setCheckingConflict(false);
        }
      }
    }, 280);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    showModal,
    formCourseId,
    formClassroomId,
    formDayOfWeek,
    formStartTime,
    formEndTime,
    formEffectiveFrom,
    formEffectiveTo,
    formIsActive,
    editingSchedule?.id,
  ]);

  const handleCourseFilterChange = (value) => {
    setCourseFilter(value);
    if (value) {
      setSearchParams({ courseId: value });
    } else {
      setSearchParams({});
    }
  };

  // Mở Modal Tạo mới
  const handleOpenCreate = (presetDay = null) => {
    const defaultCourse = courseFilter
      ? courses.find((c) => c.id.toString() === courseFilter)
      : courses[0];

    setEditingSchedule(null);
    setFormCourseId(defaultCourse ? defaultCourse.id.toString() : '');
    setFormClassroomId(defaultCourse?.default_classroom_id ? defaultCourse.default_classroom_id.toString() : '');
    setFormDayOfWeek(String(presetDay || todayMeta?.day_of_week || 1));
    setFormStartTime('07:00');
    setFormEndTime('09:30');
    setFormStartPeriod('1');
    setFormEndPeriod('3');
    setFormEffectiveFrom('');
    setFormEffectiveTo('');
    setFormNote('');
    setFormIsActive(true);
    setFormError('');
    setConflictResult(null);
    setShowModal(true);
  };

  // Mở Modal Chỉnh sửa
  const handleOpenEdit = (sched) => {
    setEditingSchedule(sched);
    setFormCourseId(String(sched.course_id));
    setFormClassroomId(sched.classroom_id ? String(sched.classroom_id) : '');
    setFormDayOfWeek(String(sched.day_of_week));
    setFormStartTime(sched.start_time || '07:00');
    setFormEndTime(sched.end_time || '09:30');
    setFormStartPeriod(sched.start_period != null ? String(sched.start_period) : '');
    setFormEndPeriod(sched.end_period != null ? String(sched.end_period) : '');
    setFormEffectiveFrom(sched.effective_from || '');
    setFormEffectiveTo(sched.effective_to || '');
    setFormNote(sched.note || '');
    setFormIsActive(sched.is_active !== false);
    setFormError('');
    setConflictResult(null);
    setShowModal(true);
  };

  // Khi đổi khóa học trong Modal tạo mới -> tự gợi ý phòng học mặc định của khóa học đó
  const handleModalCourseChange = (nextCourseId) => {
    setFormCourseId(nextCourseId);
    if (!editingSchedule) {
      const found = courses.find((c) => String(c.id) === String(nextCourseId));
      setFormClassroomId(found?.default_classroom_id ? String(found.default_classroom_id) : '');
    }
  };

  const applyShiftPreset = (preset) => {
    setFormStartTime(preset.startTime);
    setFormEndTime(preset.endTime);
    setFormStartPeriod(preset.startPeriod);
    setFormEndPeriod(preset.endPeriod);
  };

  const handleSubmitModal = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formCourseId) {
      setFormError('Vui lòng chọn lớp học phần.');
      return;
    }
    if (!formStartTime || !formEndTime || formEndTime <= formStartTime) {
      setFormError('Giờ kết thúc phải lớn hơn giờ bắt đầu.');
      return;
    }
    if ((formStartPeriod && !formEndPeriod) || (!formStartPeriod && formEndPeriod)) {
      setFormError('Vui lòng nhập đầy đủ cả Tiết bắt đầu và Tiết kết thúc (hoặc để trống cả hai).');
      return;
    }
    if (formEffectiveFrom && formEffectiveTo && formEffectiveTo < formEffectiveFrom) {
      setFormError('Ngày kết thúc áp dụng phải sau hoặc bằng ngày bắt đầu.');
      return;
    }

    const payload = {
      course_id: Number(formCourseId),
      classroom_id: formClassroomId ? Number(formClassroomId) : null,
      day_of_week: Number(formDayOfWeek),
      start_time: formStartTime,
      end_time: formEndTime,
      start_period: formStartPeriod ? Number(formStartPeriod) : null,
      end_period: formEndPeriod ? Number(formEndPeriod) : null,
      effective_from: formEffectiveFrom || null,
      effective_to: formEffectiveTo || null,
      note: formNote.trim() || null,
      is_active: formIsActive,
    };

    setSubmitting(true);
    try {
      if (editingSchedule) {
        await axiosClient.patch(`/schedules/${editingSchedule.id}`, payload);
        setFeedback('Đã cập nhật lịch học thành công.');
      } else {
        await axiosClient.post('/schedules', payload);
        setFeedback('Đã thêm lịch học mới vào thời khóa biểu.');
      }
      setShowModal(false);
      await fetchAllData();
    } catch (err) {
      const apiMsg = err.response?.data?.message || 'Không thể lưu lịch học.';
      const apiConflicts = err.response?.data?.data?.conflicts;
      if (Array.isArray(apiConflicts) && apiConflicts.length > 0) {
        setConflictResult({ has_conflict: true, conflicts: apiConflicts });
      }
      setFormError(apiMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSchedule = async (sched) => {
    const dayText = DAY_LABEL_MAP[sched.day_of_week] || `Thứ ${sched.day_of_week}`;
    if (!window.confirm(`Bạn chắc chắn muốn xóa lịch học [${sched.course_code}] ${dayText} (${sched.start_time} - ${sched.end_time})?`)) {
      return;
    }
    try {
      await axiosClient.delete(`/schedules/${sched.id}`);
      setFeedback(`Đã xóa lịch học ${sched.course_code} (${dayText}).`);
      await fetchAllData();
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể xóa lịch học.');
    }
  };

  const handleOpenProjector = (sched) => {
    const params = new URLSearchParams();
    params.set('courseId', String(sched.course_id));
    if (sched.classroom_id) {
      params.set('classroomId', String(sched.classroom_id));
    }
    const targetSession = sched.active_session_number || sched.next_session_number || 1;
    params.set('sessionNumber', String(targetSession));
    navigate(`/qr-projector?${params.toString()}`);
  };

  // Lọc danh sách hiển thị
  const filteredSchedules = useMemo(() => {
    return schedules.filter((item) => {
      if (!showInactive && !item.is_active) return false;
      if (courseFilter && String(item.course_id) !== String(courseFilter)) return false;
      if (classroomFilter && String(item.classroom_id || '') !== String(classroomFilter)) return false;
      if (lecturerFilter && String(item.lecturer_id || '') !== String(lecturerFilter)) return false;
      if (searchQuery.trim()) {
        const kw = searchQuery.trim().toLowerCase();
        const hay = [
          item.course_code,
          item.course_name,
          item.classroom_code,
          item.classroom_name,
          item.classroom_building,
          item.lecturer_username,
          item.lecturer_full_name,
          item.note,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [schedules, showInactive, courseFilter, classroomFilter, lecturerFilter, searchQuery]);

  // Nhóm lịch theo Thứ (1..7)
  const schedulesByDay = useMemo(() => {
    const map = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
    for (const s of filteredSchedules) {
      if (map[s.day_of_week]) {
        map[s.day_of_week].push(s);
      }
    }
    return map;
  }, [filteredSchedules]);

  // Thống kê KPI
  const kpiStats = useMemo(() => {
    const activeList = schedules.filter((s) => s.is_active);
    const uniqueRooms = new Set(activeList.map((s) => s.classroom_id).filter(Boolean));
    const activeSessions = new Set(activeList.filter((s) => s.active_session_id).map((s) => s.course_id));
    return {
      totalActive: activeList.length,
      totalInactive: schedules.length - activeList.length,
      todayCount: todaySchedules.length,
      roomsUsed: uniqueRooms.size,
      liveQrCount: activeSessions.size,
    };
  }, [schedules, todaySchedules]);

  const canManageSchedule = (sched) => {
    if (isAdmin) return true;
    return sched.lecturer_id && Number(sched.lecturer_id) === Number(currentUser?.id);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. HEADER & ACTION */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '22px', fontWeight: '700', color: '#081c36', margin: 0 }}>
              Thời Khóa Biểu & Lịch Giảng Dạy Tuần
            </h1>
            {todayMeta && (
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: '600',
                  backgroundColor: '#eff6ff',
                  color: '#0068ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: '999px',
                  padding: '4px 12px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <CalendarDays size={13} />
                Hôm nay: {todayMeta.day_label}, {formatDateVi(todayMeta.date)}
              </span>
            )}
          </div>
          <p style={{ fontSize: '13px', color: '#7589a3', margin: '4px 0 0 0' }}>
            Quản lý ca học cố định theo tuần, tự động cảnh báo trùng phòng/trùng giảng viên và mở nhanh máy chiếu điểm danh QR.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchAllData}
            disabled={loading}
            style={{
              backgroundColor: '#ffffff',
              color: '#081c36',
              border: '1px solid #e1e4e8',
              borderRadius: '10px',
              padding: '9px 14px',
              fontSize: '13px',
              fontWeight: '600',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>

          <button
            type="button"
            onClick={() => handleOpenCreate(null)}
            disabled={courses.length === 0}
            style={{
              backgroundColor: '#0068ff',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              padding: '9px 16px',
              fontSize: '13px',
              fontWeight: '600',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: courses.length === 0 ? 'not-allowed' : 'pointer',
              opacity: courses.length === 0 ? 0.6 : 1,
              boxShadow: '0 2px 6px rgba(0, 104, 255, 0.25)',
            }}
          >
            <Plus size={16} /> Thêm lịch học
          </button>
        </div>
      </div>

      {/* Thông báo lỗi hoặc thành công */}
      {error && (
        <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '12px 16px', borderRadius: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={16} /> {error}
          </span>
          <button type="button" onClick={() => setError('')} style={{ border: 'none', background: 'transparent', color: '#b91c1c', cursor: 'pointer' }}>
            <X size={16} />
          </button>
        </div>
      )}

      {feedback && (
        <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', padding: '12px 16px', borderRadius: '12px', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={16} /> {feedback}
          </span>
          <button type="button" onClick={() => setFeedback('')} style={{ border: 'none', background: 'transparent', color: '#047857', cursor: 'pointer' }}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* 2. KPI SUMMARY CARDS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', color: '#7589a3', fontWeight: '600' }}>Tổng ca học / tuần</span>
            <CalendarDays size={18} style={{ color: '#0068ff' }} />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '800', color: '#081c36' }}>{kpiStats.totalActive}</div>
          <div style={{ fontSize: '11px', color: '#7589a3', marginTop: '4px' }}>
            {kpiStats.totalInactive > 0 ? `+ ${kpiStats.totalInactive} lịch tạm ngưng` : 'Đang áp dụng ổn định'}
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', color: '#7589a3', fontWeight: '600' }}>Ca học hôm nay</span>
            <Clock size={18} style={{ color: '#059669' }} />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '800', color: '#059669' }}>{kpiStats.todayCount}</div>
          <div style={{ fontSize: '11px', color: '#7589a3', marginTop: '4px' }}>
            {todayMeta ? `${todayMeta.day_label} (${todayMeta.current_time})` : 'Lịch trong ngày'}
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', color: '#7589a3', fontWeight: '600' }}>Phòng học sử dụng</span>
            <Building2 size={18} style={{ color: '#7c3aed' }} />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '800', color: '#081c36' }}>{kpiStats.roomsUsed}</div>
          <div style={{ fontSize: '11px', color: '#7589a3', marginTop: '4px' }}>Trên tổng số {classrooms.length} phòng hoạt động</div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', color: '#7589a3', fontWeight: '600' }}>Phiên QR đang mở</span>
            <QrCode size={18} style={{ color: kpiStats.liveQrCount > 0 ? '#ea580c' : '#94a3b8' }} />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '800', color: kpiStats.liveQrCount > 0 ? '#ea580c' : '#081c36' }}>
            {kpiStats.liveQrCount}
          </div>
          <div style={{ fontSize: '11px', color: '#7589a3', marginTop: '4px' }}>Điểm danh trực tiếp thời gian thực</div>
        </div>
      </div>

      {/* 3. BANNER "CA HỌC HÔM NAY" — MỞ ĐIỂM DANH 1 CHẠM */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #dbeafe', borderRadius: '16px', padding: '20px', boxShadow: '0 2px 10px rgba(0, 104, 255, 0.05)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#eff6ff', color: '#0068ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Sparkles size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '15px', fontWeight: '700', color: '#081c36', margin: 0 }}>
                Lịch giảng dạy hôm nay {todayMeta ? `(${todayMeta.day_label}, ${formatDateVi(todayMeta.date)})` : ''}
              </h2>
              <p style={{ fontSize: '12px', color: '#7589a3', margin: '2px 0 0 0' }}>
                Chọn nhanh ca học hôm nay để mở Máy chiếu QR tự động kế thừa phòng học, Wi-Fi CIDR và số buổi tiếp theo.
              </p>
            </div>
          </div>
        </div>

        {todaySchedules.length === 0 ? (
          <div style={{ padding: '16px', backgroundColor: '#f8fafc', borderRadius: '12px', fontSize: '13px', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <span>Hôm nay chưa có ca học nào được lên lịch.</span>
            <button
              type="button"
              onClick={() => handleOpenCreate(todayMeta?.day_of_week || 1)}
              style={{ border: '1px solid #bfdbfe', backgroundColor: '#eff6ff', color: '#0068ff', borderRadius: '8px', padding: '6px 12px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
            >
              + Xếp lịch cho hôm nay
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '12px' }}>
            {todaySchedules.map((item) => {
              const isLive = Boolean(item.active_session_id);
              const timeBadge =
                item.time_state === 'ONGOING'
                  ? { text: 'Đang trong giờ học', bg: '#dcfce7', color: '#15803d' }
                  : item.time_state === 'UPCOMING'
                    ? { text: 'Sắp diễn ra', bg: '#eff6ff', color: '#1d4ed8' }
                    : { text: 'Đã qua giờ', bg: '#f1f5f9', color: '#64748b' };

              return (
                <div
                  key={`today-${item.id}`}
                  style={{
                    border: isLive ? '1.5px solid #10b981' : '1px solid #e2e8f0',
                    backgroundColor: isLive ? '#f0fdf4' : '#f8fafc',
                    borderRadius: '14px',
                    padding: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: '#0068ff', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={13} /> {item.start_time} - {item.end_time}
                        {item.start_period && item.end_period ? ` (Tiết ${item.start_period}-${item.end_period})` : ''}
                      </span>
                      <span style={{ fontSize: '10px', fontWeight: '700', padding: '2px 8px', borderRadius: '999px', backgroundColor: timeBadge.bg, color: timeBadge.color }}>
                        {timeBadge.text}
                      </span>
                    </div>

                    <div style={{ fontSize: '14px', fontWeight: '700', color: '#081c36' }}>
                      [{item.course_code}] {item.course_name}
                    </div>

                    <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Building2 size={12} style={{ color: '#059669' }} />
                        {item.classroom_code ? `${item.classroom_code} (${item.classroom_name})` : 'Chưa gán phòng'}
                      </span>
                      {item.lecturer_username && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <GraduationCap size={12} style={{ color: '#64748b' }} />
                          {item.lecturer_full_name || item.lecturer_username}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', borderTop: '1px solid rgba(148,163,184,0.2)', paddingTop: '10px' }}>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>
                      Tiến độ: <strong>{item.completed_sessions_count || 0}/{item.total_sessions || 10}</strong> buổi
                    </span>

                    <button
                      type="button"
                      onClick={() => handleOpenProjector(item)}
                      style={{
                        backgroundColor: isLive ? '#059669' : '#0068ff',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        padding: '6px 12px',
                        fontSize: '12px',
                        fontWeight: '600',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        cursor: 'pointer',
                      }}
                    >
                      {isLive ? (
                        <>
                          <QrCode size={13} /> Đang mở Buổi {item.active_session_number} • Chiếu QR
                        </>
                      ) : (
                        <>
                          <Play size={12} /> Mở điểm danh (Buổi {item.next_session_number || 1})
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. THANH CÔNG CỤ LỌC & CHUYỂN CHẾ ĐỘ XEM */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#f5f7fb', border: '1px solid #e1e4e8', borderRadius: '10px', padding: '8px 12px', minWidth: '220px', flex: '1 1 220px', maxWidth: '300px' }}>
            <Search size={15} style={{ color: '#7589a3' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm môn, phòng học, giảng viên..."
              style={{ border: 'none', backgroundColor: 'transparent', outline: 'none', fontSize: '13px', width: '100%', color: '#081c36' }}
            />
          </div>

          <select
            value={courseFilter}
            onChange={(e) => handleCourseFilterChange(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', color: '#081c36', outline: 'none' }}
          >
            <option value="">Tất cả khóa học ({courses.length})</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                [{c.code}] {c.name}
              </option>
            ))}
          </select>

          <select
            value={classroomFilter}
            onChange={(e) => setClassroomFilter(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', color: '#081c36', outline: 'none' }}
          >
            <option value="">Tất cả phòng học</option>
            {classrooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.code} - {room.name}
              </option>
            ))}
          </select>

          {isAdmin && (
            <select
              value={lecturerFilter}
              onChange={(e) => setLecturerFilter(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', color: '#081c36', outline: 'none' }}
            >
              <option value="">Tất cả giảng viên</option>
              {lecturers.map((lec) => (
                <option key={lec.id} value={lec.id}>
                  {lec.full_name || lec.username} ({lec.username})
                </option>
              ))}
            </select>
          )}

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#475569', cursor: 'pointer', userSelect: 'none' }}>
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
            />
            Hiện lịch tạm ngưng
          </label>
        </div>

        {/* Chuyển đổi View: Lưới tuần / Danh sách */}
        <div style={{ display: 'inline-flex', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: '10px', gap: '4px' }}>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            style={{
              backgroundColor: viewMode === 'grid' ? '#ffffff' : 'transparent',
              color: viewMode === 'grid' ? '#0068ff' : '#64748b',
              border: 'none',
              borderRadius: '8px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: '600',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
              boxShadow: viewMode === 'grid' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            <LayoutGrid size={14} /> Lưới tuần
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            style={{
              backgroundColor: viewMode === 'list' ? '#ffffff' : 'transparent',
              color: viewMode === 'list' ? '#0068ff' : '#64748b',
              border: 'none',
              borderRadius: '8px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: '600',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
              boxShadow: viewMode === 'list' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            <List size={14} /> Danh sách
          </button>
        </div>
      </div>

      {/* 5. NỘI DUNG CHÍNH: LƯỚI TUẦN HOẶC BẢNG DANH SÁCH */}
      {loading && schedules.length === 0 ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '56px 0', color: '#0068ff', gap: '10px' }}>
          <Loader2 size={24} className="animate-spin" />
          <span style={{ fontSize: '14px', color: '#7589a3' }}>Đang tải thời khóa biểu...</span>
        </div>
      ) : viewMode === 'grid' ? (
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '16px', overflowX: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(175px, 1fr))', gap: '12px', minWidth: '1240px' }}>
            {DAYS_OF_WEEK.map((day) => {
              const isToday = todayMeta?.day_of_week === day.value;
              const items = schedulesByDay[day.value] || [];

              return (
                <div
                  key={day.value}
                  style={{
                    backgroundColor: isToday ? '#f5f9ff' : '#f8fafc',
                    border: isToday ? '1.5px solid #93c5fd' : '1px solid #e2e8f0',
                    borderRadius: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    minHeight: '360px',
                  }}
                >
                  {/* Header cột Thứ */}
                  <div
                    style={{
                      padding: '10px 12px',
                      borderBottom: isToday ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
                      backgroundColor: isToday ? '#0068ff' : '#ffffff',
                      color: isToday ? '#ffffff' : '#081c36',
                      borderTopLeftRadius: '13px',
                      borderTopRightRadius: '13px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: '700' }}>{day.label}</span>
                      {isToday && (
                        <span style={{ fontSize: '10px', fontWeight: '700', backgroundColor: 'rgba(255,255,255,0.22)', padding: '2px 6px', borderRadius: '6px' }}>
                          Hôm nay
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenCreate(day.value)}
                      title={`Thêm lịch vào ${day.label}`}
                      style={{
                        border: 'none',
                        backgroundColor: isToday ? 'rgba(255,255,255,0.2)' : '#eff6ff',
                        color: isToday ? '#ffffff' : '#0068ff',
                        width: '24px',
                        height: '24px',
                        borderRadius: '7px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  {/* Danh sách ca học trong ngày */}
                  <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1 }}>
                    {items.length === 0 ? (
                      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: '11px', color: '#94a3b8', padding: '16px 6px' }}>
                        Trống lịch
                      </div>
                    ) : (
                      items.map((sched) => {
                        const palette = getCoursePalette(sched.course_id);
                        const manageable = canManageSchedule(sched);
                        const isLive = Boolean(sched.active_session_id);

                        return (
                          <div
                            key={sched.id}
                            style={{
                              backgroundColor: sched.is_active ? '#ffffff' : '#f1f5f9',
                              border: `1px solid ${sched.is_active ? palette.border : '#cbd5e1'}`,
                              borderLeft: `4px solid ${sched.is_active ? palette.accent : '#94a3b8'}`,
                              borderRadius: '10px',
                              padding: '10px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '6px',
                              opacity: sched.is_active ? 1 : 0.72,
                              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                            }}
                          >
                            {/* Thời gian & Tiết */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                              <span style={{ fontSize: '11px', fontWeight: '700', color: palette.accent, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <Clock size={11} /> {sched.start_time} - {sched.end_time}
                              </span>
                              {sched.start_period && sched.end_period && (
                                <span style={{ fontSize: '10px', fontWeight: '600', backgroundColor: palette.badgeBg, color: palette.accent, padding: '1px 6px', borderRadius: '5px' }}>
                                  T{sched.start_period}-{sched.end_period}
                                </span>
                              )}
                            </div>

                            {/* Tên môn học */}
                            <div>
                              <span style={{ fontSize: '10px', fontWeight: '700', color: '#475569' }}>{sched.course_code}</span>
                              <div style={{ fontSize: '12px', fontWeight: '700', color: '#081c36', lineHeight: 1.3 }}>
                                {sched.course_name}
                              </div>
                            </div>

                            {/* Phòng học & Giảng viên */}
                            <div style={{ fontSize: '11px', color: '#475569', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <Building2 size={11} style={{ color: '#059669', flexShrink: 0 }} />
                                {sched.classroom_code ? `${sched.classroom_code}${sched.classroom_building ? ` · ${sched.classroom_building}` : ''}` : 'Chưa gán phòng'}
                              </span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <GraduationCap size={11} style={{ color: '#64748b', flexShrink: 0 }} />
                                {sched.lecturer_full_name || sched.lecturer_username || 'Chưa phân công'}
                              </span>
                            </div>

                            {(sched.effective_from || sched.effective_to) && (
                              <div style={{ fontSize: '10px', color: '#64748b' }}>
                                Hiệu lực: {sched.effective_from ? formatDateVi(sched.effective_from) : '...'} → {sched.effective_to ? formatDateVi(sched.effective_to) : '...'}
                              </div>
                            )}

                            {sched.note && (
                              <div style={{ fontSize: '10px', color: '#64748b', fontStyle: 'italic', backgroundColor: '#f8fafc', padding: '4px 6px', borderRadius: '6px' }}>
                                {sched.note}
                              </div>
                            )}

                            {!sched.is_active && (
                              <span style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', backgroundColor: '#e2e8f0', padding: '2px 6px', borderRadius: '5px', alignSelf: 'flex-start' }}>
                                Tạm ngưng
                              </span>
                            )}

                            {/* Action strip */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '6px', marginTop: '2px' }}>
                              <button
                                type="button"
                                onClick={() => handleOpenProjector(sched)}
                                title="Mở Máy chiếu QR cho lớp này"
                                style={{
                                  border: 'none',
                                  backgroundColor: isLive ? '#dcfce7' : '#eff6ff',
                                  color: isLive ? '#15803d' : '#0068ff',
                                  fontSize: '10px',
                                  fontWeight: '700',
                                  padding: '4px 7px',
                                  borderRadius: '6px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  cursor: 'pointer',
                                }}
                              >
                                <QrCode size={11} /> {isLive ? 'Đang mở QR' : 'Mở QR'}
                              </button>

                              {manageable && (
                                <div style={{ display: 'inline-flex', gap: '4px' }}>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(sched)}
                                    title="Chỉnh sửa lịch học"
                                    style={{ border: 'none', backgroundColor: '#f1f5f9', color: '#334155', padding: '4px 6px', borderRadius: '6px', cursor: 'pointer' }}
                                  >
                                    <Edit3 size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSchedule(sched)}
                                    title="Xóa lịch học"
                                    style={{ border: 'none', backgroundColor: '#fef2f2', color: '#ef4444', padding: '4px 6px', borderRadius: '6px', cursor: 'pointer' }}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* LIST VIEW */
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', overflow: 'hidden' }}>
          {filteredSchedules.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 16px', color: '#7589a3', fontSize: '13px' }}>
              <BookOpen size={36} style={{ margin: '0 auto 10px auto', color: '#cbd5e1' }} />
              Không tìm thấy lịch học nào phù hợp bộ lọc hiện tại.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e1e4e8', color: '#081c36', fontWeight: '700' }}>
                    <th style={{ padding: '12px 16px' }}>Thứ</th>
                    <th style={{ padding: '12px 16px' }}>Khung giờ & Tiết</th>
                    <th style={{ padding: '12px 16px' }}>Khóa học</th>
                    <th style={{ padding: '12px 16px' }}>Phòng học & Wi-Fi</th>
                    <th style={{ padding: '12px 16px' }}>Giảng viên</th>
                    <th style={{ padding: '12px 16px' }}>Hiệu lực</th>
                    <th style={{ padding: '12px 16px' }}>Trạng thái</th>
                    <th style={{ padding: '12px 16px', textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSchedules.map((sched) => {
                    const manageable = canManageSchedule(sched);
                    const isLive = Boolean(sched.active_session_id);
                    return (
                      <tr key={sched.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '12px 16px', fontWeight: '700', color: '#0068ff' }}>
                          {DAY_LABEL_MAP[sched.day_of_week] || `Thứ ${sched.day_of_week}`}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: '700', color: '#081c36' }}>
                            {sched.start_time} - {sched.end_time}
                          </div>
                          {sched.start_period && sched.end_period && (
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              Tiết {sched.start_period} - {sched.end_period}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ fontSize: '11px', fontWeight: '700', backgroundColor: '#eff6ff', color: '#0068ff', padding: '2px 7px', borderRadius: '6px' }}>
                            {sched.course_code}
                          </span>
                          <div style={{ fontWeight: '600', color: '#081c36', marginTop: '4px' }}>{sched.course_name}</div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {sched.classroom_code ? (
                            <>
                              <div style={{ fontWeight: '600', color: '#081c36' }}>
                                {sched.classroom_code} - {sched.classroom_name}
                              </div>
                              <div style={{ fontSize: '11px', color: '#059669' }}>
                                {sched.classroom_building || 'Cơ sở chính'} • {sched.classroom_wifi_name || sched.classroom_ip_range || '0.0.0.0/0'}
                              </div>
                            </>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '12px' }}>Chưa gán phòng</span>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px', color: '#334155' }}>
                          {sched.lecturer_full_name || sched.lecturer_username || 'Chưa phân công'}
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: '12px', color: '#64748b' }}>
                          {sched.effective_from || sched.effective_to
                            ? `${sched.effective_from ? formatDateVi(sched.effective_from) : '...'} → ${sched.effective_to ? formatDateVi(sched.effective_to) : '...'}`
                            : 'Cả học kỳ'}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {isLive ? (
                            <span style={{ fontSize: '11px', fontWeight: '700', backgroundColor: '#dcfce7', color: '#15803d', padding: '3px 8px', borderRadius: '999px' }}>
                              Đang mở QR (B.{sched.active_session_number})
                            </span>
                          ) : sched.is_active ? (
                            <span style={{ fontSize: '11px', fontWeight: '600', backgroundColor: '#eff6ff', color: '#0068ff', padding: '3px 8px', borderRadius: '999px' }}>
                              Hoạt động
                            </span>
                          ) : (
                            <span style={{ fontSize: '11px', fontWeight: '600', backgroundColor: '#f1f5f9', color: '#64748b', padding: '3px 8px', borderRadius: '999px' }}>
                              Tạm ngưng
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleOpenProjector(sched)}
                              style={{ border: '1px solid #bfdbfe', backgroundColor: '#eff6ff', color: '#0068ff', borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                              <QrCode size={13} /> QR
                            </button>
                            {manageable && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(sched)}
                                  style={{ border: '1px solid #e2e8f0', backgroundColor: '#ffffff', color: '#334155', borderRadius: '8px', padding: '6px 8px', cursor: 'pointer' }}
                                  title="Chỉnh sửa"
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSchedule(sched)}
                                  style={{ border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#ef4444', borderRadius: '8px', padding: '6px 8px', cursor: 'pointer' }}
                                  title="Xóa"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 6. MODAL TẠO / SỬA LỊCH HỌC KÈM KIỂM TRA XUNG ĐỘT TỰ ĐỘNG */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '20px', padding: '24px', width: '100%', maxWidth: '580px', maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#081c36', margin: 0 }}>
                  {editingSchedule ? 'Cập nhật Lịch học' : 'Thêm Lịch học vào Thời khóa biểu'}
                </h3>
                <p style={{ fontSize: '12px', color: '#7589a3', margin: '3px 0 0 0' }}>
                  Hệ thống tự động kiểm tra trùng phòng học và trùng lịch giảng viên theo thời gian thực.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                style={{ border: 'none', backgroundColor: '#f1f5f9', color: '#475569', borderRadius: '10px', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 14px', borderRadius: '10px', fontSize: '12px', marginBottom: '14px', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitModal} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Môn học */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                  Lớp học phần <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <select
                  value={formCourseId}
                  onChange={(e) => handleModalCourseChange(e.target.value)}
                  required
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                >
                  <option value="">-- Chọn lớp học phần --</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.code}] {c.name} {c.lecturer_username ? `(${c.lecturer_full_name || c.lecturer_username})` : '(Chưa gán GV)'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Phòng học & Thứ */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Phòng học / Giảng đường
                  </label>
                  <select
                    value={formClassroomId}
                    onChange={(e) => setFormClassroomId(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  >
                    <option value="">-- Không gán phòng cố định --</option>
                    {classrooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.code} - {room.name} ({room.capacity} chỗ)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Thứ trong tuần <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <select
                    value={formDayOfWeek}
                    onChange={(e) => setFormDayOfWeek(e.target.value)}
                    required
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Preset chọn nhanh Ca học */}
              <div>
                <span style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: '#64748b', marginBottom: '6px' }}>
                  Chọn nhanh Ca học chuẩn:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {SHIFT_PRESETS.map((preset) => {
                    const selected = formStartTime === preset.startTime && formEndTime === preset.endTime;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applyShiftPreset(preset)}
                        style={{
                          border: selected ? '1px solid #0068ff' : '1px solid #e2e8f0',
                          backgroundColor: selected ? '#eff6ff' : '#f8fafc',
                          color: selected ? '#0068ff' : '#475569',
                          borderRadius: '8px',
                          padding: '5px 9px',
                          fontSize: '11px',
                          fontWeight: '600',
                          cursor: 'pointer',
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Giờ bắt đầu - Giờ kết thúc & Tiết */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 0.7fr 0.7fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Giờ bắt đầu <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    required
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Giờ kết thúc <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    required
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Từ tiết
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="16"
                    value={formStartPeriod}
                    onChange={(e) => setFormStartPeriod(e.target.value)}
                    placeholder="1"
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Đến tiết
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="16"
                    value={formEndPeriod}
                    onChange={(e) => setFormEndPeriod(e.target.value)}
                    placeholder="3"
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>
              </div>

              {/* Thời gian hiệu lực (Tùy chọn) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Áp dụng từ ngày (tùy chọn)
                  </label>
                  <input
                    type="date"
                    value={formEffectiveFrom}
                    onChange={(e) => setFormEffectiveFrom(e.target.value)}
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Đến ngày (tùy chọn)
                  </label>
                  <input
                    type="date"
                    value={formEffectiveTo}
                    onChange={(e) => setFormEffectiveTo(e.target.value)}
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>
              </div>

              {/* Ghi chú */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                  Ghi chú thêm
                </label>
                <input
                  type="text"
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  maxLength={500}
                  placeholder="Ví dụ: Buổi thực hành tại phòng máy, mang theo laptop..."
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                />
              </div>

              {editingSchedule && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formIsActive}
                    onChange={(e) => setFormIsActive(e.target.checked)}
                  />
                  Lịch học này đang hoạt động
                </label>
              )}

              {/* Hộp Kết quả Kiểm tra Xung đột Tự động */}
              {checkingConflict ? (
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Loader2 size={14} className="animate-spin" /> Đang kiểm tra trùng phòng học và trùng lịch giảng viên...
                </div>
              ) : conflictResult?.has_conflict ? (
                <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '12px', fontSize: '12px', color: '#b91c1c' }}>
                  <div style={{ fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                    <AlertTriangle size={15} /> Phát hiện {conflictResult.conflicts.length} xung đột lịch học!
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {conflictResult.conflicts.map((cf, i) => (
                      <li key={i}>{cf.message}</li>
                    ))}
                  </ul>
                </div>
              ) : conflictResult && !conflictResult.skipped ? (
                <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', color: '#047857', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={15} /> Hợp lệ — Không có xung đột phòng học hay lịch giảng viên.
                </div>
              ) : null}

              {/* Nút Submit */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px', borderTop: '1px solid #f1f5f9', paddingTop: '14px' }}>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  style={{ border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', borderRadius: '10px', padding: '9px 16px', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting || Boolean(conflictResult?.has_conflict)}
                  style={{
                    border: 'none',
                    backgroundColor: conflictResult?.has_conflict ? '#94a3b8' : '#0068ff',
                    color: '#ffffff',
                    borderRadius: '10px',
                    padding: '9px 20px',
                    fontSize: '13px',
                    fontWeight: '600',
                    cursor: submitting || conflictResult?.has_conflict ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {submitting ? <Loader2 size={15} className="animate-spin" /> : null}
                  {editingSchedule ? 'Lưu thay đổi' : 'Lưu lịch học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Timetable;
