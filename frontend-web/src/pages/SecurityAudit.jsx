import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wifi,
  MapPin,
  FileEdit,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  Lock,
  Unlock,
  ExternalLink,
  Activity,
  Users,
  Building2,
  QrCode,
  Info,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useSemester } from '../context/semesterContextValue';

const EVENT_TYPE_META = {
  DEVICE_MISMATCH: {
    label: 'Thiết bị lạ (Quét hộ)',
    bg: '#f3e8ff',
    color: '#7e22ce',
    border: '#d8b4fe',
  },
  INVALID_IP: {
    label: 'Sai mạng Wi-Fi (4G)',
    bg: '#fff7ed',
    color: '#c2410c',
    border: '#fed7aa',
  },
  OUT_OF_GPS_RANGE: {
    label: 'Ngoài bán kính GPS',
    bg: '#fef2f2',
    color: '#dc2626',
    border: '#fecaca',
  },
  EXPIRED_QR: {
    label: 'QR hết hạn / Không hợp lệ',
    bg: '#fffbeb',
    color: '#b45309',
    border: '#fde68a',
  },
  LOCKED_ACCOUNT_ATTEMPT: {
    label: 'TK bị khóa cố quét',
    bg: '#fef2f2',
    color: '#991b1b',
    border: '#fca5a5',
  },
  NOT_ENROLLED_ATTEMPT: {
    label: 'Ngoài danh sách lớp',
    bg: '#f1f5f9',
    color: '#475569',
    border: '#cbd5e1',
  },
  DEVICE_UNBIND: {
    label: 'Gỡ liên kết thiết bị',
    bg: '#eff6ff',
    color: '#1d4ed8',
    border: '#bfdbfe',
  },
  ACCOUNT_LOCK_TOGGLE: {
    label: 'Khóa / Mở khóa TK',
    bg: '#eff6ff',
    color: '#0369a1',
    border: '#bae6fd',
  },
};

const SEVERITY_META = {
  HIGH: { label: 'Nghiêm trọng', bg: '#fee2e2', color: '#b91c1c' },
  MEDIUM: { label: 'Cảnh báo', bg: '#fef3c7', color: '#b45309' },
  LOW: { label: 'Thấp', bg: '#f1f5f9', color: '#475569' },
  INFO: { label: 'Thông tin', bg: '#e0f2fe', color: '#0369a1' },
};

const ATTENDANCE_STATUS_META = {
  PRESENT: { label: 'Có mặt', bg: '#ecfdf5', color: '#059669' },
  LATE: { label: 'Đi muộn', bg: '#fffbeb', color: '#d97706' },
  EXCUSED: { label: 'Có phép', bg: '#eff6ff', color: '#0068ff' },
  INVALID_LOCATION: { label: 'Sai vị trí/IP', bg: '#fef2f2', color: '#dc2626' },
  ABSENT: { label: 'Vắng mặt', bg: '#f1f5f9', color: '#64748b' },
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

function SecurityAudit() {
  let currentUser = null;
  try {
    const userString = localStorage.getItem('user');
    currentUser = userString ? JSON.parse(userString) : null;
  } catch (err) {
    console.error('Lỗi đọc user từ localStorage:', err);
  }
  const isAdmin = (currentUser?.role || '').toUpperCase() === 'ADMIN';
  const { selectedSemesterId } = useSemester();

  // Bộ lọc chung
  const [daysFilter, setDaysFilter] = useState('14');
  const [courseFilter, setCourseFilter] = useState('');
  const [courses, setCourses] = useState([]);

  // Tabs: 'security' | 'audit' | 'posture'
  const [activeTab, setActiveTab] = useState('security');

  // Dữ liệu tổng quan
  const [overview, setOverview] = useState({
    summary: {},
    dailyTrend: [],
    topFlaggedStudents: [],
  });
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Dữ liệu Tab 1: Security Logs
  const [securityLogs, setSecurityLogs] = useState([]);
  const [securityTotal, setSecurityTotal] = useState(0);
  const [loadingSecurityLogs, setLoadingSecurityLogs] = useState(false);
  const [eventTypeFilter, setEventTypeFilter] = useState('ALL');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [securitySearch, setSecuritySearch] = useState('');

  // Dữ liệu Tab 2: Global Audit Logs
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');

  const [error, setError] = useState('');
  const [togglingUserId, setTogglingUserId] = useState(null);

  // Tải danh sách môn học cho dropdown lọc theo học kỳ
  const fetchCourses = useCallback(async () => {
    try {
      const semQuery =
        selectedSemesterId && selectedSemesterId !== 'ALL'
          ? `?semester_id=${encodeURIComponent(selectedSemesterId)}`
          : '';
      const res = await axiosClient.get(`/courses${semQuery}`);
      const list = res.data?.courses || res.courses || [];
      const validList = Array.isArray(list) ? list : [];
      setCourses(validList);
      setCourseFilter((prev) => (prev && !validList.some((c) => String(c.id) === String(prev)) ? '' : prev));
    } catch (err) {
      console.warn('Lỗi tải danh sách môn học:', err);
    }
  }, [selectedSemesterId]);

  // Tải thống kê tổng quan
  const fetchOverview = useCallback(async () => {
    setLoadingOverview(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (daysFilter !== 'ALL') params.set('days', daysFilter);
      if (courseFilter) params.set('courseId', courseFilter);
      if (selectedSemesterId && selectedSemesterId !== 'ALL') params.set('semesterId', selectedSemesterId);

      const res = await axiosClient.get(`/security/overview?${params.toString()}`);
      const data = res.data || res;
      setOverview({
        summary: data.summary || {},
        dailyTrend: Array.isArray(data.dailyTrend) ? data.dailyTrend : [],
        topFlaggedStudents: Array.isArray(data.topFlaggedStudents) ? data.topFlaggedStudents : [],
      });
    } catch (err) {
      console.error('Lỗi tải tổng quan bảo mật:', err);
      setError(err.response?.data?.message || 'Không thể tải dữ liệu giám sát bảo mật.');
    } finally {
      setLoadingOverview(false);
    }
  }, [daysFilter, courseFilter, selectedSemesterId]);

  // Tải danh sách Security Logs
  const fetchSecurityLogs = useCallback(async () => {
    setLoadingSecurityLogs(true);
    try {
      const params = new URLSearchParams();
      if (daysFilter !== 'ALL') params.set('days', daysFilter);
      if (courseFilter) params.set('courseId', courseFilter);
      if (selectedSemesterId && selectedSemesterId !== 'ALL') params.set('semesterId', selectedSemesterId);
      if (eventTypeFilter !== 'ALL') params.set('eventType', eventTypeFilter);
      if (severityFilter !== 'ALL') params.set('severity', severityFilter);
      if (securitySearch.trim()) params.set('search', securitySearch.trim());
      params.set('limit', '60');

      const res = await axiosClient.get(`/security/logs?${params.toString()}`);
      const data = res.data || res;
      setSecurityLogs(Array.isArray(data.logs) ? data.logs : []);
      setSecurityTotal(data.total || 0);
    } catch (err) {
      console.error('Lỗi tải nhật ký bảo mật:', err);
    } finally {
      setLoadingSecurityLogs(false);
    }
  }, [daysFilter, courseFilter, selectedSemesterId, eventTypeFilter, severityFilter, securitySearch]);

  // Tải danh sách Global Audit Logs
  const fetchAuditLogs = useCallback(async () => {
    setLoadingAuditLogs(true);
    try {
      const params = new URLSearchParams();
      if (daysFilter !== 'ALL') params.set('days', daysFilter);
      if (courseFilter) params.set('courseId', courseFilter);
      if (selectedSemesterId && selectedSemesterId !== 'ALL') params.set('semesterId', selectedSemesterId);
      if (auditSearch.trim()) params.set('search', auditSearch.trim());
      params.set('limit', '60');

      const res = await axiosClient.get(`/security/audit-logs?${params.toString()}`);
      const data = res.data || res;
      setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
      setAuditTotal(data.total || 0);
    } catch (err) {
      console.error('Lỗi tải nhật ký chỉnh sửa điểm danh:', err);
    } finally {
      setLoadingAuditLogs(false);
    }
  }, [daysFilter, courseFilter, selectedSemesterId, auditSearch]);

  // Khởi tạo dữ liệu
  useEffect(() => {
    let isMounted = true;
    const init = async () => {
      await Promise.resolve();
      if (isMounted) {
        await fetchCourses();
      }
    };
    init();
    return () => {
      isMounted = false;
    };
  }, [fetchCourses]);

  useEffect(() => {
    let isMounted = true;
    const loadAll = async () => {
      await Promise.resolve();
      if (!isMounted) return;
      await Promise.all([fetchOverview(), fetchSecurityLogs(), fetchAuditLogs()]);
    };
    loadAll();
    return () => {
      isMounted = false;
    };
  }, [fetchOverview, fetchSecurityLogs, fetchAuditLogs]);

  // Khóa / Mở khóa nhanh tài khoản nghi vấn (Chỉ Admin)
  const handleToggleLockStudent = async (student) => {
    if (!isAdmin || !student?.user_id) return;
    const nextLock = !student.is_locked;
    const actionLabel = nextLock ? 'KHÓA' : 'MỞ KHÓA';
    if (!window.confirm(`Bạn có chắc muốn ${actionLabel} tài khoản "${student.username}" (${student.full_name || ''})?`)) {
      return;
    }

    setTogglingUserId(student.user_id);
    try {
      await axiosClient.patch(`/users/${student.user_id}/toggle-lock`, {
        isLocked: nextLock,
        is_locked: nextLock,
      });
      await Promise.all([fetchOverview(), fetchSecurityLogs()]);
    } catch (err) {
      alert(err.response?.data?.message || 'Không thể cập nhật trạng thái khóa tài khoản!');
    } finally {
      setTogglingUserId(null);
    }
  };

  const summary = overview.summary || {};
  const gpsAndIpCount = (summary.out_of_gps_count || 0) + (summary.invalid_ip_count || 0);

  // Tính giá trị lớn nhất cho biểu đồ cột xu hướng
  const maxDailyVal = Math.max(
    1,
    ...overview.dailyTrend.map((d) => Math.max(Number(d.fraud_count) || 0, Number(d.override_count) || 0))
  );

  return (
    <div style={{ padding: '24px', maxWidth: '1320px', margin: '0 auto' }}>
      {/* 1. Header & Bộ lọc thời gian / môn học */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#081c36', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ShieldAlert size={26} color="#dc2626" />
            Trung Tâm Giám Sát & Nhật Ký Bảo Mật
          </h1>
          <p style={{ fontSize: '14px', color: '#7589a3', marginTop: '4px', marginBottom: 0 }}>
            Theo dõi hành vi gian lận bị chặn (GPS, Wi-Fi IP, Thiết bị lạ, QR hết hạn) và nhật ký sửa điểm danh thủ công
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={daysFilter}
            onChange={(e) => setDaysFilter(e.target.value)}
            style={{
              padding: '9px 14px',
              borderRadius: '10px',
              border: '1px solid #e1e4e8',
              backgroundColor: '#ffffff',
              fontSize: '13px',
              fontWeight: '600',
              color: '#081c36',
              outline: 'none',
            }}
          >
            <option value="7">7 ngày gần nhất</option>
            <option value="14">14 ngày gần nhất</option>
            <option value="30">30 ngày gần nhất</option>
            <option value="ALL">Toàn thời gian</option>
          </select>

          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            style={{
              padding: '9px 14px',
              borderRadius: '10px',
              border: '1px solid #e1e4e8',
              backgroundColor: '#ffffff',
              fontSize: '13px',
              fontWeight: '500',
              color: '#081c36',
              outline: 'none',
              maxWidth: '240px',
            }}
          >
            <option value="">Tất cả lớp học phần</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} - {c.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => Promise.all([fetchOverview(), fetchSecurityLogs(), fetchAuditLogs()])}
            disabled={loadingOverview}
            style={{
              backgroundColor: '#0068ff',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              padding: '9px 14px',
              fontSize: '13px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={15} className={loadingOverview ? 'animate-spin' : ''} />
            Làm mới
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 16px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '12px',
            color: '#ef4444',
            fontSize: '14px',
            marginBottom: '20px',
          }}
        >
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* 2. KPI Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #fecaca', borderRadius: '16px', padding: '18px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '12px', backgroundColor: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ShieldAlert size={24} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#7589a3', fontWeight: '500' }}>Gian lận bị chặn</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#dc2626' }}>
              {summary.total_fraud_blocked ?? 0}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>Mức nghiêm trọng: {summary.high_severity_count ?? 0}</div>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e9d5ff', borderRadius: '16px', padding: '18px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '12px', backgroundColor: '#f3e8ff', color: '#7e22ce', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Smartphone size={24} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#7589a3', fontWeight: '500' }}>Nghi vấn Quét hộ (Thiết bị)</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#7e22ce' }}>
              {summary.device_mismatch_count ?? 0}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>Gỡ khóa bởi Admin: {summary.admin_actions_count ?? 0}</div>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #fde68a', borderRadius: '16px', padding: '18px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '12px', backgroundColor: '#fffbeb', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <MapPin size={24} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#7589a3', fontWeight: '500' }}>Vi phạm GPS & Wi-Fi IP</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#d97706' }}>{gpsAndIpCount}</div>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>
              GPS: {summary.out_of_gps_count ?? 0} • Sai IP: {summary.invalid_ip_count ?? 0}
            </div>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #bfdbfe', borderRadius: '16px', padding: '18px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '12px', backgroundColor: '#eff6ff', color: '#0068ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FileEdit size={24} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#7589a3', fontWeight: '500' }}>Sửa điểm danh thủ công</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#0068ff' }}>
              {summary.manual_override_count ?? 0}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>Có lý do & lưu Audit Log</div>
          </div>
        </div>
      </div>

      {/* 3. Biểu đồ Xu hướng & Top Sinh viên Nghi vấn */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          gap: '20px',
          marginBottom: '24px',
        }}
      >
        {/* Biểu đồ xu hướng theo ngày */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#081c36', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Activity size={17} color="#0068ff" /> Xu Hướng Giám Sát Theo Ngày
              </h3>
              <span style={{ fontSize: '11px', color: '#7589a3' }}>Số sự kiện chặn gian lận vs Sửa điểm danh thủ công</span>
            </div>

            <div style={{ display: 'flex', gap: '12px', fontSize: '11px', fontWeight: '600' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#dc2626' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#ef4444' }}></span>
                Gian lận
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#0068ff' }}>
                <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#3b82f6' }}></span>
                Sửa thủ công
              </span>
            </div>
          </div>

          {overview.dailyTrend.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8', fontSize: '13px' }}>
              Chưa có dữ liệu biểu đồ.
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '170px', paddingTop: '20px', overflowX: 'auto' }}>
              {overview.dailyTrend.map((d) => {
                const fCount = Number(d.fraud_count) || 0;
                const oCount = Number(d.override_count) || 0;
                const fHeight = fCount > 0 ? Math.max(8, Math.round((fCount / maxDailyVal) * 120)) : 2;
                const oHeight = oCount > 0 ? Math.max(8, Math.round((oCount / maxDailyVal) * 120)) : 2;

                return (
                  <div
                    key={d.date}
                    title={`Ngày ${d.label}: ${fCount} gian lận bị chặn, ${oCount} sửa thủ công`}
                    style={{
                      flex: '1 1 28px',
                      minWidth: '24px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: '126px' }}>
                      <div
                        style={{
                          width: '10px',
                          height: `${fHeight}px`,
                          backgroundColor: fCount > 0 ? '#ef4444' : '#f1f5f9',
                          borderRadius: '4px 4px 0 0',
                          transition: 'height 0.3s ease',
                        }}
                      />
                      <div
                        style={{
                          width: '10px',
                          height: `${oHeight}px`,
                          backgroundColor: oCount > 0 ? '#3b82f6' : '#f1f5f9',
                          borderRadius: '4px 4px 0 0',
                          transition: 'height 0.3s ease',
                        }}
                      />
                    </div>
                    <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '500' }}>{d.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Sinh viên Cần Lưu Ý */}
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#081c36', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Users size={17} color="#dc2626" /> Sinh Viên Cần Lưu Ý (Cảnh Báo Nhiều Lần)
              </h3>
              <span style={{ fontSize: '11px', color: '#7589a3' }}>Các tài khoản phát sinh nhiều lượt vi phạm điểm danh nhất</span>
            </div>
          </div>

          {overview.topFlaggedStudents.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 16px', color: '#059669', fontSize: '13px', backgroundColor: '#f0fdf4', borderRadius: '12px' }}>
              <ShieldCheck size={28} style={{ marginBottom: '6px' }} />
              <div style={{ fontWeight: '600' }}>Tuyệt vời! Chưa ghi nhận sinh viên vi phạm nào trong khoảng thời gian này.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '190px', overflowY: 'auto' }}>
              {overview.topFlaggedStudents.map((st) => (
                <div
                  key={st.user_id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '12px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #f1f5f9',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#081c36' }}>
                        {st.full_name || st.username}
                      </span>
                      <span style={{ fontSize: '11px', fontWeight: '600', color: '#0068ff' }}>
                        ({st.username})
                      </span>
                      {st.is_locked && (
                        <span style={{ fontSize: '10px', fontWeight: '700', backgroundColor: '#fef2f2', color: '#dc2626', padding: '1px 6px', borderRadius: '6px', border: '1px solid #fecaca' }}>
                          Đã khóa
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '4px' }}>
                      {(st.event_types || []).map((et) => {
                        const meta = EVENT_TYPE_META[et] || { label: et, bg: '#f1f5f9', color: '#475569' };
                        return (
                          <span
                            key={et}
                            style={{
                              fontSize: '10px',
                              fontWeight: '600',
                              backgroundColor: meta.bg,
                              color: meta.color,
                              padding: '1px 6px',
                              borderRadius: '5px',
                            }}
                          >
                            {meta.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    <span
                      style={{
                        backgroundColor: '#fee2e2',
                        color: '#b91c1c',
                        fontWeight: '700',
                        fontSize: '12px',
                        padding: '4px 9px',
                        borderRadius: '8px',
                      }}
                    >
                      {st.attempt_count} lần
                    </span>

                    {isAdmin && (
                      <button
                        type="button"
                        disabled={togglingUserId === st.user_id}
                        onClick={() => handleToggleLockStudent(st)}
                        title={st.is_locked ? 'Mở khóa tài khoản' : 'Khóa tạm thời tài khoản nghi vấn'}
                        style={{
                          backgroundColor: st.is_locked ? '#ecfdf5' : '#fef2f2',
                          color: st.is_locked ? '#059669' : '#dc2626',
                          border: `1px solid ${st.is_locked ? '#a7f3d0' : '#fecaca'}`,
                          borderRadius: '8px',
                          padding: '5px 8px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11px',
                          fontWeight: '600',
                        }}
                      >
                        {st.is_locked ? <Unlock size={12} /> : <Lock size={12} />}
                        {st.is_locked ? 'Mở' : 'Khóa'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4. Tabs Nhật Ký Chi Tiết */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
        {/* Thanh chuyển Tab */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', borderBottom: '1px solid #e1e4e8', paddingBottom: '14px', marginBottom: '16px' }}>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            style={{
              backgroundColor: activeTab === 'security' ? '#fef2f2' : '#f8fafc',
              color: activeTab === 'security' ? '#dc2626' : '#475569',
              border: activeTab === 'security' ? '1px solid #fecaca' : '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '9px 16px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <ShieldAlert size={16} />
            Nhật ký Chặn Gian lận & Bảo mật ({securityTotal})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            style={{
              backgroundColor: activeTab === 'audit' ? '#eff6ff' : '#f8fafc',
              color: activeTab === 'audit' ? '#0068ff' : '#475569',
              border: activeTab === 'audit' ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '9px 16px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <FileEdit size={16} />
            Nhật ký Sửa Điểm danh Thủ công ({auditTotal})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('posture')}
            style={{
              backgroundColor: activeTab === 'posture' ? '#ecfdf5' : '#f8fafc',
              color: activeTab === 'posture' ? '#059669' : '#475569',
              border: activeTab === 'posture' ? '1px solid #a7f3d0' : '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '9px 16px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <ShieldCheck size={16} />
            Trạng thái 4 Lớp Bảo vệ
          </button>
        </div>

        {/* TAB 1: NHẬT KÝ CHẶN GIAN LẬN & BẢO MẬT */}
        {activeTab === 'security' && (
          <div>
            {/* Bộ lọc Tab 1 */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
              <div style={{ flex: '1 1 260px', display: 'flex', alignItems: 'center', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 12px' }}>
                <Search size={16} color="#64748b" style={{ marginRight: '8px' }} />
                <input
                  type="text"
                  placeholder="Tìm theo MSSV, tên, mã môn, IP, Device ID hoặc nội dung..."
                  value={securitySearch}
                  onChange={(e) => setSecuritySearch(e.target.value)}
                  style={{ width: '100%', border: 'none', backgroundColor: 'transparent', outline: 'none', fontSize: '13px' }}
                />
              </div>

              <select
                value={eventTypeFilter}
                onChange={(e) => setEventTypeFilter(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', fontSize: '13px', outline: 'none' }}
              >
                <option value="ALL">Tất cả loại sự kiện</option>
                <option value="DEVICE_MISMATCH">Thiết bị lạ (Quét hộ)</option>
                <option value="INVALID_IP">Sai mạng Wi-Fi (4G)</option>
                <option value="OUT_OF_GPS_RANGE">Ngoài bán kính GPS</option>
                <option value="EXPIRED_QR">QR hết hạn / Sai token</option>
                <option value="LOCKED_ACCOUNT_ATTEMPT">TK bị khóa cố quét</option>
                <option value="NOT_ENROLLED_ATTEMPT">Ngoài danh sách lớp</option>
                <option value="DEVICE_UNBIND">Admin gỡ khóa thiết bị</option>
                <option value="ACCOUNT_LOCK_TOGGLE">Admin khóa / mở khóa TK</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                style={{ padding: '8px 12px', borderRadius: '10px', border: '1px solid #e2e8f0', backgroundColor: '#ffffff', fontSize: '13px', outline: 'none' }}
              >
                <option value="ALL">Tất cả mức độ</option>
                <option value="HIGH">Nghiêm trọng (HIGH)</option>
                <option value="MEDIUM">Cảnh báo (MEDIUM)</option>
                <option value="LOW">Thấp (LOW)</option>
                <option value="INFO">Thông tin (INFO)</option>
              </select>
            </div>

            {loadingSecurityLogs ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0', color: '#0068ff', gap: '8px' }}>
                <Loader2 size={20} className="animate-spin" />
                <span style={{ fontSize: '13px', color: '#7589a3' }}>Đang tải nhật ký bảo mật...</span>
              </div>
            ) : securityLogs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 16px', color: '#64748b', fontSize: '13px' }}>
                Chưa ghi nhận sự kiện bảo mật nào phù hợp với bộ lọc hiện tại.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#334155', fontWeight: '700' }}>
                      <th style={{ padding: '12px' }}>Thời gian</th>
                      <th style={{ padding: '12px' }}>Mức độ & Loại sự kiện</th>
                      <th style={{ padding: '12px' }}>Đối tượng (Sinh viên)</th>
                      <th style={{ padding: '12px' }}>Lớp / Buổi</th>
                      <th style={{ padding: '12px' }}>Thông số kỹ thuật</th>
                      <th style={{ padding: '12px' }}>Chi tiết sự kiện</th>
                    </tr>
                  </thead>
                  <tbody>
                    {securityLogs.map((log) => {
                      const evMeta = EVENT_TYPE_META[log.event_type] || {
                        label: log.event_type,
                        bg: '#f1f5f9',
                        color: '#475569',
                        border: '#cbd5e1',
                      };
                      const sevMeta = SEVERITY_META[log.severity] || SEVERITY_META.MEDIUM;

                      return (
                        <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9', verticalAlign: 'top' }}>
                          <td style={{ padding: '12px', color: '#64748b', whiteSpace: 'nowrap' }}>
                            {formatDateTime(log.created_at)}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                              <span
                                style={{
                                  fontSize: '10px',
                                  fontWeight: '700',
                                  backgroundColor: sevMeta.bg,
                                  color: sevMeta.color,
                                  padding: '2px 6px',
                                  borderRadius: '5px',
                                }}
                              >
                                {sevMeta.label}
                              </span>
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: '600',
                                  backgroundColor: evMeta.bg,
                                  color: evMeta.color,
                                  border: `1px solid ${evMeta.border}`,
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {evMeta.label}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: '12px' }}>
                            {log.user_username ? (
                              <div>
                                <div style={{ fontWeight: '700', color: '#081c36' }}>
                                  {log.user_full_name || log.user_username}
                                </div>
                                <div style={{ color: '#0068ff', fontWeight: '600', fontSize: '11px' }}>
                                  {log.user_username}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: '12px' }}>
                            {log.course_code ? (
                              <div>
                                <div style={{ fontWeight: '700', color: '#334155' }}>{log.course_code}</div>
                                <div style={{ color: '#64748b', fontSize: '11px' }}>
                                  {log.session_number ? `Buổi ${log.session_number}` : ''}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>Toàn hệ thống</span>
                            )}
                          </td>
                          <td style={{ padding: '12px', fontSize: '11px', color: '#475569' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                              {log.ip_address && (
                                <span>
                                  🌐 IP: <code style={{ backgroundColor: '#f1f5f9', padding: '1px 4px', borderRadius: '4px' }}>{log.ip_address}</code>
                                </span>
                              )}
                              {log.distance_meters !== null && log.distance_meters !== undefined && (
                                <span>
                                  📍 Cách: <strong>{Math.round(Number(log.distance_meters))}m</strong>
                                  {log.allowed_radius_meters ? ` / ${log.allowed_radius_meters}m` : ''}
                                </span>
                              )}
                              {log.latitude !== null && log.longitude !== null && (
                                <a
                                  href={`https://www.google.com/maps?q=${log.latitude},${log.longitude}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ color: '#0068ff', fontWeight: '600', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                                >
                                  Xem tọa độ quét <ExternalLink size={10} />
                                </a>
                              )}
                              {log.device_id && (
                                <span title={log.device_id}>
                                  📱 Thiết bị gửi: <code>{log.device_id.slice(0, 14)}...</code>
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '12px', color: '#334155', maxWidth: '280px', lineHeight: 1.4 }}>
                            {log.details}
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

        {/* TAB 2: NHẬT KÝ SỬA ĐIỂM DANH THỦ CÔNG */}
        {activeTab === 'audit' && (
          <div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
              <div style={{ flex: '1 1 280px', display: 'flex', alignItems: 'center', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px 12px' }}>
                <Search size={16} color="#64748b" style={{ marginRight: '8px' }} />
                <input
                  type="text"
                  placeholder="Tìm theo MSSV, tên sinh viên, người sửa, mã môn hoặc lý do..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  style={{ width: '100%', border: 'none', backgroundColor: 'transparent', outline: 'none', fontSize: '13px' }}
                />
              </div>
            </div>

            {loadingAuditLogs ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0', color: '#0068ff', gap: '8px' }}>
                <Loader2 size={20} className="animate-spin" />
                <span style={{ fontSize: '13px', color: '#7589a3' }}>Đang tải nhật ký chỉnh sửa điểm danh...</span>
              </div>
            ) : auditLogs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 16px', color: '#64748b', fontSize: '13px' }}>
                Chưa có lượt chỉnh sửa điểm danh thủ công nào trong khoảng thời gian đã chọn.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#334155', fontWeight: '700' }}>
                      <th style={{ padding: '12px' }}>Thời gian</th>
                      <th style={{ padding: '12px' }}>Lớp & Buổi học</th>
                      <th style={{ padding: '12px' }}>Sinh viên</th>
                      <th style={{ padding: '12px' }}>Thay đổi trạng thái</th>
                      <th style={{ padding: '12px' }}>Lý do bắt buộc</th>
                      <th style={{ padding: '12px' }}>Người thực hiện</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => {
                      const oldMeta = ATTENDANCE_STATUS_META[log.old_status] || { label: log.old_status, bg: '#f1f5f9', color: '#475569' };
                      const newMeta = ATTENDANCE_STATUS_META[log.new_status] || { label: log.new_status, bg: '#f1f5f9', color: '#475569' };

                      return (
                        <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '12px', color: '#64748b', whiteSpace: 'nowrap' }}>
                            {formatDateTime(log.created_at)}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <div style={{ fontWeight: '700', color: '#081c36' }}>{log.course_code}</div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>Buổi {log.session_number || 1}</div>
                          </td>
                          <td style={{ padding: '12px' }}>
                            <div style={{ fontWeight: '700', color: '#081c36' }}>{log.student_full_name || log.student_username}</div>
                            <div style={{ fontSize: '11px', color: '#0068ff', fontWeight: '600' }}>{log.student_username}</div>
                          </td>
                          <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                            <span style={{ backgroundColor: oldMeta.bg, color: oldMeta.color, padding: '2px 7px', borderRadius: '6px', fontSize: '11px', fontWeight: '600' }}>
                              {oldMeta.label}
                            </span>
                            <span style={{ margin: '0 6px', color: '#64748b', fontWeight: '700' }}>→</span>
                            <span style={{ backgroundColor: newMeta.bg, color: newMeta.color, padding: '2px 7px', borderRadius: '6px', fontSize: '11px', fontWeight: '600' }}>
                              {newMeta.label}
                            </span>
                          </td>
                          <td style={{ padding: '12px', color: '#334155', maxWidth: '280px' }}>{log.reason}</td>
                          <td style={{ padding: '12px' }}>
                            <div style={{ fontWeight: '600', color: '#081c36' }}>
                              {log.changed_by_full_name || log.changed_by_username}
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b' }}>
                              {log.changed_by_role === 'ADMIN' ? 'Quản trị viên' : 'Giảng viên'}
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

        {/* TAB 3: TỔNG QUAN 4 LỚP BẢO VỆ */}
        {activeTab === 'posture' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <QrCode size={20} color="#0068ff" />
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: '#081c36' }}>Lớp 1: Dynamic QR Code (10s)</h4>
              </div>
              <p style={{ fontSize: '12px', color: '#475569', lineHeight: 1.5, margin: '0 0 10px 0' }}>
                Xoay vòng token mỗi 10 giây qua Redis TTL & Socket.io, ngăn chặn gửi ảnh chụp màn hình ra ngoài lớp.
              </p>
              <div style={{ fontSize: '12px', fontWeight: '700', color: '#b45309' }}>
                Đã chặn {summary.expired_qr_count ?? 0} lượt dùng QR hết hạn / sai mã
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <MapPin size={20} color="#dc2626" />
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: '#081c36' }}>Lớp 2: PostGIS GPS Geolocation</h4>
              </div>
              <p style={{ fontSize: '12px', color: '#475569', lineHeight: 1.5, margin: '0 0 10px 0' }}>
                Tính khoảng cách đường chim bay chuẩn WGS 84 (`ST_DistanceSphere`) so với bán kính phòng học.
              </p>
              <div style={{ fontSize: '12px', fontWeight: '700', color: '#dc2626' }}>
                Đã chặn {summary.out_of_gps_count ?? 0} lượt đứng ngoài bán kính lớp
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <Wifi size={20} color="#c2410c" />
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: '#081c36' }}>Lớp 3: Wi-Fi IP CIDR Verification</h4>
              </div>
              <p style={{ fontSize: '12px', color: '#475569', lineHeight: 1.5, margin: '0 0 10px 0' }}>
                Kiểm tra IP sinh viên thuộc dải mạng Wi-Fi phòng học (`scanned_ip &lt;&lt;= ip_range`), chặn dùng 4G từ xa.
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#c2410c' }}>
                  Đã chặn {summary.invalid_ip_count ?? 0} lượt sai Wi-Fi
                </span>
                <Link to="/classrooms" style={{ fontSize: '11px', fontWeight: '600', color: '#0068ff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Building2 size={12} /> Cấu hình phòng học
                </Link>
              </div>
            </div>

            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <Smartphone size={20} color="#7e22ce" />
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: '#081c36' }}>Lớp 4: Device Binding Lock</h4>
              </div>
              <p style={{ fontSize: '12px', color: '#475569', lineHeight: 1.5, margin: '0 0 10px 0' }}>
                Khóa duy nhất 1 UUID thiết bị cho mỗi tài khoản sinh viên, chặn tuyệt đối chiêu trò cầm nhiều điện thoại quét hộ.
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#7e22ce' }}>
                  Đã chặn {summary.device_mismatch_count ?? 0} lượt máy lạ
                </span>
                {isAdmin && (
                  <Link to="/users" style={{ fontSize: '11px', fontWeight: '600', color: '#0068ff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Info size={12} /> Quản lý thiết bị
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default SecurityAudit;
