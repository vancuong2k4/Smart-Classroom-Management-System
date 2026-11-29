import { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Wifi,
  MapPin,
  Plus,
  Search,
  Edit3,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Users,
  X,
  ExternalLink,
  Navigation,
  Power,
  Activity,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';

function Classrooms() {
  // Kiểm tra quyền Admin
  let currentUser = null;
  try {
    const userString = localStorage.getItem('user');
    currentUser = userString ? JSON.parse(userString) : null;
  } catch (err) {
    console.error('Lỗi đọc user từ localStorage:', err);
  }
  const isAdmin = (currentUser?.role || '').toUpperCase() === 'ADMIN';

  // Danh sách phòng học & trạng thái tải
  const [classrooms, setClassrooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Bộ lọc & Tìm kiếm
  const [searchQuery, setSearchQuery] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Thông tin mạng hiện tại & Công cụ giả lập kiểm tra CIDR
  const [networkInfo, setNetworkInfo] = useState(null);
  const [loadingNetwork, setLoadingNetwork] = useState(false);
  const [showCidrTester, setShowCidrTester] = useState(false);
  const [testCidrInput, setTestCidrInput] = useState('192.168.1.0/24');
  const [testIpInput, setTestIpInput] = useState('192.168.1.25');
  const [testIpResult, setTestIpResult] = useState(null);
  const [testingIp, setTestingIp] = useState(false);
  const [testIpError, setTestIpError] = useState('');

  // Modal Tạo / Chỉnh sửa Phòng học
  const [showModal, setShowModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formBuilding, setFormBuilding] = useState('');
  const [formFloor, setFormFloor] = useState('');
  const [formCapacity, setFormCapacity] = useState('60');
  const [formWifiName, setFormWifiName] = useState('');
  const [formIpRange, setFormIpRange] = useState('0.0.0.0/0');
  const [formLatitude, setFormLatitude] = useState('');
  const [formLongitude, setFormLongitude] = useState('');
  const [formRadius, setFormRadius] = useState('50');
  const [formIsActive, setFormIsActive] = useState(true);
  const [formDescription, setFormDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [locating, setLocating] = useState(false);

  // Tải danh sách phòng học
  const fetchClassrooms = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axiosClient.get('/classrooms');
      const list = res.data?.classrooms || res.classrooms || [];
      setClassrooms(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Lỗi tải danh sách phòng học:', err);
      setError(err.response?.data?.message || 'Không thể tải danh sách phòng học từ máy chủ.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Kiểm tra IP mạng hiện tại của trình duyệt
  const fetchMyNetwork = useCallback(async () => {
    setLoadingNetwork(true);
    try {
      const res = await axiosClient.get('/classrooms/my-network');
      const data = res.data || res;
      setNetworkInfo(data);
      if (data?.clientIp) {
        setTestIpInput(data.clientIp);
      }
      if (data?.suggestedCidr) {
        setTestCidrInput(data.suggestedCidr);
      }
    } catch (err) {
      console.warn('Không thể kiểm tra mạng hiện tại:', err);
    } finally {
      setLoadingNetwork(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const init = async () => {
      await Promise.resolve();
      if (isMounted) {
        await Promise.all([fetchClassrooms(), fetchMyNetwork()]);
      }
    };
    init();
    return () => {
      isMounted = false;
    };
  }, [fetchClassrooms, fetchMyNetwork]);

  // Mở modal thêm mới
  const handleOpenCreateModal = () => {
    setEditingRoom(null);
    setFormCode('');
    setFormName('');
    setFormBuilding('');
    setFormFloor('');
    setFormCapacity('60');
    setFormWifiName('');
    setFormIpRange('0.0.0.0/0');
    setFormLatitude('');
    setFormLongitude('');
    setFormRadius('50');
    setFormIsActive(true);
    setFormDescription('');
    setFormError('');
    setShowModal(true);
  };

  // Mở modal chỉnh sửa
  const handleOpenEditModal = (room) => {
    setEditingRoom(room);
    setFormCode(room.code || '');
    setFormName(room.name || '');
    setFormBuilding(room.building || '');
    setFormFloor(room.floor !== null && room.floor !== undefined ? String(room.floor) : '');
    setFormCapacity(room.capacity ? String(room.capacity) : '60');
    setFormWifiName(room.wifi_name || '');
    setFormIpRange(room.ip_range || '0.0.0.0/0');
    setFormLatitude(room.latitude !== null && room.latitude !== undefined ? String(room.latitude) : '');
    setFormLongitude(room.longitude !== null && room.longitude !== undefined ? String(room.longitude) : '');
    setFormRadius(room.default_radius_meters ? String(room.default_radius_meters) : '50');
    setFormIsActive(room.is_active !== false);
    setFormDescription(room.description || '');
    setFormError('');
    setShowModal(true);
  };

  // Lấy GPS hiện tại từ trình duyệt cho modal
  const handleGetCurrentGps = () => {
    if (!navigator.geolocation) {
      setFormError('Trình duyệt không hỗ trợ Geolocation (định vị GPS).');
      return;
    }
    setLocating(true);
    setFormError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFormLatitude(pos.coords.latitude.toFixed(6));
        setFormLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setFormError(
          err.code === 1
            ? 'Trình duyệt bị từ chối quyền Vị trí. Vui lòng cấp quyền Location trên thanh địa chỉ!'
            : 'Không thể lấy tọa độ GPS. Hãy thử lại hoặc nhập thủ công.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Lưu phòng học (Tạo mới hoặc Cập nhật)
  const handleSaveClassroom = async (e) => {
    e.preventDefault();
    setFormError('');

    const latStr = formLatitude.trim();
    const lonStr = formLongitude.trim();
    if ((latStr && !lonStr) || (!latStr && lonStr)) {
      setFormError('Vui lòng nhập đầy đủ cả Vĩ độ và Kinh độ, hoặc để trống cả hai.');
      return;
    }

    const payload = {
      code: formCode.trim().toUpperCase(),
      name: formName.trim(),
      building: formBuilding.trim() || null,
      floor: formFloor.trim() !== '' ? Number(formFloor) : null,
      capacity: Number(formCapacity) || 60,
      wifi_name: formWifiName.trim() || null,
      ip_range: formIpRange.trim() || '0.0.0.0/0',
      default_radius_meters: Number(formRadius) || 50,
      is_active: formIsActive,
      description: formDescription.trim() || null,
      latitude: latStr ? Number(latStr) : null,
      longitude: lonStr ? Number(lonStr) : null,
    };

    setSubmitting(true);
    try {
      if (editingRoom) {
        await axiosClient.patch(`/classrooms/${editingRoom.id}`, payload);
      } else {
        await axiosClient.post('/classrooms', payload);
      }
      setShowModal(false);
      await fetchClassrooms();
      await fetchMyNetwork();
    } catch (err) {
      console.error('Lỗi lưu phòng học:', err);
      setFormError(err.response?.data?.message || err.message || 'Không thể lưu thông tin phòng học.');
    } finally {
      setSubmitting(false);
    }
  };

  // Bật / Tắt nhanh trạng thái hoạt động
  const handleToggleActive = async (room) => {
    if (!isAdmin) return;
    try {
      await axiosClient.patch(`/classrooms/${room.id}`, {
        is_active: !room.is_active,
      });
      await fetchClassrooms();
      await fetchMyNetwork();
    } catch (err) {
      alert(err.response?.data?.message || 'Không thể thay đổi trạng thái phòng học!');
    }
  };

  // Xóa phòng học
  const handleDeleteClassroom = async (room) => {
    if (!isAdmin) return;
    if (
      !window.confirm(
        `Bạn có chắc chắn muốn xóa phòng học "${room.code} - ${room.name}"?\nCác môn học và phiên đã mở trước đó sẽ được gỡ liên kết khỏi phòng này.`
      )
    ) {
      return;
    }
    try {
      await axiosClient.delete(`/classrooms/${room.id}`);
      await fetchClassrooms();
      await fetchMyNetwork();
    } catch (err) {
      alert(err.response?.data?.message || 'Không thể xóa phòng học!');
    }
  };

  // Giả lập kiểm tra khớp CIDR
  const handleTestCidr = async (e) => {
    e.preventDefault();
    setTestingIp(true);
    setTestIpError('');
    setTestIpResult(null);
    try {
      const res = await axiosClient.post('/classrooms/test-ip', {
        ip_range: testCidrInput.trim(),
        test_ip: testIpInput.trim(),
      });
      setTestIpResult(res.data || res);
    } catch (err) {
      setTestIpError(err.response?.data?.message || 'Dải IP CIDR hoặc IP thử nghiệm không hợp lệ.');
    } finally {
      setTestingIp(false);
    }
  };

  // Danh sách tòa nhà duy nhất để lọc
  const buildings = Array.from(
    new Set(classrooms.map((c) => (c.building || '').trim()).filter(Boolean))
  ).sort();

  // Lọc phòng học theo từ khóa, tòa nhà, trạng thái
  const filteredClassrooms = classrooms.filter((room) => {
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      (room.code || '').toLowerCase().includes(q) ||
      (room.name || '').toLowerCase().includes(q) ||
      (room.building || '').toLowerCase().includes(q) ||
      (room.wifi_name || '').toLowerCase().includes(q) ||
      (room.ip_range || '').toLowerCase().includes(q);

    const matchBuilding =
      buildingFilter === 'ALL' || (room.building || '').trim() === buildingFilter;

    const matchStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'ACTIVE' && room.is_active) ||
      (statusFilter === 'INACTIVE' && !room.is_active);

    return matchSearch && matchBuilding && matchStatus;
  });

  // Thống kê tổng quan
  const totalCount = classrooms.length;
  const activeCount = classrooms.filter((r) => r.is_active).length;
  const strictSecurityCount = classrooms.filter(
    (r) =>
      r.ip_range &&
      r.ip_range !== '0.0.0.0/0' &&
      r.ip_range !== '::/0' &&
      r.latitude !== null &&
      r.longitude !== null
  ).length;
  const totalCapacity = classrooms.reduce((sum, r) => sum + (Number(r.capacity) || 0), 0);

  return (
    <div style={{ padding: '24px', maxWidth: '1280px', margin: '0 auto' }}>
      {/* 1. Header Trang */}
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
          <h1 style={{ fontSize: '24px', fontWeight: '700', color: '#081c36', margin: 0 }}>
            Quản Lý Phòng Học & Hạ Tầng Mạng
          </h1>
          <p style={{ fontSize: '14px', color: '#7589a3', marginTop: '4px', marginBottom: 0 }}>
            Cấu hình giảng đường, tọa độ GPS bục giảng (PostGIS) và dải IP Wi-Fi (CIDR) chống gian lận
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowCidrTester((prev) => !prev)}
            style={{
              backgroundColor: showCidrTester ? '#eff6ff' : '#ffffff',
              color: '#0068ff',
              border: '1px solid #bfdbfe',
              borderRadius: '12px',
              padding: '10px 16px',
              fontSize: '13px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              cursor: 'pointer',
            }}
          >
            <Activity size={17} />
            {showCidrTester ? 'Ẩn công cụ Test CIDR' : 'Kiểm tra khớp IP / CIDR'}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              style={{
                backgroundColor: '#0068ff',
                color: '#ffffff',
                border: 'none',
                borderRadius: '12px',
                padding: '10px 18px',
                fontSize: '14px',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(0, 104, 255, 0.25)',
              }}
            >
              <Plus size={18} /> Thêm Phòng Học
            </button>
          )}
        </div>
      </div>

      {/* 2. Thẻ Thống Kê Tổng Quan */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
          marginBottom: '20px',
        }}
      >
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e1e4e8',
            borderRadius: '16px',
            padding: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: '#eff6ff',
              color: '#0068ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Building2 size={22} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#7589a3', fontWeight: '500' }}>Tổng số phòng học</div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#081c36' }}>{totalCount}</div>
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e1e4e8',
            borderRadius: '16px',
            padding: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: '#ecfdf5',
              color: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CheckCircle size={22} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#7589a3', fontWeight: '500' }}>Đang hoạt động</div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#059669' }}>{activeCount}</div>
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e1e4e8',
            borderRadius: '16px',
            padding: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: '#eef2ff',
              color: '#4f46e5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShieldCheck size={22} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#7589a3', fontWeight: '500' }}>Chuẩn GPS + Wi-Fi chặt</div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#4f46e5' }}>{strictSecurityCount}</div>
          </div>
        </div>

        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e1e4e8',
            borderRadius: '16px',
            padding: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: '#fffbeb',
              color: '#d97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Users size={22} />
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#7589a3', fontWeight: '500' }}>Tổng sức chứa</div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#d97706' }}>{totalCapacity} chỗ</div>
          </div>
        </div>
      </div>

      {/* 3. Banner Chẩn Đoán Mạng Hiện Tại */}
      <div
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #dbeafe',
          borderRadius: '16px',
          padding: '16px 20px',
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          boxShadow: '0 2px 6px rgba(0, 104, 255, 0.05)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              backgroundColor: '#eff6ff',
              color: '#0068ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Wifi size={20} />
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: '700', color: '#081c36' }}>
              IP Mạng Hiện Tại Của Bạn:{' '}
              <span style={{ color: '#0068ff', fontFamily: 'monospace', fontSize: '14px' }}>
                {loadingNetwork ? 'Đang kiểm tra...' : networkInfo?.clientIp || 'Không xác định'}
              </span>
              {networkInfo?.suggestedCidr && (
                <span
                  style={{
                    marginLeft: '8px',
                    fontSize: '11px',
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    fontWeight: '600',
                  }}
                >
                  Subnet gợi ý: {networkInfo.suggestedCidr}
                </span>
              )}
            </div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
              {networkInfo?.matchedClassrooms?.length > 0 ? (
                <span>
                  Phòng học khớp dải IP này:{' '}
                  {networkInfo.matchedClassrooms.map((m) => (
                    <span
                      key={m.id}
                      style={{
                        display: 'inline-block',
                        backgroundColor: m.is_open_all ? '#fffbeb' : '#ecfdf5',
                        color: m.is_open_all ? '#b45309' : '#059669',
                        border: `1px solid ${m.is_open_all ? '#fde68a' : '#a7f3d0'}`,
                        borderRadius: '6px',
                        padding: '1px 7px',
                        fontSize: '11px',
                        fontWeight: '600',
                        marginRight: '6px',
                      }}
                    >
                      {m.code} ({m.ip_range})
                    </span>
                  ))}
                </span>
              ) : (
                <span>Chưa có phòng học cấu hình riêng khớp trực tiếp với IP này.</span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchMyNetwork}
          disabled={loadingNetwork}
          style={{
            backgroundColor: '#f8fafc',
            color: '#334155',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            padding: '8px 12px',
            fontSize: '12px',
            fontWeight: '600',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={14} className={loadingNetwork ? 'animate-spin' : ''} />
          Làm mới IP
        </button>
      </div>

      {/* 3b. Công Cụ Giả Lập Kiểm Tra CIDR (Collapsible) */}
      {showCidrTester && (
        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '16px',
            padding: '18px 20px',
            marginBottom: '20px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#081c36', margin: 0 }}>
                Công Cụ Kiểm Tra Khớp Dải IP (PostgreSQL CIDR Simulator)
              </h3>
              <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0' }}>
                Mô phỏng toán tử <code>scanned_ip &lt;&lt;= ip_range</code> trực tiếp trên Database để kiểm chứng trước khi áp dụng cho phòng học.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCidrTester(false)}
              style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}
            >
              <X size={18} />
            </button>
          </div>

          <form
            onSubmit={handleTestCidr}
            style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}
          >
            <div style={{ flex: '1 1 200px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                Dải mạng phòng học (CIDR)
              </label>
              <input
                type="text"
                required
                value={testCidrInput}
                onChange={(e) => setTestCidrInput(e.target.value)}
                placeholder="Ví dụ: 192.168.10.0/24"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontSize: '13px',
                  fontFamily: 'monospace',
                }}
              />
            </div>

            <div style={{ flex: '1 1 200px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                IP thiết bị sinh viên giả lập
              </label>
              <input
                type="text"
                required
                value={testIpInput}
                onChange={(e) => setTestIpInput(e.target.value)}
                placeholder="Ví dụ: 192.168.10.45"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontSize: '13px',
                  fontFamily: 'monospace',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={testingIp}
              style={{
                backgroundColor: '#0068ff',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                padding: '10px 18px',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
              }}
            >
              {testingIp ? 'Đang kiểm tra...' : 'Kiểm tra ngay'}
            </button>
          </form>

          {testIpError && (
            <div style={{ marginTop: '10px', fontSize: '12px', color: '#ef4444' }}>⚠️ {testIpError}</div>
          )}

          {testIpResult && (
            <div
              style={{
                marginTop: '12px',
                padding: '10px 14px',
                borderRadius: '10px',
                backgroundColor: testIpResult.is_match ? '#ecfdf5' : '#fef2f2',
                border: `1px solid ${testIpResult.is_match ? '#a7f3d0' : '#fecaca'}`,
                color: testIpResult.is_match ? '#065f46' : '#991b1b',
                fontSize: '13px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              {testIpResult.is_match ? <CheckCircle size={18} /> : <ShieldAlert size={18} />}
              <span>
                IP <strong>{testIpResult.parsed_ip}</strong>{' '}
                {testIpResult.is_match ? 'THUỘC' : 'KHÔNG THUỘC'} dải mạng{' '}
                <strong>{testIpResult.normalized_cidr}</strong> —{' '}
                {testIpResult.is_match ? 'Cho phép điểm danh hợp lệ.' : 'Sẽ bị hệ thống chặn khi điểm danh!'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* 4. Thanh Tìm Kiếm & Bộ Lọc */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '20px',
        }}
      >
        <div
          style={{
            flex: '1 1 280px',
            display: 'flex',
            alignItems: 'center',
            backgroundColor: '#ffffff',
            border: '1px solid #e1e4e8',
            borderRadius: '12px',
            padding: '10px 14px',
          }}
        >
          <Search size={18} style={{ color: '#7589a3', marginRight: '10px' }} />
          <input
            type="text"
            placeholder="Tìm theo mã phòng, tên phòng, tòa nhà, Wi-Fi SSID hoặc dải IP..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              fontSize: '14px',
              color: '#081c36',
            }}
          />
        </div>

        <select
          value={buildingFilter}
          onChange={(e) => setBuildingFilter(e.target.value)}
          style={{
            padding: '10px 14px',
            borderRadius: '12px',
            border: '1px solid #e1e4e8',
            backgroundColor: '#ffffff',
            fontSize: '13px',
            fontWeight: '500',
            color: '#081c36',
            outline: 'none',
          }}
        >
          <option value="ALL">Tất cả tòa nhà</option>
          {buildings.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: '10px 14px',
            borderRadius: '12px',
            border: '1px solid #e1e4e8',
            backgroundColor: '#ffffff',
            fontSize: '13px',
            fontWeight: '500',
            color: '#081c36',
            outline: 'none',
          }}
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="INACTIVE">Tạm ngưng / Bảo trì</option>
        </select>
      </div>

      {/* Báo lỗi tải dữ liệu */}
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

      {/* 5. Danh Sách Thẻ Phòng Học */}
      {loading ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '48px 0',
            color: '#0068ff',
            gap: '10px',
          }}
        >
          <Loader2 size={24} className="animate-spin" />
          <span style={{ fontSize: '14px', fontWeight: '500', color: '#7589a3' }}>
            Đang tải dữ liệu phòng học & hạ tầng mạng...
          </span>
        </div>
      ) : filteredClassrooms.length === 0 ? (
        <div
          style={{
            backgroundColor: '#ffffff',
            border: '1px solid #e1e4e8',
            borderRadius: '16px',
            padding: '48px 24px',
            textAlign: 'center',
            color: '#7589a3',
          }}
        >
          <Building2 size={40} style={{ color: '#cbd5e1', marginBottom: '12px' }} />
          <div style={{ fontSize: '15px', fontWeight: '600', color: '#334155' }}>
            {searchQuery || buildingFilter !== 'ALL' || statusFilter !== 'ALL'
              ? 'Không tìm thấy phòng học phù hợp với bộ lọc.'
              : 'Chưa có phòng học nào được cấu hình.'}
          </div>
          {isAdmin && (
            <p style={{ fontSize: '13px', marginTop: '6px' }}>
              Bấm nút <strong>"Thêm Phòng Học"</strong> ở góc phải trên để tạo giảng đường đầu tiên.
            </p>
          )}
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))',
            gap: '20px',
          }}
        >
          {filteredClassrooms.map((room) => {
            const isOpenAll = room.ip_range === '0.0.0.0/0' || room.ip_range === '::/0';
            const hasGps = room.latitude !== null && room.longitude !== null;

            return (
              <div
                key={room.id}
                style={{
                  backgroundColor: '#ffffff',
                  border: room.is_active ? '1px solid #e1e4e8' : '1px dashed #cbd5e1',
                  borderRadius: '16px',
                  padding: '20px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                  opacity: room.is_active ? 1 : 0.8,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  {/* Header thẻ */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: '700',
                            color: '#0068ff',
                            backgroundColor: '#e5efff',
                            padding: '4px 10px',
                            borderRadius: '8px',
                          }}
                        >
                          {room.code}
                        </span>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: '600',
                            backgroundColor: room.is_active ? '#ecfdf5' : '#fef2f2',
                            color: room.is_active ? '#059669' : '#dc2626',
                            border: `1px solid ${room.is_active ? '#a7f3d0' : '#fecaca'}`,
                            padding: '2px 8px',
                            borderRadius: '6px',
                          }}
                        >
                          {room.is_active ? 'Hoạt động' : 'Tạm ngưng'}
                        </span>
                      </div>
                      <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#081c36', margin: '10px 0 4px 0' }}>
                        {room.name}
                      </h3>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        {room.building || 'Chưa rõ tòa nhà'}
                        {room.floor !== null && room.floor !== undefined ? ` • Tầng ${room.floor}` : ''}
                        {` • Sức chứa ${room.capacity || 60} SV`}
                      </div>
                    </div>

                    {isAdmin && (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(room)}
                          title="Chỉnh sửa phòng học"
                          style={{
                            backgroundColor: '#eff6ff',
                            color: '#0068ff',
                            border: '1px solid #bfdbfe',
                            borderRadius: '8px',
                            padding: '6px',
                            cursor: 'pointer',
                          }}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClassroom(room)}
                          title="Xóa phòng học"
                          style={{
                            backgroundColor: '#fef2f2',
                            color: '#ef4444',
                            border: '1px solid #fecaca',
                            borderRadius: '8px',
                            padding: '6px',
                            cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Khối Hạ tầng Wi-Fi & GPS */}
                  <div
                    style={{
                      marginTop: '14px',
                      backgroundColor: '#f8fafc',
                      borderRadius: '12px',
                      padding: '12px',
                      border: '1px solid #f1f5f9',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    {/* Wi-Fi & CIDR */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#334155' }}>
                        <Wifi size={14} style={{ color: '#0068ff', flexShrink: 0 }} />
                        <span>
                          Wi-Fi: <strong>{room.wifi_name || 'Chưa đặt tên'}</strong>
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: '600',
                          fontFamily: 'monospace',
                          padding: '2px 7px',
                          borderRadius: '6px',
                          backgroundColor: isOpenAll ? '#fffbeb' : '#ecfdf5',
                          color: isOpenAll ? '#b45309' : '#047857',
                          border: `1px solid ${isOpenAll ? '#fde68a' : '#a7f3d0'}`,
                        }}
                        title={
                          isOpenAll
                            ? 'Chế độ mở tất cả IP (phù hợp thử nghiệm)'
                            : 'Chặn điểm danh nếu sinh viên dùng 4G hoặc Wi-Fi ngoài dải mạng này'
                        }
                      >
                        {room.ip_range}
                      </span>
                    </div>

                    {/* Tọa độ GPS & Bán kính */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#334155' }}>
                        <MapPin size={14} style={{ color: hasGps ? '#059669' : '#94a3b8', flexShrink: 0 }} />
                        {hasGps ? (
                          <span>
                            GPS: <strong>{Number(room.latitude).toFixed(5)}, {Number(room.longitude).toFixed(5)}</strong>
                            {' '}• <strong>{room.default_radius_meters}m</strong>
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>
                            Chưa ghim GPS cố định (bán kính {room.default_radius_meters}m)
                          </span>
                        )}
                      </div>

                      {hasGps && (
                        <a
                          href={`https://www.google.com/maps?q=${room.latitude},${room.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            fontSize: '11px',
                            color: '#0068ff',
                            fontWeight: '600',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                          }}
                        >
                          Bản đồ <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>

                  {room.description && (
                    <p style={{ fontSize: '12px', color: '#64748b', margin: '10px 0 0 0', lineHeight: 1.4 }}>
                      {room.description}
                    </p>
                  )}
                </div>

                {/* Footer thẻ */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: '1px solid #f0f2f5',
                    paddingTop: '12px',
                    marginTop: '14px',
                    fontSize: '12px',
                    color: '#7589a3',
                  }}
                >
                  <span>
                    {room.course_count || 0} lớp gán mặc định • {room.session_count || 0} phiên
                  </span>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleToggleActive(room)}
                      style={{
                        backgroundColor: room.is_active ? '#fff7ed' : '#ecfdf5',
                        color: room.is_active ? '#ea580c' : '#059669',
                        border: `1px solid ${room.is_active ? '#fed7aa' : '#a7f3d0'}`,
                        borderRadius: '8px',
                        padding: '4px 10px',
                        fontSize: '11px',
                        fontWeight: '600',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        cursor: 'pointer',
                      }}
                    >
                      <Power size={12} />
                      {room.is_active ? 'Tạm ngưng' : 'Kích hoạt'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 6. Modal Tạo / Chỉnh Sửa Phòng Học */}
      {showModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e1e4e8',
              borderRadius: '20px',
              padding: '24px',
              width: '100%',
              maxWidth: '580px',
              maxHeight: '92vh',
              overflowY: 'auto',
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#081c36', margin: 0 }}>
                {editingRoom ? `Cập Nhật Phòng Học: ${editingRoom.code}` : 'Thêm Phòng Học & Hạ Tầng Mạng'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                style={{ background: 'none', border: 'none', color: '#7589a3', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {formError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 12px',
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: '10px',
                  color: '#ef4444',
                  fontSize: '12px',
                  marginBottom: '14px',
                }}
              >
                <AlertCircle size={16} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveClassroom} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                    Mã phòng *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: A101"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                    Tên phòng học / Giảng đường *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="VD: Phòng học lý thuyết A101"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                    Tòa nhà / Khu vực
                  </label>
                  <input
                    type="text"
                    placeholder="VD: Tòa nhà A"
                    value={formBuilding}
                    onChange={(e) => setFormBuilding(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                    Tầng
                  </label>
                  <input
                    type="number"
                    placeholder="1"
                    value={formFloor}
                    onChange={(e) => setFormFloor(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                    Sức chứa *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formCapacity}
                    onChange={(e) => setFormCapacity(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                  />
                </div>
              </div>

              {/* Phần cấu hình Hạ tầng Wi-Fi (CIDR) */}
              <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#081c36', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Wifi size={16} color="#0068ff" /> Hạ Tầng Mạng Wi-Fi (Chống gian lận IP)
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Tên Wi-Fi (SSID)
                    </label>
                    <input
                      type="text"
                      placeholder="VD: VHU_A101_5G"
                      value={formWifiName}
                      onChange={(e) => setFormWifiName(e.target.value)}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '13px', outline: 'none' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Dải IP cho phép (CIDR) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: 192.168.10.0/24"
                      value={formIpRange}
                      onChange={(e) => setFormIpRange(e.target.value)}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '13px', fontFamily: 'monospace', outline: 'none' }}
                    />
                  </div>
                </div>

                {/* Gợi ý nhanh dải IP */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px' }}>
                  <span style={{ fontSize: '11px', color: '#64748b', alignSelf: 'center' }}>Chọn nhanh:</span>
                  {[
                    { label: 'Mở tất cả (0.0.0.0/0)', val: '0.0.0.0/0' },
                    { label: 'LAN 192.168.1.0/24', val: '192.168.1.0/24' },
                    { label: 'Nội bộ 10.0.0.0/8', val: '10.0.0.0/8' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setFormIpRange(preset.val)}
                      style={{
                        backgroundColor: formIpRange === preset.val ? '#0068ff' : '#ffffff',
                        color: formIpRange === preset.val ? '#ffffff' : '#334155',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        padding: '4px 8px',
                        fontSize: '11px',
                        fontWeight: '600',
                        cursor: 'pointer',
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                  {networkInfo?.suggestedCidr && (
                    <button
                      type="button"
                      onClick={() => setFormIpRange(networkInfo.suggestedCidr)}
                      style={{
                        backgroundColor: formIpRange === networkInfo.suggestedCidr ? '#059669' : '#ecfdf5',
                        color: formIpRange === networkInfo.suggestedCidr ? '#ffffff' : '#059669',
                        border: '1px solid #a7f3d0',
                        borderRadius: '6px',
                        padding: '4px 8px',
                        fontSize: '11px',
                        fontWeight: '600',
                        cursor: 'pointer',
                      }}
                    >
                      Theo mạng hiện tại ({networkInfo.suggestedCidr})
                    </button>
                  )}
                </div>
              </div>

              {/* Phần cấu hình Định vị GPS (PostGIS) */}
              <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#081c36', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <MapPin size={16} color="#059669" /> Định Vị GPS Bục Giảng (PostGIS)
                  </div>
                  <button
                    type="button"
                    onClick={handleGetCurrentGps}
                    disabled={locating}
                    style={{
                      backgroundColor: '#eff6ff',
                      color: '#0068ff',
                      border: '1px solid #bfdbfe',
                      borderRadius: '8px',
                      padding: '5px 10px',
                      fontSize: '11px',
                      fontWeight: '600',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      cursor: 'pointer',
                    }}
                  >
                    {locating ? <Loader2 size={12} className="animate-spin" /> : <Navigation size={12} />}
                    {locating ? 'Đang lấy GPS...' : 'Lấy tọa độ GPS hiện tại'}
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Vĩ độ (Latitude)
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="VD: 10.776889"
                      value={formLatitude}
                      onChange={(e) => setFormLatitude(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '13px', outline: 'none' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Kinh độ (Longitude)
                    </label>
                    <input
                      type="number"
                      step="any"
                      placeholder="VD: 106.700806"
                      value={formLongitude}
                      onChange={(e) => setFormLongitude(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '13px', outline: 'none' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Bán kính mặc định (m)
                    </label>
                    <input
                      type="number"
                      min="10"
                      max="1000"
                      required
                      value={formRadius}
                      onChange={(e) => setFormRadius(e.target.value)}
                      style={{ width: '100%', padding: '9px 10px', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '13px', outline: 'none' }}
                    />
                  </div>
                </div>

                {formLatitude && formLongitude && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', fontSize: '11px' }}>
                    <a
                      href={`https://www.google.com/maps?q=${formLatitude},${formLongitude}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#0068ff', fontWeight: '600', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    >
                      🗺️ Xem vị trí trên Google Maps <ExternalLink size={11} />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setFormLatitude('');
                        setFormLongitude('');
                      }}
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '11px', fontWeight: '600' }}
                    >
                      Xóa tọa độ
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#081c36', marginBottom: '4px' }}>
                  Ghi chú / Trang thiết bị
                </label>
                <input
                  type="text"
                  placeholder="VD: Có máy chiếu, micro không dây, 60 máy tính..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e1e4e8', backgroundColor: '#f5f7fb', fontSize: '13px', outline: 'none' }}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '600', color: '#081c36', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                />
                Phòng học đang hoạt động bình thường
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  style={{ backgroundColor: '#f5f7fb', color: '#081c36', border: '1px solid #e1e4e8', borderRadius: '10px', padding: '10px 16px', fontSize: '13px', fontWeight: '500', cursor: 'pointer' }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  style={{ backgroundColor: '#0068ff', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '10px 20px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', opacity: submitting ? 0.7 : 1 }}
                >
                  {submitting ? 'Đang lưu...' : editingRoom ? 'Lưu thay đổi' : 'Tạo phòng học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Classrooms;
