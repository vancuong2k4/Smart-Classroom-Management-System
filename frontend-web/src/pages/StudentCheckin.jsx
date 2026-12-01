import { useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  GraduationCap, QrCode, MapPin,
  ShieldCheck, CheckCircle, AlertCircle,
  Loader2, LogOut
} from 'lucide-react';
import axiosClient from '../api/axiosClient';

function readUser() {
  try {
    return JSON.parse(localStorage.getItem('user'));
  } catch {
    return null;
  }
}

function getDeviceId() {
  const key = 'smartattendance_web_device_id';
  let id = localStorage.getItem(key);

  if (!id) {
    id = `web-${crypto.randomUUID()}`;
    localStorage.setItem(key, id);
  }

  return id;
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext || !navigator.geolocation) {
      reject(new Error(
        'Định vị yêu cầu trình duyệt hỗ trợ HTTPS hoặc localhost.'
      ));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      resolve,
      reject,
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 3000
      }
    );
  });
}

function StudentCheckin({ onLogout }) {
  const location = useLocation();
  const user = readUser();

  const token = new URLSearchParams(
    location.hash.slice(1)
  ).get('token') || '';

  const validToken = /^[a-f0-9]{32}$/.test(token);

  const [loading, setLoading] = useState(false);
  const [coords, setCoords] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const pending = useRef(false);

  const isStudent =
    String(user?.role || '').toUpperCase() === 'STUDENT';

  const handleCheckin = async () => {
    if (pending.current || !isStudent) return;

    pending.current = true;
    setLoading(true);
    setError('');
    setResult(null);

    try {
      const position = await getPosition();

      const { latitude, longitude, accuracy } =
        position.coords;

      setCoords({ latitude, longitude, accuracy });

      if (!validToken) return;

      const response = await axiosClient.post(
        '/attendance/checkin',
        {
          token,
          latitude,
          longitude,
          deviceId: getDeviceId()
        }
      );

      const data = response.data || response;

      if (!['PRESENT', 'LATE'].includes(data.status)) {
        throw new Error(
          'Hệ thống chưa xác nhận điểm danh hợp lệ.'
        );
      }

      setResult(data);
    } catch (err) {
      if (err.code === 1) {
        setError('Bạn chưa cấp quyền truy cập vị trí.');
      } else if (err.code === 2) {
        setError('Không thể xác định vị trí hiện tại.');
      } else if (err.code === 3) {
        setError('Lấy vị trí quá thời gian. Vui lòng thử lại.');
      } else {
        setError(
          err.response?.data?.message ||
          err.message ||
          'Điểm danh thất bại.'
        );
      }
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#eef3f9] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-xl">

        <header className="text-center mb-7">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0068ff] text-white">
            <GraduationCap size={34} />
          </div>

          <h1 className="text-2xl font-bold text-slate-900">
            Smart Classroom
          </h1>

          <p className="text-sm text-slate-500 mt-1">
            Hệ thống điểm danh thông minh
          </p>
        </header>

        <h2 className="text-xl font-bold text-center mb-5">
          Điểm danh sinh viên
        </h2>

        <div className="rounded-2xl bg-slate-50 p-4 mb-4">
          <p className="text-xs text-slate-500">
            Tài khoản
          </p>

          <p className="font-bold text-slate-900">
            {user?.full_name || user?.fullName ||
              user?.username || 'Người dùng'}
          </p>

          <p className="text-sm text-slate-500">
            {user?.username}
          </p>
        </div>

        {!isStudent && (
          <p className="rounded-xl bg-red-50 p-3 mb-4 text-sm text-red-700">
            Vui lòng đăng nhập bằng tài khoản sinh viên.
          </p>
        )}

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 mb-3">
          <QrCode size={24} className="text-blue-600" />
          <span className="text-sm">
            {validToken
              ? 'Đã tiếp nhận mã QR'
              : 'Chưa có mã QR hợp lệ. Hãy quét mã mới.'}
          </span>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 mb-4">
          <MapPin size={24} className="text-blue-600" />
          <div className="text-sm">
            {coords ? (
              <>
                <p>Đã xác định vị trí</p>
                <p className="text-xs text-slate-500">
                  Độ chính xác: ±{Math.round(coords.accuracy)}m
                </p>
              </>
            ) : 'Chờ xác định vị trí GPS'}
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-red-50 p-4 text-red-700 mb-4">
            <AlertCircle className="mb-2" />
            <p className="font-bold">Không thành công</p>
            <p className="text-sm mt-1">{error}</p>
          </div>
        )}

        {result && (
          <div role="status" className="rounded-xl bg-green-50 p-4 text-green-700 mb-4">
            <CheckCircle className="mb-2" />
            <p className="font-bold">
              {result.status === 'LATE'
                ? 'Điểm danh thành công - Đi muộn'
                : 'Điểm danh thành công'}
            </p>
            <p className="text-sm mt-1">
              {result.courseCode} - {result.courseName}
            </p>
            <p className="text-sm">
              Buổi học: {result.sessionNumber}
            </p>
            <p className="text-sm">
              Khoảng cách: {result.distanceMeters}m
            </p>
          </div>
        )}

        <button
          type="button"
          disabled={loading || !!result || !isStudent}
          onClick={handleCheckin}
          className="w-full flex justify-center items-center gap-2 rounded-xl bg-[#0068ff] py-3.5 font-semibold text-white disabled:opacity-50"
        >
          {loading && <Loader2 className="animate-spin" />}
          {loading
            ? 'Đang xử lý...'
            : result
              ? 'Đã hoàn thành điểm danh'
              : validToken
                ? 'Xác nhận điểm danh'
                : 'Chuẩn bị vị trí GPS'}
        </button>

        <p className="mt-4 text-center text-xs text-slate-500 flex justify-center items-center gap-2">
          <ShieldCheck size={16} />
          Bảo mật và chống gian lận điểm danh
        </p>

        <button
          type="button"
          onClick={onLogout}
          className="mx-auto mt-5 flex items-center gap-2 text-sm text-slate-500"
        >
          <LogOut size={16} />
          Đăng xuất
        </button>

      </div>
    </main>
  );
}

export default StudentCheckin;
