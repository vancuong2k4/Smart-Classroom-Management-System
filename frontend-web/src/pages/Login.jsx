import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { GraduationCap, User, Lock, ArrowRight, AlertCircle, Eye, EyeOff } from 'lucide-react';
import axiosClient from '../api/axiosClient';

function Login({ onLoginSuccess }) {
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);

    try {
      const response = await axiosClient.post('/auth/login', { username, password });
      
      const token = response.data?.token || response?.token || response.data?.accessToken || response?.accessToken;
      const userData = response.data?.user || response?.user || response.data?.data?.user;

      if (!token) {
        throw new Error(response.data?.message || response?.message || 'Không nhận được thông tin xác thực từ hệ thống.');
      }

      if (!userData?.role) {
        throw new Error('Khong nhan duoc vai tro tai khoan.');
      }

      localStorage.removeItem('accessToken');
      localStorage.removeItem('user');
      localStorage.setItem('token', token);
      if (userData) {
        localStorage.setItem('user', JSON.stringify(userData));
      }

      if (onLoginSuccess) {
        onLoginSuccess(token);
      }
      if (from?.pathname === '/checkin') {
        navigate('/checkin' + (from.hash || ''), { replace: true });
      } else if (String(userData?.role).toUpperCase() === 'STUDENT') {
        navigate('/checkin', { replace: true });
      } else {
        navigate('/courses', { replace: true });
      }
    } catch (err) {
      console.error('Đăng nhập thất bại:', err);
      const message =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Đăng nhập thất bại. Vui lòng kiểm tra lại tài khoản hoặc mật khẩu.';
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#eaedef] p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#e1e4e8] bg-white p-8 shadow-xl">
        {/* Brand Header */}
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0068ff] text-white shadow-md">
            <GraduationCap size={32} />
          </div>
          <h1 className="text-2xl font-bold text-[#081c36]">Smart Classroom</h1>
          <p className="mt-1 text-xs text-[#7589a3]">Hệ thống Quản lý Giảng dạy & Điểm danh Thông minh</p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="mb-6 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-600 border border-red-200">
            <AlertCircle size={16} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Form Login */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#081c36]">
              Tên đăng nhập / Mã sinh viên / Mã giảng viên
            </label>
            <div className="relative flex items-center">
              <User size={18} className="absolute left-3 text-[#7589a3]" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập tên đăng nhập..."
                className="w-full rounded-xl border border-[#e1e4e8] bg-[#f5f7fb] py-2.5 pl-10 pr-4 text-sm text-[#081c36] outline-none transition-all focus:border-[#0068ff] focus:bg-white focus:ring-2 focus:ring-[#0068ff]/20"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-[#081c36]">Mật khẩu</label>
              <a href="#forgot" onClick={(e) => { e.preventDefault(); alert('Vui lòng liên hệ Quản trị viên nhà trường để reset mật khẩu!'); }} className="text-xs font-medium text-[#0068ff] hover:underline">
                Quên mật khẩu?
              </a>
            </div>
            <div className="relative flex items-center">
              <Lock size={18} className="absolute left-3 text-[#7589a3]" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full rounded-xl border border-[#e1e4e8] bg-[#f5f7fb] py-2.5 pl-10 pr-10 text-sm text-[#081c36] outline-none transition-all focus:border-[#0068ff] focus:bg-white focus:ring-2 focus:ring-[#0068ff]/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 text-[#7589a3] hover:text-[#081c36]"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0068ff] py-3 text-sm font-semibold text-white transition-all hover:bg-[#0052cc] active:scale-[0.99] disabled:opacity-70 shadow-md shadow-[#0068ff]/25"
          >
            {loading ? 'Đang xử lý...' : 'Đăng nhập hệ thống'}
            {!loading && <ArrowRight size={18} />}
          </button>
        </form>

        <div className="mt-8 text-center border-t border-[#e1e4e8] pt-4">
          <p className="text-[11px] text-[#7589a3]">Dành cho Cán bộ, Giảng viên và Sinh viên</p>
        </div>
      </div>
    </div>
  );
}

export default Login;
