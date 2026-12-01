import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

// Import các Components và Pages
import Layout from './components/Layout';
import SemesterProvider from './context/SemesterProvider';
import Login from './pages/Login';
import StudentCheckin from './pages/StudentCheckin';
import Courses from './pages/Courses';
import QRProjector from './pages/QRProjector';
import Statistics from './pages/Statistics';
import Users from './pages/Users';
import LeaveRequests from './pages/LeaveRequests';
import Classrooms from './pages/Classrooms';
import SecurityAudit from './pages/SecurityAudit';
import Timetable from './pages/Timetable';
import Semesters from './pages/Semesters';

// Component Bảo vệ Tuyến đường (Chặn người dùng chưa đăng nhập)
function getCurrentRole() {
  try {
    return String(
      JSON.parse(localStorage.getItem('user'))?.role || ''
    ).toUpperCase();
  } catch {
    return '';
  }
}

function ProtectedRoute({ token, children, staffOnly = false }) {
  const location = useLocation();

  if (!token) {
    // Chuyển hướng về trang login và lưu trạng thái trang đích
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (staffOnly && getCurrentRole() === 'STUDENT') {
    return <Navigate to="/checkin" replace />;
  }

  return children;
}

// Component Chặn truy cập trang Login nếu đã đăng nhập có Token
function PublicOnlyRoute({ token, children }) {
  if (token) {
    return <Navigate to={getCurrentRole() === "STUDENT" ? "/checkin" : "/courses"} replace />;
  }

  return children;
}

// Component Bảo vệ Tuyến đường chỉ dành cho Quản trị viên (ADMIN)
function AdminRoute({ children }) {
  let user = null;
  try {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      user = JSON.parse(storedUser);
    }
  } catch {
    // Không làm gì nếu parse thất bại
  }

  if (user?.role !== 'ADMIN') {
    return <Navigate to="/courses" replace />;
  }

  return children;
}

function App() {
  // Quản lý trạng thái JWT Token từ LocalStorage
  const [token, setToken] = useState(() => localStorage.getItem('token'));

  // Hàm đồng bộ trạng thái khi đăng nhập thành công
  const handleLoginSuccess = (newToken) => {
    setToken(newToken);
  };

  // Hàm xử lý đăng xuất
  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('accessToken');
    localStorage.removeItem('user');
    setToken(null);
  };

  // Lắng nghe thay đổi storage giữa các Tab trình duyệt
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'token') {
        setToken(e.newValue);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  return (
    <SemesterProvider token={token}>
      <BrowserRouter>
        <Routes>
          {/* Tuyến đường Đăng nhập (Chỉ cho phép khi chưa đăng nhập) */}
          <Route
            path="/login"
            element={
              <PublicOnlyRoute token={token}>
                <Login onLoginSuccess={handleLoginSuccess} />
              </PublicOnlyRoute>
            }
          />

          {/* Các Tuyến đường Bảo vệ (Bắt buộc phải có Token) */}
          <Route
            path="/"
            element={
              <ProtectedRoute token={token} staffOnly>
                <Layout onLogout={handleLogout} />
              </ProtectedRoute>
            }
          >
            {/* Đường dẫn mặc định khi đăng nhập xong chuyển về /courses */}
            <Route index element={<Navigate to="/courses" replace />} />
            <Route path="courses" element={<Courses />} />
            <Route path="timetable" element={<Timetable />} />
            <Route path="schedules" element={<Timetable />} />
            <Route path="classrooms" element={<Classrooms />} />
            <Route path="security" element={<SecurityAudit />} />
            <Route path="qr-projector" element={<QRProjector />} />
            <Route path="projector" element={<QRProjector />} />
            <Route path="statistics" element={<Statistics />} />
            <Route path="reports" element={<Statistics />} />
            <Route path="leave-requests" element={<LeaveRequests />} />
            <Route
              path="semesters"
              element={
                <AdminRoute>
                  <Semesters />
                </AdminRoute>
              }
            />
            <Route
              path="users"
              element={
                <AdminRoute>
                  <Users />
                </AdminRoute>
              }
            />
          </Route>

          {/* Bắt mọi đường dẫn không hợp lệ chuyển về trang chính */}
          <Route
            path="/checkin"
            element={
              <ProtectedRoute token={token}>
                <StudentCheckin onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SemesterProvider>
  );
}

export default App;