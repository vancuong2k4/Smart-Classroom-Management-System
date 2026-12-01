import { useState, useEffect, useCallback, useMemo } from 'react';
import axiosClient from '../api/axiosClient';
import { SemesterContext } from './semesterContextValue';

const STORAGE_KEY = 'scms_selected_semester';

export default function SemesterProvider({ token, children }) {
  const [semesters, setSemesters] = useState([]);
  const [currentSemester, setCurrentSemester] = useState(null);
  const [selectedSemesterId, setSelectedSemesterId] = useState(() => {
    return localStorage.getItem(STORAGE_KEY) || '';
  });
  const [loadingSemesters, setLoadingSemesters] = useState(false);

  const selectSemester = useCallback((nextId) => {
    const val = nextId ? String(nextId) : 'ALL';
    setSelectedSemesterId(val);
    try {
      localStorage.setItem(STORAGE_KEY, val);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const refreshSemesters = useCallback(async (preferredId = null) => {
    if (!token) {
      setSemesters([]);
      setCurrentSemester(null);
      return [];
    }

    setLoadingSemesters(true);
    try {
      const res = await axiosClient.get('/semesters');
      const payload = res.data || res || {};
      const list = Array.isArray(payload.semesters) ? payload.semesters : [];
      const cur =
        payload.current_semester ||
        list.find((s) => s.is_current) ||
        list[0] ||
        null;

      setSemesters(list);
      setCurrentSemester(cur);

      setSelectedSemesterId((prev) => {
        if (preferredId) {
          const val = String(preferredId);
          localStorage.setItem(STORAGE_KEY, val);
          return val;
        }
        const stored = prev || localStorage.getItem(STORAGE_KEY);
        if (stored === 'ALL') return 'ALL';
        if (stored && list.some((s) => String(s.id) === String(stored))) {
          return String(stored);
        }
        const fallback = cur ? String(cur.id) : 'ALL';
        localStorage.setItem(STORAGE_KEY, fallback);
        return fallback;
      });

      return list;
    } catch (err) {
      console.warn('Không tải được danh sách học kỳ:', err);
      return [];
    } finally {
      setLoadingSemesters(false);
    }
  }, [token]);

  useEffect(() => {
    let isMounted = true;
    const init = async () => {
      await Promise.resolve();
      if (isMounted) {
        await refreshSemesters();
      }
    };
    init();
    return () => {
      isMounted = false;
    };
  }, [refreshSemesters]);

  const selectedSemester = useMemo(() => {
    if (selectedSemesterId === 'ALL') return null;
    return (
      semesters.find((s) => String(s.id) === String(selectedSemesterId)) ||
      currentSemester ||
      null
    );
  }, [semesters, selectedSemesterId, currentSemester]);

  const value = useMemo(
    () => ({
      semesters,
      currentSemester,
      selectedSemesterId: selectedSemesterId || (currentSemester ? String(currentSemester.id) : 'ALL'),
      selectedSemester,
      loadingSemesters,
      selectSemester,
      refreshSemesters,
    }),
    [
      semesters,
      currentSemester,
      selectedSemesterId,
      selectedSemester,
      loadingSemesters,
      selectSemester,
      refreshSemesters,
    ]
  );

  return (
    <SemesterContext.Provider value={value}>
      {children}
    </SemesterContext.Provider>
  );
}
