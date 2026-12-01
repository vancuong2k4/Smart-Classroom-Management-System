import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarRange,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  BookOpen,
  CalendarDays,
  ArrowRight,
  Sparkles,
  X,
  Star,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { useSemester } from '../context/semesterContextValue';

function formatDateVi(yyyyMmDd) {
  if (!yyyyMmDd) return 'Chưa đặt';
  const parts = String(yyyyMmDd).slice(0, 10).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : yyyyMmDd;
}

const SEMESTER_PRESETS = [
  { label: 'HK2 • 2026-2027', code: 'HK2_2026_2027', name: 'Học kỳ 2', year: '2026 - 2027', start: '2027-02-15', end: '2027-06-30' },
  { label: 'Hè • 2026-2027', code: 'HKHE_2026_2027', name: 'Học kỳ Hè', year: '2026 - 2027', start: '2027-07-05', end: '2027-08-25' },
  { label: 'HK1 • 2027-2028', code: 'HK1_2027_2028', name: 'Học kỳ 1', year: '2027 - 2028', start: '2027-09-01', end: '2028-01-31' },
  { label: 'HK1 • 2028-2029', code: 'HK1_2028_2029', name: 'Học kỳ 1', year: '2028 - 2029', start: '2028-09-01', end: '2029-01-31' },
];

function Semesters() {
  const navigate = useNavigate();
  const {
    semesters,
    currentSemester,
    selectedSemesterId,
    loadingSemesters,
    selectSemester,
    refreshSemesters,
  } = useSemester();

  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Modal Tạo / Chỉnh sửa Học kỳ
  const [showModal, setShowModal] = useState(false);
  const [editingSemester, setEditingSemester] = useState(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('Học kỳ 1');
  const [formAcademicYear, setFormAcademicYear] = useState('2027 - 2028');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formIsCurrent, setFormIsCurrent] = useState(false);
  const [formIsActive, setFormIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const handleOpenCreate = () => {
    setEditingSemester(null);
    setFormCode('HK2_2026_2027');
    setFormName('Học kỳ 2');
    setFormAcademicYear('2026 - 2027');
    setFormStartDate('2027-02-15');
    setFormEndDate('2027-06-30');
    setFormDescription('');
    setFormIsCurrent(false);
    setFormIsActive(true);
    setFormError('');
    setShowModal(true);
  };

  const handleOpenEdit = (sem) => {
    setEditingSemester(sem);
    setFormCode(sem.code || '');
    setFormName(sem.name || '');
    setFormAcademicYear(sem.academic_year || '');
    setFormStartDate(sem.start_date || '');
    setFormEndDate(sem.end_date || '');
    setFormDescription(sem.description || '');
    setFormIsCurrent(Boolean(sem.is_current));
    setFormIsActive(sem.is_active !== false);
    setFormError('');
    setShowModal(true);
  };

  const applyPreset = (preset) => {
    setFormCode(preset.code);
    setFormName(preset.name);
    setFormAcademicYear(preset.year);
    setFormStartDate(preset.start);
    setFormEndDate(preset.end);
  };

  const handleSubmitModal = async (e) => {
    e.preventDefault();
    setFormError('');

    if (formStartDate && formEndDate && formEndDate < formStartDate) {
      setFormError('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
      return;
    }

    const payload = {
      code: formCode.trim().toUpperCase(),
      name: formName.trim(),
      academic_year: formAcademicYear.trim(),
      start_date: formStartDate || null,
      end_date: formEndDate || null,
      description: formDescription.trim() || null,
      is_current: formIsCurrent,
      is_active: formIsCurrent ? true : formIsActive,
    };

    setSubmitting(true);
    try {
      let savedSem = null;
      if (editingSemester) {
        const res = await axiosClient.patch(`/semesters/${editingSemester.id}`, payload);
        savedSem = res.data?.semester || res.semester;
        setFeedback(`Đã cập nhật học kỳ "${payload.name} • ${payload.academic_year}".`);
      } else {
        const res = await axiosClient.post('/semesters', payload);
        savedSem = res.data?.semester || res.semester;
        setFeedback(`Đã tạo học kỳ mới "${payload.name} • ${payload.academic_year}".`);
      }
      setShowModal(false);
      await refreshSemesters(savedSem?.is_current ? savedSem.id : null);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Không thể lưu thông tin học kỳ.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetCurrent = useCallback(async (sem) => {
    if (!window.confirm(`Đặt "${sem.name} • ${sem.academic_year}" làm học kỳ đang hoạt động mặc định cho toàn hệ thống?`)) {
      return;
    }
    setBusyId(sem.id);
    setError('');
    try {
      await axiosClient.post(`/semesters/${sem.id}/set-current`);
      await refreshSemesters(sem.id);
      setFeedback(`Đã chuyển học kỳ mặc định sang ${sem.name} • ${sem.academic_year}.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể chuyển học kỳ hiện tại.');
    } finally {
      setBusyId(null);
    }
  }, [refreshSemesters]);

  const handleDelete = async (sem) => {
    if (!window.confirm(`Bạn chắc chắn muốn xóa học kỳ "${sem.name} • ${sem.academic_year}" (${sem.code})?`)) {
      return;
    }
    setBusyId(sem.id);
    setError('');
    try {
      await axiosClient.delete(`/semesters/${sem.id}`);
      const nextPreferred = String(selectedSemesterId) === String(sem.id) && currentSemester
        ? currentSemester.id
        : null;
      await refreshSemesters(nextPreferred);
      setFeedback(`Đã xóa học kỳ ${sem.code}.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể xóa học kỳ.');
    } finally {
      setBusyId(null);
    }
  };

  const handleInspectSemester = (sem) => {
    selectSemester(String(sem.id));
    navigate('/courses');
  };

  const activeCount = semesters.filter((s) => s.is_active).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: '700', color: '#081c36', margin: 0 }}>
            Quản Lý Học Kỳ & Niên Khóa
          </h1>
          <p style={{ fontSize: '13px', color: '#7589a3', margin: '4px 0 0 0' }}>
            Thiết lập học kỳ hiện tại của nhà trường và phân tách dữ liệu môn học, thời khóa biểu, điểm danh qua từng năm học.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => refreshSemesters()}
            disabled={loadingSemesters}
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
            <RefreshCw size={15} className={loadingSemesters ? 'animate-spin' : ''} /> Làm mới
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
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
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(0, 104, 255, 0.25)',
            }}
          >
            <Plus size={16} /> Tạo học kỳ mới
          </button>
        </div>
      </div>

      {/* ALERTS */}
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

      {/* SPOTLIGHT HỌC KỲ HIỆN TẠI */}
      {currentSemester && (
        <div style={{ background: 'linear-gradient(135deg, #0068ff 0%, #0047b3 100%)', color: '#ffffff', borderRadius: '18px', padding: '22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', boxShadow: '0 8px 24px rgba(0, 104, 255, 0.2)' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(255,255,255,0.18)', padding: '4px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', marginBottom: '8px' }}>
              <Sparkles size={12} /> HỌC KỲ ĐANG HOẠT ĐỘNG MẶC ĐỊNH
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0 }}>
              {currentSemester.name} • {currentSemester.academic_year}
            </h2>
            <p style={{ fontSize: '12px', color: '#dbeafe', margin: '6px 0 0 0' }}>
              Mã: <strong>{currentSemester.code}</strong> • Thời gian: <strong>{formatDateVi(currentSemester.start_date)}</strong> → <strong>{formatDateVi(currentSemester.end_date)}</strong> • Quy mô: <strong>{currentSemester.course_count || 0} lớp học phần</strong>, <strong>{currentSemester.schedule_count || 0} ca học/tuần</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleInspectSemester(currentSemester)}
            style={{
              backgroundColor: '#ffffff',
              color: '#0068ff',
              border: 'none',
              borderRadius: '10px',
              padding: '10px 16px',
              fontSize: '13px',
              fontWeight: '700',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
            }}
          >
            Xem danh sách lớp kỳ này <ArrowRight size={15} />
          </button>
        </div>
      )}

      {/* KPI STRIP */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px' }}>
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', color: '#7589a3', fontWeight: '600' }}>Tổng số học kỳ</span>
            <CalendarRange size={18} style={{ color: '#0068ff' }} />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '800', color: '#081c36' }}>{semesters.length}</div>
          <div style={{ fontSize: '11px', color: '#7589a3', marginTop: '4px' }}>{activeCount} học kỳ đang kích hoạt</div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', color: '#7589a3', fontWeight: '600' }}>Lớp ở kỳ hiện tại</span>
            <BookOpen size={18} style={{ color: '#059669' }} />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '800', color: '#059669' }}>{currentSemester?.course_count || 0}</div>
          <div style={{ fontSize: '11px', color: '#7589a3', marginTop: '4px' }}>Môn mới tự động gắn vào kỳ hiện tại</div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', color: '#7589a3', fontWeight: '600' }}>Ca học kỳ hiện tại</span>
            <CalendarDays size={18} style={{ color: '#7c3aed' }} />
          </div>
          <div style={{ fontSize: '26px', fontWeight: '800', color: '#081c36' }}>{currentSemester?.schedule_count || 0}</div>
          <div style={{ fontSize: '11px', color: '#7589a3', marginTop: '4px' }}>Xếp lịch độc lập giữa các học kỳ</div>
        </div>
      </div>

      {/* BẢNG DANH SÁCH HỌC KỲ */}
      <div style={{ backgroundColor: '#ffffff', border: '1px solid #e1e4e8', borderRadius: '16px', overflow: 'hidden' }}>
        {loadingSemesters && semesters.length === 0 ? (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '48px 0', color: '#0068ff', gap: '10px' }}>
            <Loader2 size={22} className="animate-spin" />
            <span style={{ fontSize: '13px', color: '#7589a3' }}>Đang tải danh sách học kỳ...</span>
          </div>
        ) : semesters.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 16px', color: '#7589a3', fontSize: '13px' }}>
            Chưa có học kỳ nào. Nhấn &quot;Tạo học kỳ mới&quot; để khởi tạo.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e1e4e8', color: '#081c36', fontWeight: '700' }}>
                  <th style={{ padding: '12px 16px' }}>Mã học kỳ</th>
                  <th style={{ padding: '12px 16px' }}>Học kỳ & Niên khóa</th>
                  <th style={{ padding: '12px 16px' }}>Thời gian</th>
                  <th style={{ padding: '12px 16px' }}>Quy mô dữ liệu</th>
                  <th style={{ padding: '12px 16px' }}>Trạng thái</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {semesters.map((sem) => {
                  const isViewing = String(selectedSemesterId) === String(sem.id);
                  const canDelete = !sem.is_current && Number(sem.course_count || 0) === 0;
                  return (
                    <tr key={sem.id} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: sem.is_current ? '#f8fbff' : '#ffffff' }}>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{ fontSize: '12px', fontWeight: '700', color: '#0068ff', backgroundColor: '#eff6ff', padding: '3px 8px', borderRadius: '6px' }}>
                          {sem.code}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: '700', color: '#081c36' }}>
                          {sem.name} • {sem.academic_year}
                        </div>
                        {sem.description && (
                          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{sem.description}</div>
                        )}
                      </td>
                      <td style={{ padding: '14px 16px', fontSize: '12px', color: '#475569' }}>
                        {formatDateVi(sem.start_date)} → {formatDateVi(sem.end_date)}
                      </td>
                      <td style={{ padding: '14px 16px', fontSize: '12px', color: '#334155' }}>
                        <strong>{sem.course_count || 0}</strong> lớp học • <strong>{sem.schedule_count || 0}</strong> ca/tuần
                      </td>
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          {sem.is_current && (
                            <span style={{ fontSize: '11px', fontWeight: '700', backgroundColor: '#dcfce7', color: '#15803d', padding: '3px 8px', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <Star size={11} /> Kỳ hiện tại
                            </span>
                          )}
                          {!sem.is_active && (
                            <span style={{ fontSize: '11px', fontWeight: '600', backgroundColor: '#f1f5f9', color: '#64748b', padding: '3px 8px', borderRadius: '999px' }}>
                              Tạm ngưng
                            </span>
                          )}
                          {sem.is_active && !sem.is_current && (
                            <span style={{ fontSize: '11px', fontWeight: '600', backgroundColor: '#eff6ff', color: '#1d4ed8', padding: '3px 8px', borderRadius: '999px' }}>
                              Đang mở
                            </span>
                          )}
                          {isViewing && (
                            <span style={{ fontSize: '10px', fontWeight: '700', backgroundColor: '#fef3c7', color: '#b45309', padding: '3px 8px', borderRadius: '999px' }}>
                              Đang xem
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            onClick={() => handleInspectSemester(sem)}
                            style={{ border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#081c36', borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                          >
                            Xem dữ liệu
                          </button>
                          {!sem.is_current && (
                            <button
                              type="button"
                              disabled={busyId === sem.id}
                              onClick={() => handleSetCurrent(sem)}
                              style={{ border: '1px solid #a7f3d0', backgroundColor: '#ecfdf5', color: '#047857', borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                            >
                              Đặt làm kỳ hiện tại
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(sem)}
                            title="Chỉnh sửa học kỳ"
                            style={{ border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#334155', borderRadius: '8px', padding: '6px 8px', cursor: 'pointer' }}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={!canDelete || busyId === sem.id}
                            onClick={() => handleDelete(sem)}
                            title={
                              sem.is_current
                                ? 'Không thể xóa học kỳ đang hoạt động'
                                : Number(sem.course_count || 0) > 0
                                  ? 'Học kỳ đang có lớp học phần, không thể xóa'
                                  : 'Xóa học kỳ'
                            }
                            style={{
                              border: '1px solid #fecaca',
                              backgroundColor: canDelete ? '#fef2f2' : '#f8fafc',
                              color: canDelete ? '#ef4444' : '#cbd5e1',
                              borderRadius: '8px',
                              padding: '6px 8px',
                              cursor: canDelete ? 'pointer' : 'not-allowed',
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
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

      {/* MODAL TẠO / SỬA HỌC KỲ */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '20px', padding: '24px', width: '100%', maxWidth: '520px', maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#081c36', margin: 0 }}>
                {editingSemester ? 'Cập nhật Học kỳ' : 'Tạo Học kỳ / Niên khóa Mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                style={{ border: 'none', backgroundColor: '#f1f5f9', color: '#475569', borderRadius: '10px', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {!editingSemester && (
              <div style={{ marginBottom: '14px' }}>
                <span style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: '#64748b', marginBottom: '6px' }}>
                  Gợi ý mẫu học kỳ nhanh:
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {SEMESTER_PRESETS.map((p) => (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => applyPreset(p)}
                      style={{
                        border: formCode === p.code ? '1px solid #0068ff' : '1px solid #e2e8f0',
                        backgroundColor: formCode === p.code ? '#eff6ff' : '#f8fafc',
                        color: formCode === p.code ? '#0068ff' : '#475569',
                        borderRadius: '8px',
                        padding: '5px 9px',
                        fontSize: '11px',
                        fontWeight: '600',
                        cursor: 'pointer',
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {formError && (
              <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 14px', borderRadius: '10px', fontSize: '12px', marginBottom: '14px', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitModal} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Mã học kỳ <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="HK1_2028_2029"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Năm học <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formAcademicYear}
                    onChange={(e) => setFormAcademicYear(e.target.value)}
                    placeholder="2028 - 2029"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                  Tên học kỳ <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ví dụ: Học kỳ 1, Học kỳ 2, Học kỳ Hè"
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Ngày bắt đầu
                  </label>
                  <input
                    type="date"
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Ngày kết thúc
                  </label>
                  <input
                    type="date"
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                  Mô tả / Ghi chú
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  maxLength={500}
                  placeholder="Thông tin bổ sung cho học kỳ..."
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontSize: '13px', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', backgroundColor: '#f8fafc', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#081c36', fontWeight: '600', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formIsCurrent}
                    disabled={Boolean(editingSemester?.is_current)}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setFormIsCurrent(next);
                      if (next) setFormIsActive(true);
                    }}
                  />
                  Đặt làm học kỳ đang hoạt động mặc định của toàn trường
                </label>

                {!formIsCurrent && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#475569', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={formIsActive}
                      onChange={(e) => setFormIsActive(e.target.checked)}
                    />
                    Kích hoạt học kỳ (cho phép tạo môn học mới trong kỳ này)
                  </label>
                )}
              </div>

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
                  disabled={submitting}
                  style={{
                    border: 'none',
                    backgroundColor: '#0068ff',
                    color: '#ffffff',
                    borderRadius: '10px',
                    padding: '9px 20px',
                    fontSize: '13px',
                    fontWeight: '600',
                    cursor: submitting ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  {submitting ? <Loader2 size={15} className="animate-spin" /> : null}
                  {editingSemester ? 'Lưu thay đổi' : 'Tạo học kỳ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Semesters;
