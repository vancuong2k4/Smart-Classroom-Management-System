import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from './apiConfig';

const BLUE = '#1765EE';
const TOKEN_KEY = 'smartclass_token';

export type ScheduleItem = {
  id: number;
  course_id: number;
  course_code: string;
  course_name: string;
  semester_id?: number | null;
  semester_name?: string | null;
  semester_academic_year?: string | null;
  semester_is_current?: boolean;
  lecturer_username: string | null;
  lecturer_full_name?: string | null;
  classroom_id: number | null;
  classroom_code?: string | null;
  classroom_name?: string | null;
  classroom_building?: string | null;
  classroom_floor?: number | null;
  classroom_wifi_name?: string | null;
  day_of_week: number;
  start_time: string;
  end_time: string;
  start_period?: number | null;
  end_period?: number | null;
  effective_from?: string | null;
  effective_to?: string | null;
  note?: string | null;
  is_active: boolean;
  active_session_id?: number | null;
  active_session_number?: number | null;
  today_session_id?: number | null;
  today_session_status?: string | null;
  time_state?: 'UPCOMING' | 'ONGOING' | 'FINISHED';
  my_attendance_status?: string | null;
};

type Semester = {
  id: number;
  code: string;
  name: string;
  academic_year: string;
  is_current: boolean;
};

type TodayMeta = {
  date: string;
  day_of_week: number;
  day_label: string;
  current_time: string;
};

const DAYS: { value: number; short: string; label: string }[] = [
  { value: 1, short: 'T2', label: 'Thứ 2' },
  { value: 2, short: 'T3', label: 'Thứ 3' },
  { value: 3, short: 'T4', label: 'Thứ 4' },
  { value: 4, short: 'T5', label: 'Thứ 5' },
  { value: 5, short: 'T6', label: 'Thứ 6' },
  { value: 6, short: 'T7', label: 'Thứ 7' },
  { value: 7, short: 'CN', label: 'Chủ nhật' },
];

const DAY_LABEL_MAP: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
};

const ATTENDANCE_BADGE: Record<string, { label: string; color: string; bg: string }> = {
  PRESENT: { label: 'Đã điểm danh · Có mặt', color: '#15803D', bg: '#DCFCE7' },
  LATE: { label: 'Đã điểm danh · Đi muộn', color: '#A16207', bg: '#FEF9C3' },
  EXCUSED: { label: 'Nghỉ có phép', color: '#2563EB', bg: '#EFF6FF' },
  ABSENT: { label: 'Vắng', color: '#B91C1C', bg: '#FEE2E2' },
  INVALID_LOCATION: { label: 'Lỗi vị trí / IP', color: '#C2410C', bg: '#FFEDD5' },
};

function formatDateVi(yyyyMmDd: string | undefined | null): string {
  if (!yyyyMmDd) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(yyyyMmDd);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : yyyyMmDd;
}

async function fetchAuthorized(path: string, signal: AbortSignal) {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (!token) throw new Error('Phiên đăng nhập không còn. Hãy đăng xuất và đăng nhập lại.');

  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (response.status === 401) throw new Error('Phiên đã hết hạn. Hãy đăng xuất và đăng nhập lại.');
  if (response.status === 403) throw new Error('Tài khoản không có quyền xem dữ liệu này.');
  if (!response.ok) throw new Error('Không tải được thời khóa biểu. Vui lòng thử lại.');
  const json = await response.json();
  return json.data;
}

export default function TimetableScreen({
  onOpenScan,
}: {
  onOpenScan: () => void;
}) {
  const [viewMode, setViewMode] = useState<'today' | 'week'>('today');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [semesterFilter, setSemesterFilter] = useState<'CURRENT' | 'ALL' | number>('CURRENT');
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [todayMeta, setTodayMeta] = useState<TodayMeta | null>(null);
  const [todaySchedules, setTodaySchedules] = useState<ScheduleItem[]>([]);
  const [weeklySchedules, setWeeklySchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      let active = true;
      const timeout = setTimeout(() => controller.abort(), 15000);

      setLoading(true);
      setError('');

      Promise.all([
        fetchAuthorized('/schedules/today', controller.signal),
        fetchAuthorized('/schedules', controller.signal),
        fetchAuthorized('/semesters', controller.signal).catch(() => ({ semesters: [] })),
      ])
        .then(([todayData, weekData, semData]) => {
          if (!active) return;
          setTodayMeta(todayData?.today ?? null);
          setTodaySchedules(Array.isArray(todayData?.schedules) ? todayData.schedules : []);
          setWeeklySchedules(Array.isArray(weekData?.schedules) ? weekData.schedules : []);
          setSemesters(Array.isArray(semData?.semesters) ? semData.semesters : []);
        })
        .catch((err) => {
          if (!active) return;
          setError(
            controller.signal.aborted
              ? 'Kết nối quá thời gian. Vui lòng thử lại.'
              : err instanceof Error
                ? err.message
                : 'Không kết nối được máy chủ.'
          );
        })
        .finally(() => {
          clearTimeout(timeout);
          if (active) setLoading(false);
        });

      return () => {
        active = false;
        clearTimeout(timeout);
        controller.abort();
      };
    }, [revision])
  );

  const currentSemester = semesters.find((sem) => sem.is_current) || semesters[0] || null;
  const activeSemesterTargetId =
    semesterFilter === 'CURRENT'
      ? currentSemester?.id ?? null
      : semesterFilter === 'ALL'
        ? null
        : semesterFilter;

  const semesterFilteredWeekly =
    activeSemesterTargetId === null
      ? weeklySchedules
      : weeklySchedules.filter(
          (item) => item.semester_id === activeSemesterTargetId || item.semester_id == null
        );

  const visibleWeekly =
    selectedDay === null
      ? semesterFilteredWeekly
      : semesterFilteredWeekly.filter((item) => item.day_of_week === selectedDay);

  const renderScheduleCard = (item: ScheduleItem, isTodayContext: boolean) => {
    const isLive = Boolean(item.active_session_id);
    const lecturerName =
      (item.lecturer_full_name || '').trim() || item.lecturer_username || 'Chưa phân công';
    const attStatus = item.my_attendance_status
      ? ATTENDANCE_BADGE[item.my_attendance_status.toUpperCase()]
      : null;

    const timeStateInfo =
      item.time_state === 'ONGOING'
        ? { label: 'Đang diễn ra', color: '#15803D', bg: '#DCFCE7' }
        : item.time_state === 'UPCOMING'
          ? { label: 'Sắp tới', color: '#1D4ED8', bg: '#EFF6FF' }
          : item.time_state === 'FINISHED'
            ? { label: 'Đã kết thúc', color: '#64748B', bg: '#F1F5F9' }
            : null;

    return (
      <View
        key={`${isTodayContext ? 'td' : 'wk'}-${item.id}`}
        style={[
          st.card,
          isLive && st.cardLive,
        ]}
      >
        <View style={st.cardTopRow}>
          <View style={st.timePill}>
            <Ionicons name="time-outline" size={14} color={BLUE} />
            <Text style={st.timePillText}>
              {item.start_time} - {item.end_time}
            </Text>
            {item.start_period && item.end_period ? (
              <Text style={st.periodText}>
                (Tiết {item.start_period}-{item.end_period})
              </Text>
            ) : null}
          </View>

          {isTodayContext && timeStateInfo ? (
            <View style={[st.stateBadge, { backgroundColor: timeStateInfo.bg }]}>
              <Text style={[st.stateBadgeText, { color: timeStateInfo.color }]}>
                {timeStateInfo.label}
              </Text>
            </View>
          ) : (
            <View style={st.dayBadge}>
              <Text style={st.dayBadgeText}>
                {DAY_LABEL_MAP[item.day_of_week] || `Thứ ${item.day_of_week}`}
              </Text>
            </View>
          )}
        </View>

        <View style={st.courseBlock}>
          <Text style={st.courseCode}>{item.course_code}</Text>
          <Text style={st.courseName}>{item.course_name}</Text>
        </View>

        <View style={st.metaList}>
          <View style={st.metaRow}>
            <Ionicons name="location-outline" size={15} color="#059669" />
            <Text style={st.metaText}>
              {item.classroom_code
                ? `${item.classroom_code} - ${item.classroom_name || ''}${
                    item.classroom_building ? ` · ${item.classroom_building}` : ''
                  }${item.classroom_floor != null ? ` (Tầng ${item.classroom_floor})` : ''}`
                : 'Chưa gán phòng học'}
            </Text>
          </View>

          {item.classroom_wifi_name ? (
            <View style={st.metaRow}>
              <Ionicons name="wifi-outline" size={15} color="#0284C7" />
              <Text style={st.metaText}>Wi-Fi lớp: {item.classroom_wifi_name}</Text>
            </View>
          ) : null}

          <View style={st.metaRow}>
            <Ionicons name="person-outline" size={15} color="#667085" />
            <Text style={st.metaText}>GV: {lecturerName}</Text>
          </View>

          {item.note ? (
            <View style={st.noteBox}>
              <Text style={st.noteText}>{item.note}</Text>
            </View>
          ) : null}
        </View>

        {isTodayContext && attStatus ? (
          <View style={[st.attBanner, { backgroundColor: attStatus.bg }]}>
            <Ionicons name="checkmark-circle" size={17} color={attStatus.color} />
            <Text style={[st.attBannerText, { color: attStatus.color }]}>{attStatus.label}</Text>
          </View>
        ) : isLive ? (
          <Pressable
            onPress={onOpenScan}
            style={({ pressed }) => [st.scanNowBtn, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name="qr-code-outline" size={18} color="white" />
            <Text style={st.scanNowText}>
              Đang mở điểm danh (Buổi {item.active_session_number || 1}) · Quét QR ngay
            </Text>
          </Pressable>
        ) : isTodayContext && (item.today_session_status === 'CLOSED' || item.today_session_status === 'EXPIRED') ? (
          <View style={st.closedPill}>
            <Text style={st.closedPillText}>Phiên điểm danh hôm nay đã đóng</Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={st.content}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => setRevision((v) => v + 1)}
            tintColor={BLUE}
          />
        }
      >
        <View style={st.headerRow}>
          <View style={st.flex}>
            <Text style={st.brand}>SMART CLASSROOM</Text>
            <Text style={st.pageTitle}>Thời khóa biểu</Text>
          </View>
          {todayMeta ? (
            <View style={st.todayChip}>
              <Ionicons name="calendar-outline" size={14} color={BLUE} />
              <Text style={st.todayChipText}>
                {todayMeta.day_label}, {formatDateVi(todayMeta.date)}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Segment Switcher: Hôm nay / Cả tuần */}
        <View style={st.segmentWrap}>
          <Pressable
            onPress={() => setViewMode('today')}
            style={[st.segmentBtn, viewMode === 'today' && st.segmentBtnActive]}
          >
            <Text style={[st.segmentText, viewMode === 'today' && st.segmentTextActive]}>
              Hôm nay ({todaySchedules.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setViewMode('week')}
            style={[st.segmentBtn, viewMode === 'week' && st.segmentBtnActive]}
          >
            <Text style={[st.segmentText, viewMode === 'week' && st.segmentTextActive]}>
              Cả tuần ({semesterFilteredWeekly.length})
            </Text>
          </Pressable>
        </View>

        {/* Bộ lọc Học kỳ khi xem Cả tuần (nếu có nhiều hơn 1 học kỳ) */}
        {viewMode === 'week' && semesters.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.dayScroll}>
            <Pressable
              onPress={() => setSemesterFilter('ALL')}
              style={[st.dayFilterChip, semesterFilter === 'ALL' && st.dayFilterChipActive]}
            >
              <Text style={[st.dayFilterText, semesterFilter === 'ALL' && st.dayFilterTextActive]}>
                Tất cả kỳ
              </Text>
            </Pressable>
            {semesters.map((sem) => {
              const isSelected =
                semesterFilter === sem.id ||
                (semesterFilter === 'CURRENT' && currentSemester?.id === sem.id);
              return (
                <Pressable
                  key={`wk-sem-${sem.id}`}
                  onPress={() => setSemesterFilter(sem.is_current ? 'CURRENT' : sem.id)}
                  style={[st.dayFilterChip, isSelected && st.dayFilterChipActive]}
                >
                  <Text style={[st.dayFilterText, isSelected && st.dayFilterTextActive]}>
                    {sem.name} ({sem.academic_year})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Day filter chips khi xem Cả tuần */}
        {viewMode === 'week' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.dayScroll}>
            <Pressable
              onPress={() => setSelectedDay(null)}
              style={[st.dayFilterChip, selectedDay === null && st.dayFilterChipActive]}
            >
              <Text style={[st.dayFilterText, selectedDay === null && st.dayFilterTextActive]}>
                Tất cả
              </Text>
            </Pressable>
            {DAYS.map((day) => {
              const isSelected = selectedDay === day.value;
              const isToday = todayMeta?.day_of_week === day.value;
              return (
                <Pressable
                  key={day.value}
                  onPress={() => setSelectedDay(day.value)}
                  style={[st.dayFilterChip, isSelected && st.dayFilterChipActive]}
                >
                  <Text style={[st.dayFilterText, isSelected && st.dayFilterTextActive]}>
                    {day.short}
                    {isToday ? ' •' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {loading && !todaySchedules.length && !weeklySchedules.length ? (
          <View style={st.centerBox}>
            <ActivityIndicator color={BLUE} size="large" />
            <Text style={st.mutedText}>Đang tải thời khóa biểu...</Text>
          </View>
        ) : error ? (
          <View style={st.errorCard}>
            <Ionicons name="alert-circle-outline" size={24} color="#B91C1C" />
            <Text style={st.errorText}>{error}</Text>
            <Pressable onPress={() => setRevision((v) => v + 1)} style={st.retryBtn}>
              <Text style={st.retryText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : viewMode === 'today' ? (
          todaySchedules.length === 0 ? (
            <View style={st.emptyCard}>
              <Ionicons name="sunny-outline" size={38} color={BLUE} />
              <Text style={st.emptyTitle}>Hôm nay bạn không có lịch học</Text>
              <Text style={st.emptyDesc}>
                Chuyển sang tab "Cả tuần" để xem toàn bộ lịch học các môn bạn đã đăng ký.
              </Text>
            </View>
          ) : (
            <View style={st.listGap}>
              {todaySchedules.map((item) => renderScheduleCard(item, true))}
            </View>
          )
        ) : visibleWeekly.length === 0 ? (
          <View style={st.emptyCard}>
            <Ionicons name="calendar-clear-outline" size={38} color="#98A2B3" />
            <Text style={st.emptyTitle}>Không có ca học nào</Text>
            <Text style={st.emptyDesc}>
              {selectedDay
                ? `Bạn không có lịch học vào ${DAY_LABEL_MAP[selectedDay]}.`
                : 'Các môn học của bạn chưa được giảng viên xếp thời khóa biểu.'}
            </Text>
          </View>
        ) : (
          <View style={st.listGap}>
            {visibleWeekly.map((item) => renderScheduleCard(item, false))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { padding: 20, gap: 16, paddingBottom: 32 },
  flex: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  brand: {
    color: BLUE,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
  },
  pageTitle: {
    color: '#14213A',
    fontSize: 27,
    fontWeight: '800',
    marginTop: 4,
  },
  todayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E8F0FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  todayChipText: { color: BLUE, fontSize: 12, fontWeight: '700' },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: '#E9EEF7',
    padding: 4,
    borderRadius: 14,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: 'white',
  },
  segmentText: { color: '#667085', fontSize: 13, fontWeight: '700' },
  segmentTextActive: { color: BLUE },
  dayScroll: { gap: 8, paddingVertical: 2 },
  dayFilterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#E8F0FF',
  },
  dayFilterChipActive: { backgroundColor: BLUE },
  dayFilterText: { color: BLUE, fontSize: 13, fontWeight: '700' },
  dayFilterTextActive: { color: 'white' },
  listGap: { gap: 14 },
  card: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#EDF0F6',
  },
  cardLive: {
    borderColor: '#10B981',
    borderWidth: 1.5,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  timePill: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  timePillText: { color: BLUE, fontSize: 13, fontWeight: '800' },
  periodText: { color: '#667085', fontSize: 12, fontWeight: '600' },
  stateBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  stateBadgeText: { fontSize: 11, fontWeight: '700' },
  dayBadge: { backgroundColor: '#F0F5FF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  dayBadgeText: { color: BLUE, fontSize: 12, fontWeight: '700' },
  courseBlock: { gap: 3 },
  courseCode: { color: '#475467', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  courseName: { color: '#14213A', fontSize: 16, fontWeight: '800' },
  metaList: { gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  metaText: { flex: 1, color: '#475467', fontSize: 13 },
  noteBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 2,
  },
  noteText: { color: '#64748B', fontSize: 12, fontStyle: 'italic' },
  attBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  attBannerText: { fontSize: 13, fontWeight: '700' },
  scanNowBtn: {
    backgroundColor: '#059669',
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  scanNowText: { color: 'white', fontSize: 13, fontWeight: '700' },
  closedPill: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  closedPillText: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  centerBox: { paddingVertical: 40, alignItems: 'center', gap: 10 },
  mutedText: { color: '#667085', fontSize: 13 },
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    gap: 10,
  },
  errorText: { color: '#B91C1C', fontSize: 13, textAlign: 'center' },
  retryBtn: {
    backgroundColor: BLUE,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
  },
  retryText: { color: 'white', fontSize: 13, fontWeight: '700' },
  emptyCard: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#EDF0F6',
  },
  emptyTitle: { color: '#14213A', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptyDesc: { color: '#667085', fontSize: 13, lineHeight: 20, textAlign: 'center' },
});
