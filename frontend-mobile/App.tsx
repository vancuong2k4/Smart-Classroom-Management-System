import { API_URL } from './apiConfig';
import QRScannerScreen from './QRScannerScreen';
import LeaveRequestsScreen from './LeaveRequestsScreen';
import TimetableScreen, { ScheduleItem } from './TimetableScreen';
import { useCallback, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';
import { NavigationContainer, useFocusEffect } from '@react-navigation/native';
import {
  createBottomTabNavigator,
  BottomTabScreenProps,
} from '@react-navigation/bottom-tabs';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';


const TOKEN_KEY = 'smartclass_token';
const BLUE = '#1765EE';

type User = {
  id: number;
  username: string;
  full_name?: string | null;
  fullName?: string | null;
  name?: string | null;
  email?: string | null;
  role: string;
};

function getDisplayName(user: User): string {
  const fullName = (user.full_name || user.fullName || user.name || '').trim();
  return fullName || user.username;
}

function getAvatarInitials(user: User): string {
  const fullName = (user.full_name || user.fullName || user.name || '').trim();
  if (fullName) {
    const parts = fullName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
  }
  const code = (user.username || 'SV').trim();
  return code.slice(0, 2).toUpperCase();
}

type Tabs = {
  Home: undefined;
  Timetable: undefined;
  Scan: undefined;
  History: undefined;
  Leave: undefined;
};

const Tab = createBottomTabNavigator<Tabs>();
type IconName = React.ComponentProps<typeof Ionicons>['name'];

function EmptyScreen({
  icon,
  title,
  description,
}: {
  icon: IconName;
  title: string;
  description: string;
}) {
  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <View style={s.pageHeader}>
        <Text style={s.brand}>SMART CLASSROOM</Text>
        <Text style={s.pageTitle}>{title}</Text>
      </View>
      <View style={s.empty}>
        <View style={s.largeIcon}>
          <Ionicons name={icon} size={42} color={BLUE} />
        </View>
        <Text style={s.sectionTitle}>{title}</Text>
        <Text style={s.emptyDescription}>{description}</Text>
      </View>
    </SafeAreaView>
  );
}

function ScanScreen() {
  return <QRScannerScreen />;
}

type Course = {
  id: number;
  code: string;
  name: string;
  semester_id?: number | null;
  semester_name?: string | null;
  semester_academic_year?: string | null;
  lecturer_username: string | null;
  lecturer_full_name?: string | null;
};
type Semester = {
  id: number;
  code: string;
  name: string;
  academic_year: string;
  is_current: boolean;
  is_active: boolean;
};
type Attendance = {
  course_id: number; course_code: string; course_name: string;
  session_id: number; session_number?: number; total_sessions?: number;
  start_time: string; status: string;
  checked_in_at: string | null;
};

async function getData(path: string, signal: AbortSignal) {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (!token) throw new Error('Phiên đăng nhập không còn. Hãy đăng xuất và đăng nhập lại.');
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` }, signal,
  });
  if (response.status === 401) throw new Error('Phiên đã hết hạn. Hãy đăng xuất và đăng nhập lại.');
  if (response.status === 403) throw new Error('Tài khoản không có quyền xem dữ liệu này.');
  if (!response.ok) throw new Error('Không tải được dữ liệu. Vui lòng thử lại.');
  const result = await response.json();
  return result.data;
}

// Tải khi mở tab; hủy yêu cầu khi rời tab hoặc đăng xuất.
function useStudentData<T>(path: string, field: string) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setLoading(true);
    setError('');
    getData(path, controller.signal).then(data => {
      if (!Array.isArray(data?.[field])) throw new Error('Dữ liệu máy chủ chưa hợp lệ.');
      if (active) setItems(data[field]);
    }).catch(err => {
      if (active) setError(controller.signal.aborted
        ? 'Kết nối quá thời gian. Vui lòng thử lại.'
        : err instanceof Error ? err.message : 'Không kết nối được máy chủ.');
    }).finally(() => {
      clearTimeout(timeout);
      if (active) setLoading(false);
    });
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [path, field, revision]));
  return { items, loading, error, refresh: () => setRevision(value => value + 1) };
}

function DataMessage({ loading, error, empty, onRetry }: {
  loading: boolean; error: string; empty: string; onRetry: () => void;
}) {
  if (loading) return <ActivityIndicator color={BLUE} style={{ margin: 16 }} />;
  if (error) return <View style={s.dataCard}>
    <Text style={s.errorText}>{error}</Text>
    <Pressable onPress={onRetry}><Text style={s.retryText}>Thử lại</Text></Pressable>
  </View>;
  return <Text style={s.actionSubtitle}>{empty}</Text>;
}

const statusLabels: Record<string, { label: string; color: string; bg: string }> = {
  PRESENT: { label: 'Có mặt', color: '#15803D', bg: '#DCFCE7' },
  LATE: { label: 'Đi muộn', color: '#A16207', bg: '#FEF9C3' },
  EXCUSED: { label: 'Nghỉ có phép', color: '#2563EB', bg: '#EFF6FF' },
  ABSENT: { label: 'Vắng', color: '#B91C1C', bg: '#FEE2E2' },
  INVALID_LOCATION: { label: 'Không hợp lệ vị trí', color: '#C2410C', bg: '#FFEDD5' },
};
function dateLabel(value: string | null) {
  if (!value) return 'Chưa có thời gian';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Thời gian không hợp lệ' : date.toLocaleString('vi-VN');
}

function HistoryScreen() {
  const { items, loading, error, refresh } = useStudentData<Attendance>('/reports/me', 'history');
  const [courseId, setCourseId] = useState<number | null>(null);
  const courses = Array.from(new Map(items.map(item => [item.course_id, {
    id: item.course_id, name: item.course_name, code: item.course_code,
  }])).values());
  const selected = courses.some(course => course.id === courseId) ? courseId : null;
  const visible = selected === null ? items : items.filter(item => item.course_id === selected);
  return <SafeAreaView style={s.screen} edges={['top']}>
    <ScrollView contentContainerStyle={s.homeContent}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={BLUE} />}>
      <Text style={s.brand}>SMART CLASSROOM</Text>
      <Text style={s.pageTitle}>Lịch sử điểm danh</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Pressable style={[s.filter, selected === null && s.filterActive]} onPress={() => setCourseId(null)}>
          <Text style={{ color: selected === null ? 'white' : BLUE }}>Tất cả</Text>
        </Pressable>
        {courses.map(course => <Pressable key={course.id}
          accessibilityLabel={`Lọc môn ${course.name}`}
          style={[s.filter, selected === course.id && s.filterActive]} onPress={() => setCourseId(course.id)}>
          <Text style={{ color: selected === course.id ? 'white' : BLUE }}>{course.code}</Text>
        </Pressable>)}
      </ScrollView>
      {loading || error || !visible.length ? <DataMessage loading={loading} error={error}
        empty="Chưa có lịch sử điểm danh." onRetry={refresh} /> : visible.map(item => {
        const normalizedStatus = (item.status || '').trim().toUpperCase();
        const status = statusLabels[normalizedStatus] ?? { label: 'Chưa xác định', color: '#667085', bg: '#F3F4F6' };
        const buoiLabel = item.session_number
          ? `Buổi ${item.session_number}${item.total_sessions ? ` / ${item.total_sessions}` : ''}`
          : `Phiên #${item.session_id}`;
        return <View key={`${item.session_id}-${item.course_id}`} style={s.dataCard}>
          <Text style={s.actionTitle}>{item.course_name}</Text>
          <Text style={s.actionSubtitle}>{item.course_code} · {buoiLabel}</Text>
          <Text style={s.actionSubtitle}>Thời gian: {dateLabel(item.start_time)}</Text>
          {normalizedStatus === 'EXCUSED' ? (
            item.checked_in_at && <Text style={s.actionSubtitle}>Duyệt phép lúc: {dateLabel(item.checked_in_at)}</Text>
          ) : (
            item.checked_in_at && <Text style={s.actionSubtitle}>Điểm danh lúc: {dateLabel(item.checked_in_at)}</Text>
          )}
          <View style={[s.badgePill, { backgroundColor: status.bg }]}>
            <Text style={[s.badgePillText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>;
      })}
    </ScrollView>
  </SafeAreaView>;
}

function HomeScreen({
  user,
  onLogout,
  navigation,
}: {
  user: User;
  onLogout: () => Promise<void>;
  navigation: BottomTabScreenProps<Tabs, 'Home'>['navigation'];
}) {
  const [loggingOut, setLoggingOut] = useState(false);
  const [courseSemesterFilter, setCourseSemesterFilter] = useState<'CURRENT' | 'ALL' | number>('CURRENT');
  const courses = useStudentData<Course>('/courses', 'courses');
  const todaySchedules = useStudentData<ScheduleItem>('/schedules/today', 'schedules');
  const semesters = useStudentData<Semester>('/semesters', 'semesters');
  const currentSemester = semesters.items.find(sem => sem.is_current) || semesters.items[0] || null;
  const activeSemesterTargetId =
    courseSemesterFilter === 'CURRENT'
      ? currentSemester?.id ?? null
      : courseSemesterFilter === 'ALL'
        ? null
        : courseSemesterFilter;
  const visibleCourses = activeSemesterTargetId === null
    ? courses.items
    : courses.items.filter(c => c.semester_id === activeSemesterTargetId || c.semester_id == null);

  const roleLabel =
    user.role === 'STUDENT'
      ? 'Sinh viên'
      : user.role === 'ADMIN'
        ? 'Quản trị viên'
        : 'Giảng viên';

  const displayName = getDisplayName(user);
  const avatarText = getAvatarInitials(user);

  function confirmLogout() {
    Alert.alert('Đăng xuất?', 'Bạn muốn đăng xuất khỏi tài khoản này?', [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          try {
            await onLogout();
          } finally {
            setLoggingOut(false);
          }
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScrollView contentContainerStyle={s.homeContent}
        refreshControl={
          <RefreshControl
            refreshing={courses.loading || todaySchedules.loading || semesters.loading}
            onRefresh={() => {
              courses.refresh();
              todaySchedules.refresh();
              semesters.refresh();
            }}
            tintColor={BLUE}
          />
        }>
        <View style={s.rowBetween}>
          <View style={s.greetingColumn}>
            <Text style={s.brand}>SMART CLASSROOM</Text>
            <Text style={s.greeting}>Chào bạn,</Text>
            <Text style={s.name}>{displayName}</Text>
          </View>
          <View style={s.avatar}>
            <Text style={s.avatarText}>{avatarText}</Text>
          </View>
        </View>

        <View style={s.studentCard}>
          <View style={s.rowBetween}>
            <View style={s.lightBadge}>
              <Ionicons name="school-outline" size={17} color="white" />
              <Text style={s.whiteSmall}>
                {currentSemester
                  ? `${currentSemester.name.toUpperCase()} · ${currentSemester.academic_year}`
                  : 'TÀI KHOẢN HỌC TẬP'}
              </Text>
            </View>
            <Ionicons name="shield-checkmark-outline" size={25} color="#BFD7FF" />
          </View>

          <Text style={s.cardName}>{displayName}</Text>
          <Text style={s.cardSubtitle}>{roleLabel} · ID #{user.id}</Text>

          <View style={s.cardDivider} />
          <View style={s.rowBetween}>
            <Text style={s.cardSubtitle}>
              {user.role === 'STUDENT' ? 'Mã sinh viên (MSSV)' : 'Mã tài khoản'}
            </Text>
            <Text style={s.cardId}>{user.username}</Text>
          </View>
        </View>

        <Text style={s.sectionTitle}>Điểm danh hôm nay</Text>

        <Pressable
          onPress={() => navigation.navigate('Scan')}
          style={({ pressed }) => [
            s.scanCard,
            pressed && s.pressed,
          ]}
        >
          <View style={s.scanIcon}>
            <Ionicons name="qr-code-outline" size={29} color="white" />
          </View>
          <View style={s.flex}>
            <Text style={s.actionTitle}>Quét mã điểm danh</Text>
            <Text style={s.actionSubtitle}>Mở màn hình quét QR</Text>
          </View>
          <Ionicons name="chevron-forward" size={21} color={BLUE} />
        </Pressable>

        <Pressable
          onPress={() => navigation.navigate('History')}
          style={({ pressed }) => [s.historyCard, pressed && s.pressed]}
        >
          <View style={s.smallIcon}>
            <Ionicons name="time-outline" size={25} color={BLUE} />
          </View>
          <View style={s.flex}>
            <Text style={s.actionTitle}>Lịch sử điểm danh</Text>
            <Text style={s.actionSubtitle}>Theo dõi kết quả của bạn</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#98A2B3" />
        </Pressable>

        <Pressable
          onPress={() => navigation.navigate('Leave')}
          style={({ pressed }) => [s.historyCard, pressed && s.pressed]}
        >
          <View style={s.smallIcon}>
            <Ionicons name="document-text-outline" size={25} color={BLUE} />
          </View>
          <View style={s.flex}>
            <Text style={s.actionTitle}>Gửi đơn xin nghỉ phép</Text>
            <Text style={s.actionSubtitle}>Gửi đơn và xem lịch sử xét duyệt</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#98A2B3" />
        </Pressable>

        <View style={s.rowBetween}>
          <Text style={s.sectionTitle}>Lịch học hôm nay</Text>
          <Pressable onPress={() => navigation.navigate('Timetable')}>
            <Text style={s.linkMore}>Xem cả tuần ›</Text>
          </Pressable>
        </View>
        {todaySchedules.loading || todaySchedules.error || !todaySchedules.items.length ? (
          <DataMessage
            loading={todaySchedules.loading}
            error={todaySchedules.error}
            empty="Hôm nay bạn không có ca học nào."
            onRetry={todaySchedules.refresh}
          />
        ) : (
          todaySchedules.items.map((sched) => {
            const isLive = Boolean(sched.active_session_id);
            return (
              <View key={`home-sched-${sched.id}`} style={[s.dataCard, isLive && s.liveCardBorder]}>
                <View style={s.rowBetween}>
                  <Text style={s.schedTimeText}>
                    {sched.start_time} - {sched.end_time}
                    {sched.start_period && sched.end_period ? ` · Tiết ${sched.start_period}-${sched.end_period}` : ''}
                  </Text>
                  {isLive ? (
                    <Pressable
                      onPress={() => navigation.navigate('Scan')}
                      style={({ pressed }) => [s.miniQrBadge, pressed && s.pressed]}
                    >
                      <Ionicons name="qr-code-outline" size={13} color="white" />
                      <Text style={s.miniQrText}>Quét QR</Text>
                    </Pressable>
                  ) : null}
                </View>
                <Text style={s.actionTitle}>{sched.course_name}</Text>
                <Text style={s.actionSubtitle}>
                  {sched.course_code} · {sched.classroom_code ? `Phòng ${sched.classroom_code}` : 'Chưa gán phòng'}
                </Text>
              </View>
            );
          })
        )}

        <Text style={s.sectionTitle}>Môn học của bạn</Text>
        {semesters.items.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Pressable
              style={[s.filter, courseSemesterFilter === 'ALL' && s.filterActive]}
              onPress={() => setCourseSemesterFilter('ALL')}
            >
              <Text style={{ color: courseSemesterFilter === 'ALL' ? 'white' : BLUE, fontSize: 12, fontWeight: '600' }}>
                Tất cả kỳ
              </Text>
            </Pressable>
            {semesters.items.map((sem) => {
              const isSelected =
                courseSemesterFilter === sem.id ||
                (courseSemesterFilter === 'CURRENT' && currentSemester?.id === sem.id);
              return (
                <Pressable
                  key={sem.id}
                  style={[s.filter, isSelected && s.filterActive]}
                  onPress={() => setCourseSemesterFilter(sem.is_current ? 'CURRENT' : sem.id)}
                >
                  <Text style={{ color: isSelected ? 'white' : BLUE, fontSize: 12, fontWeight: '600' }}>
                    {sem.name} ({sem.academic_year})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
        {courses.loading || courses.error || !visibleCourses.length
          ? <DataMessage loading={courses.loading} error={courses.error}
              empty="Chưa có môn học nào trong học kỳ này." onRetry={courses.refresh} />
          : visibleCourses.map(course => <View key={course.id} style={s.dataCard}>
              <Text style={s.actionTitle}>{course.name}</Text>
              <Text style={s.actionSubtitle}>
                Mã môn: {course.code}{course.semester_name ? ` · ${course.semester_name} (${course.semester_academic_year})` : ''}
              </Text>
              <Text style={s.actionSubtitle}>
                Giảng viên: {(course.lecturer_full_name || '').trim() || course.lecturer_username || 'Chưa phân công'}
              </Text>
            </View>)}

        <View style={s.tip}>
          <Ionicons name="information-circle-outline" size={21} color={BLUE} />
          <Text style={s.tipText}>
            Khi điểm danh, hãy bật vị trí và kết nối mạng theo yêu cầu của lớp học.
          </Text>
        </View>

        <Pressable
          disabled={loggingOut}
          onPress={confirmLogout}
          style={s.logout}
        >
          <Ionicons name="log-out-outline" size={20} color="#667085" />
          <Text style={s.logoutText}>
            {loggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  async function handleLogin() {
    if (loading) return;

    if (!username.trim() || !password) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tài khoản và mật khẩu.');
      return;
    }

    setLoading(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
        signal: controller.signal,
      });

      const result = await response.json();

      if (!response.ok) {
        Alert.alert(
          'Đăng nhập thất bại',
          response.status === 401
            ? 'Tài khoản hoặc mật khẩu không đúng.'
            : response.status === 429
              ? 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.'
              : 'Máy chủ chưa xử lý được yêu cầu.'
        );
        return;
      }

      const token = result.data?.token;
      const account = result.data?.user;

      if (
        typeof token !== 'string' ||
        !token ||
        typeof account?.id !== 'number' ||
        typeof account?.username !== 'string' ||
        typeof account?.role !== 'string'
      ) {
        Alert.alert('Lỗi dữ liệu', 'Thông tin máy chủ trả về chưa hợp lệ.');
        return;
      }

      if (account.role !== 'STUDENT') {
        Alert.alert('Tài khoản sinh viên', 'Vui lòng đăng nhập bằng tài khoản sinh viên.');
        return;
      }

      try {
        await SecureStore.setItemAsync(TOKEN_KEY, token);
      } catch {
        Alert.alert('Lỗi lưu phiên', 'Không lưu được token. Vui lòng thử lại.');
        return;
      }

      setPassword('');
      setShowPassword(false);
      setUser(account);
    } catch (err) {
      Alert.alert(
        'Lỗi kết nối máy chủ',
        `Không thể kết nối đến máy chủ (${API_URL}).\n\nVui lòng kiểm tra:\n1. Server Backend đã chạy (npm run dev)\n2. Điện thoại và máy tính cùng chung Wi-Fi\n3. Địa chỉ IP trong apiConfig.ts`
      );
    } finally {
      clearTimeout(timeout);
      setLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setPassword('');
      setUser(null);
    } catch {
      Alert.alert('Đăng xuất thất bại', 'Vui lòng thử lại.');
    }
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />

      {user ? (
        <NavigationContainer>
          <Tab.Navigator
            screenOptions={({ route }) => ({
              headerShown: false,
              tabBarActiveTintColor: BLUE,
              tabBarInactiveTintColor: '#98A2B3',
              tabBarHideOnKeyboard: true,
              tabBarStyle: {
                backgroundColor: 'white',
                borderTopColor: '#EDF0F5',
              },
              tabBarLabelStyle: {
                fontSize: 11,
                fontWeight: '600',
              },
              tabBarIcon: ({ focused, color, size }) => {
                const icons: Record<keyof Tabs, IconName> = {
                  Home: focused ? 'home' : 'home-outline',
                  Timetable: focused ? 'calendar' : 'calendar-outline',
                  Scan: 'qr-code-outline',
                  History: focused ? 'time' : 'time-outline',
                  Leave: focused ? 'document-text' : 'document-text-outline',
                };

                return (
                  <Ionicons
                    name={icons[route.name]}
                    size={size}
                    color={color}
                  />
                );
              },
            })}
          >
            <Tab.Screen name="Home" options={{ title: 'Trang chủ' }}>
              {({ navigation }) => (
                <HomeScreen
                  user={user}
                  onLogout={handleLogout}
                  navigation={navigation}
                />
              )}
            </Tab.Screen>
            <Tab.Screen name="Timetable" options={{ title: 'Lịch học' }}>
              {({ navigation }) => (
                <TimetableScreen onOpenScan={() => navigation.navigate('Scan')} />
              )}
            </Tab.Screen>
            <Tab.Screen
              name="Scan"
              component={ScanScreen}
              options={{ title: 'Quét QR' }}
            />
            <Tab.Screen
              name="History"
              component={HistoryScreen}
              options={{ title: 'Lịch sử' }}
            />
            <Tab.Screen
              name="Leave"
              component={LeaveRequestsScreen}
              options={{ title: 'Đơn nghỉ' }}
            />
          </Tab.Navigator>
        </NavigationContainer>
      ) : (
        <SafeAreaView style={s.screen}>
          <KeyboardAvoidingView
            style={s.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <ScrollView
              contentContainerStyle={s.loginContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={s.logo}>
                <Ionicons name="school" size={34} color="white" />
              </View>
              <Text style={s.brand}>SMART CLASSROOM</Text>
              <Text style={s.loginTitle}>Lớp học thông minh.{'\n'}Khởi đầu từ bạn.</Text>
              <Text style={s.loginSubtitle}>
                Đăng nhập tài khoản sinh viên để bắt đầu.
              </Text>

              <View style={s.form}>
                <Text style={s.label}>Tài khoản</Text>
                <View style={s.inputRow}>
                  <Ionicons name="person-outline" size={20} color="#98A2B3" />
                  <TextInput
                    style={s.input}
                    placeholder="Tên đăng nhập"
                    placeholderTextColor="#98A2B3"
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="username"
                    editable={!loading}
                  />
                </View>

                <Text style={s.label}>Mật khẩu</Text>
                <View style={s.inputRow}>
                  <Ionicons name="lock-closed-outline" size={20} color="#98A2B3" />
                  <TextInput
                    style={s.input}
                    placeholder="Nhập mật khẩu"
                    placeholderTextColor="#98A2B3"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    textContentType="password"
                    editable={!loading}
                    onSubmitEditing={handleLogin}
                  />
                  <Pressable
                    accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    onPress={() => setShowPassword(!showPassword)}
                    hitSlop={10}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={21}
                      color="#667085"
                    />
                  </Pressable>
                </View>

                <Pressable
                  disabled={loading}
                  onPress={handleLogin}
                  style={({ pressed }) => [
                    s.loginButton,
                    (pressed || loading) && s.pressed,
                  ]}
                >
                  {loading ? (
                    <ActivityIndicator color="white" />
                  ) : (
                    <>
                      <Text style={s.buttonText}>Đăng nhập</Text>
                      <Ionicons name="arrow-forward" size={20} color="white" />
                    </>
                  )}
                </Pressable>
              </View>

              <View style={s.footer}>
                <Ionicons name="shield-checkmark-outline" size={16} color="#98A2B3" />
                <Text style={s.footerText}>Hệ thống điểm danh thông minh</Text>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  dataCard: { backgroundColor: 'white', padding: 17, borderRadius: 18, gap: 6 },
  liveCardBorder: { borderWidth: 1.5, borderColor: '#10B981' },
  linkMore: { color: BLUE, fontSize: 13, fontWeight: '700' },
  schedTimeText: { color: BLUE, fontSize: 12, fontWeight: '700' },
  miniQrBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  miniQrText: { color: 'white', fontSize: 11, fontWeight: '700' },
  errorText: { color: '#B91C1C', fontSize: 14, lineHeight: 21 },
  retryText: { color: BLUE, fontWeight: '700', paddingVertical: 10 },
  statusText: { fontSize: 13, fontWeight: '700', marginTop: 8 },
  badgePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginTop: 6,
  },
  badgePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filter: { paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20, backgroundColor: '#E8F0FF', marginRight: 8 },
  filterActive: { backgroundColor: BLUE },
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
  pressed: { opacity: 0.7 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brand: {
    color: BLUE,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
  },
  loginContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 26,
    paddingVertical: 40,
  },
  logo: {
    width: 66,
    height: 66,
    borderRadius: 22,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  loginTitle: {
    color: '#14213A',
    fontSize: 30,
    lineHeight: 39,
    fontWeight: '800',
    letterSpacing: -0.8,
    marginTop: 15,
  },
  loginSubtitle: {
    color: '#7A8496',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 12,
    marginBottom: 28,
  },
  form: {
    backgroundColor: 'white',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#EDF0F6',
  },
  label: {
    color: '#344054',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 9,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F9FC',
    borderWidth: 1,
    borderColor: '#E9EDF4',
    borderRadius: 13,
    paddingHorizontal: 13,
    marginBottom: 19,
    gap: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 15,
    color: '#14213A',
    fontSize: 15,
  },
  loginButton: {
    minHeight: 52,
    backgroundColor: BLUE,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 3,
  },
  buttonText: { color: 'white', fontSize: 15, fontWeight: '700' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 26,
  },
  footerText: { color: '#98A2B3', fontSize: 11 },
  homeContent: { padding: 24, gap: 20, paddingBottom: 30 },
  greetingColumn: { flex: 1, minWidth: 0 },
  greeting: { color: '#7A8496', fontSize: 14, marginTop: 17 },
  name: {
    color: '#14213A',
    fontSize: 26,
    fontWeight: '800',
    marginTop: 3,
  },
  avatar: {
    flexShrink: 0,
    width: 48,
    height: 48,
    borderRadius: 17,
    backgroundColor: '#E8F0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: BLUE, fontSize: 18, fontWeight: '700' },
  studentCard: {
    backgroundColor: '#1765EE',
    borderRadius: 24,
    padding: 22,
    marginTop: 4,
  },
  lightBadge: { flex: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 7 },
  whiteSmall: {
    flexShrink: 1,
    color: '#DFEBFF',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
  },
  cardName: {
    color: 'white',
    fontSize: 25,
    fontWeight: '700',
    marginTop: 26,
  },
  cardSubtitle: { color: '#D4E3FF', fontSize: 12, marginTop: 5 },
  cardDivider: {
    height: 1,
    backgroundColor: '#FFFFFF30',
    marginTop: 22,
    marginBottom: 13,
  },
  cardId: { color: 'white', fontSize: 13, fontWeight: '600' },
  sectionTitle: { color: '#14213A', fontSize: 18, fontWeight: '700' },
  scanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#EAF1FF',
    borderWidth: 1,
    borderColor: '#DCE8FF',
    borderRadius: 20,
    padding: 17,
  },
  scanIcon: {
    width: 54,
    height: 54,
    borderRadius: 17,
    backgroundColor: BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: { color: '#14213A', fontSize: 15, fontWeight: '700' },
  actionSubtitle: {
    color: '#7A8496',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    padding: 17,
    borderRadius: 20,
    gap: 14,
  },
  smallIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#F0F5FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  tipText: { flex: 1, color: '#7A8496', fontSize: 12, lineHeight: 19 },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
  },
  logoutText: { color: '#667085', fontSize: 13, fontWeight: '600' },
  pageHeader: { padding: 24, gap: 14 },
  pageTitle: { color: '#14213A', fontSize: 27, fontWeight: '800' },
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 35,
    paddingBottom: 70,
    gap: 17,
  },
  largeIcon: {
    width: 92,
    height: 92,
    borderRadius: 30,
    backgroundColor: '#E8F0FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 7,
  },
  emptyDescription: {
    color: '#7A8496',
    fontSize: 14,
    lineHeight: 23,
    textAlign: 'center',
  },
});