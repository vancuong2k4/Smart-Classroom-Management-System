import { createContext, useContext } from 'react';

export const SemesterContext = createContext({
  semesters: [],
  currentSemester: null,
  selectedSemesterId: 'ALL',
  selectedSemester: null,
  loadingSemesters: false,
  selectSemester: () => {},
  refreshSemesters: async () => [],
});

export const useSemester = () => useContext(SemesterContext);
