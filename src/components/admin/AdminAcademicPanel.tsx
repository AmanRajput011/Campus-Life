import React, { useMemo, useState } from 'react';
import { BookOpen, Edit3, Loader2, Plus, Save, Search, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import {
  FIRST_YEAR_RESOURCE_GROUP_OPTIONS,
  formatSemesterOptionLabel,
  formatUnitLabel,
  getCleanUnitTitle,
  getFirstYearGroupLabel,
  isFirstYearContext,
  resolveSubjectCategory,
  SUBJECT_CATEGORY_LABELS,
  type AcademicTree,
  type StudentFirstYearGroup,
  type SubjectCategory,
  type SubjectItem,
} from '../../lib/types.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface AdminAcademicPanelProps {
  academicTree: AcademicTree | null;
  subjects: SubjectItem[];
  canManageStructure: boolean;
  canDeleteUniversity: boolean;
  onRefresh: () => Promise<void>;
  refreshAcademicTree: () => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type SubTab = 'universities' | 'courses' | 'branches' | 'years' | 'subjects';

interface DeleteTarget {
  label: string;
  endpoint: string;
}

export const AdminAcademicPanel: React.FC<AdminAcademicPanelProps> = ({
  academicTree,
  subjects,
  canManageStructure,
  canDeleteUniversity,
  onRefresh,
  refreshAcademicTree,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('subjects');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [managingUnitsSubjectId, setManagingUnitsSubjectId] = useState<number | null>(null);
  const [unitDrafts, setUnitDrafts] = useState<Record<number, string>>({});
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [savingUnitId, setSavingUnitId] = useState<number | null>(null);

  // University form
  const [editingUnivId, setEditingUnivId] = useState<number | null>(null);
  const [univForm, setUnivForm] = useState({ name: '', shortName: '', code: '', city: '', state: '' });

  // Course form
  const [editingCourseId, setEditingCourseId] = useState<number | null>(null);
  const [courseForm, setCourseForm] = useState({
    universityId: academicTree?.universities[0]?.id || 0,
    name: '',
    shortName: '',
    code: '',
    durationYears: 4,
    totalSemesters: 8,
    hasBranches: true,
    description: '',
  });

  // Branch form
  const [editingBranchId, setEditingBranchId] = useState<number | null>(null);
  const [branchForm, setBranchForm] = useState({
    courseId: academicTree?.courses.find((c) => c.hasBranches)?.id || academicTree?.courses[0]?.id || 0,
    name: '',
    shortName: '',
    code: '',
    description: '',
  });

  // Academic Year & Semester forms
  const [yearCourseFilter, setYearCourseFilter] = useState<number>(academicTree?.courses[0]?.id || 0);
  const [newYearForm, setNewYearForm] = useState({ yearNumber: 1, label: '' });
  const [editingYearId, setEditingYearId] = useState<number | null>(null);
  const [newSemForm, setNewSemForm] = useState({
    academicYearId: 0,
    semesterNumber: 1,
    label: '',
    assignedGroup: '' as '' | StudentFirstYearGroup,
  });
  const [editingSemId, setEditingSemId] = useState<number | null>(null);

  // Subject form
  const [editingSubjectId, setEditingSubjectId] = useState<number | null>(null);
  const [subjectCategoryFilter, setSubjectCategoryFilter] = useState<'all' | SubjectCategory>('all');
  const [subjectGroupFilter, setSubjectGroupFilter] = useState<'all' | StudentFirstYearGroup>('all');
  const [subjForm, setSubjForm] = useState({
    universityId: academicTree?.universities[0]?.id || 0,
    courseId: academicTree?.courses[0]?.id || 0,
    academicYearId: 0,
    semesterId: 0,
    name: '',
    code: '',
    credits: 4,
    subjectCategory: 'branch' as SubjectCategory,
    electiveAllBranches: false,
    isSharedFirstYear: false,
    firstYearGroup: 'group_a' as StudentFirstYearGroup,
    branchIds: [] as number[],
    defaultUnitCount: 5,
  });

  const refreshAll = async () => {
    await refreshAcademicTree();
    await onRefresh();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(deleteTarget.endpoint, { method: 'DELETE' });
      showToast(`${deleteTarget.label} removed.`);
      setDeleteTarget(null);
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete item.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // Filtered lists
  const q = search.trim().toLowerCase();
  const univList = useMemo(
    () =>
      (academicTree?.universities || []).filter(
        (u) => !q || u.name.toLowerCase().includes(q) || u.shortName.toLowerCase().includes(q) || u.code.toLowerCase().includes(q),
      ),
    [academicTree, q],
  );
  const courseList = useMemo(
    () =>
      (academicTree?.courses || []).filter(
        (c) => !q || c.name.toLowerCase().includes(q) || c.shortName.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
      ),
    [academicTree, q],
  );
  const branchList = useMemo(
    () =>
      (academicTree?.branches || []).filter(
        (b) => !q || b.name.toLowerCase().includes(q) || b.shortName.toLowerCase().includes(q) || b.code.toLowerCase().includes(q),
      ),
    [academicTree, q],
  );
  const activeYearCourseId = yearCourseFilter || academicTree?.courses[0]?.id || 0;
  const yearsForSelectedCourse = useMemo(
    () => (academicTree?.academicYears || []).filter((y) => y.courseId === activeYearCourseId),
    [academicTree, activeYearCourseId],
  );
  const semsForSelectedCourse = useMemo(
    () => (academicTree?.semesters || []).filter((s) => s.courseId === activeYearCourseId),
    [academicTree, activeYearCourseId],
  );

  const subjCourses = useMemo(
    () => (academicTree?.courses || []).filter((c) => !subjForm.universityId || c.universityId === subjForm.universityId),
    [academicTree, subjForm.universityId],
  );
  const subjSelectedCourse = useMemo(
    () => subjCourses.find((c) => c.id === subjForm.courseId) || null,
    [subjCourses, subjForm.courseId],
  );
  const subjBranches = useMemo(
    () => (academicTree?.branches || []).filter((b) => b.courseId === subjForm.courseId),
    [academicTree, subjForm.courseId],
  );
  const subjYears = useMemo(
    () => (academicTree?.academicYears || []).filter((y) => y.courseId === subjForm.courseId),
    [academicTree, subjForm.courseId],
  );
  const subjSemesters = useMemo(
    () =>
      (academicTree?.semesters || []).filter(
        (s) =>
          s.courseId === subjForm.courseId &&
          (!subjForm.academicYearId || s.academicYearId === subjForm.academicYearId),
      ),
    [academicTree, subjForm.courseId, subjForm.academicYearId],
  );
  const selectedSubjSemester = useMemo(
    () => (academicTree?.semesters || []).find((s) => s.id === subjForm.semesterId) || null,
    [academicTree, subjForm.semesterId],
  );
  const selectedSubjYear = useMemo(() => {
    const yrId = selectedSubjSemester?.academicYearId || subjForm.academicYearId;
    return (academicTree?.academicYears || []).find((y) => y.id === yrId) || null;
  }, [academicTree, selectedSubjSemester, subjForm.academicYearId]);
  const isSubjFormFirstYear = isFirstYearContext({
    yearNumber: selectedSubjYear?.yearNumber ?? null,
    yearLabel: selectedSubjYear?.label ?? null,
    semesterNumber: selectedSubjSemester?.semesterNumber ?? null,
  });

  const filteredSubjects = useMemo(
    () =>
      subjects.filter((s) => {
        const cat = resolveSubjectCategory(s);
        if (subjectCategoryFilter !== 'all' && cat !== subjectCategoryFilter) return false;
        if (subjectGroupFilter !== 'all') {
          if (s.yearNumber !== 1) return false;
          if (s.firstYearGroup !== subjectGroupFilter) return false;
        }
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          (s.courseShortName || '').toLowerCase().includes(q) ||
          SUBJECT_CATEGORY_LABELS[cat].toLowerCase().includes(q)
        );
      }),
    [subjects, q, subjectCategoryFilter, subjectGroupFilter],
  );

  const managedUnitsSubject = useMemo(
    () => subjects.find((s) => s.id === managingUnitsSubjectId) || null,
    [subjects, managingUnitsSubjectId],
  );

  const openUnitEditor = (subject: SubjectItem) => {
    if (managingUnitsSubjectId === subject.id) {
      setManagingUnitsSubjectId(null);
      return;
    }
    const drafts: Record<number, string> = {};
    for (const u of subject.units || []) {
      drafts[u.id] = getCleanUnitTitle(u.unitNumber, u.title) || '';
    }
    setUnitDrafts(drafts);
    setNewUnitTitle('');
    setManagingUnitsSubjectId(subject.id);
  };

  const handleSaveUnitTitle = async (unitId: number, unitNumber: number) => {
    const raw = unitDrafts[unitId] ?? '';
    setSavingUnitId(unitId);
    try {
      await apiRequest(`/api/admin/units/${unitId}`, {
        method: 'PUT',
        body: JSON.stringify({ unitNumber, title: raw }),
      });
      const cleaned = getCleanUnitTitle(unitNumber, raw) || '';
      setUnitDrafts((prev) => ({ ...prev, [unitId]: cleaned }));
      showToast(`${formatUnitLabel(unitNumber, cleaned, ' — ')} saved.`);
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save unit title.', 'error');
    } finally {
      setSavingUnitId(null);
    }
  };

  const handleAddUnit = async (subject: SubjectItem) => {
    const existingNums = (subject.units || []).map((u) => u.unitNumber);
    const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;
    setBusy(true);
    try {
      const res = await apiRequest<{ unit: { id: number; unitNumber: number; title: string } }>(
        '/api/admin/units',
        {
          method: 'POST',
          body: JSON.stringify({
            subjectId: subject.id,
            unitNumber: nextNum,
            title: newUnitTitle.trim(),
          }),
        },
      );
      setNewUnitTitle('');
      if (res.unit) {
        setUnitDrafts((prev) => ({
          ...prev,
          [res.unit.id]: getCleanUnitTitle(res.unit.unitNumber, res.unit.title) || '',
        }));
      }
      showToast(`Unit ${nextNum} added.`);
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add unit.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // Handlers
  const submitUniversity = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editingUnivId) {
        await apiRequest(`/api/admin/universities/${editingUnivId}`, {
          method: 'PUT',
          body: JSON.stringify(univForm),
        });
        showToast('University updated.');
      } else {
        await apiRequest('/api/admin/universities', {
          method: 'POST',
          body: JSON.stringify(univForm),
        });
        showToast('University added successfully.');
      }
      setEditingUnivId(null);
      setUnivForm({ name: '', shortName: '', code: '', city: '', state: '' });
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save university.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const universityId = courseForm.universityId || academicTree?.universities[0]?.id || 0;
    if (!universityId) {
      showToast('Select a university first.', 'error');
      return;
    }
    setBusy(true);
    try {
      if (editingCourseId) {
        await apiRequest(`/api/admin/courses/${editingCourseId}`, {
          method: 'PUT',
          body: JSON.stringify({ ...courseForm, universityId }),
        });
        showToast('Course updated.');
      } else {
        await apiRequest('/api/admin/courses', {
          method: 'POST',
          body: JSON.stringify({ ...courseForm, universityId }),
        });
        showToast('Course created with academic years and semesters.');
      }
      setEditingCourseId(null);
      setCourseForm({
        universityId,
        name: '',
        shortName: '',
        code: '',
        durationYears: 4,
        totalSemesters: 8,
        hasBranches: true,
        description: '',
      });
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save course.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    const courseId = branchForm.courseId || academicTree?.courses[0]?.id || 0;
    if (!courseId) {
      showToast('Select a course first.', 'error');
      return;
    }
    setBusy(true);
    try {
      if (editingBranchId) {
        await apiRequest(`/api/admin/branches/${editingBranchId}`, {
          method: 'PUT',
          body: JSON.stringify({ ...branchForm, courseId }),
        });
        showToast('Branch updated.');
      } else {
        await apiRequest('/api/admin/branches', {
          method: 'POST',
          body: JSON.stringify({ ...branchForm, courseId }),
        });
        showToast('Branch added.');
      }
      setEditingBranchId(null);
      setBranchForm({ courseId, name: '', shortName: '', code: '', description: '' });
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save branch.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeYearCourseId) return;
    setBusy(true);
    try {
      if (editingYearId) {
        await apiRequest(`/api/admin/academic-years/${editingYearId}`, {
          method: 'PUT',
          body: JSON.stringify(newYearForm),
        });
        showToast('Academic year updated.');
      } else {
        await apiRequest('/api/admin/academic-years', {
          method: 'POST',
          body: JSON.stringify({ courseId: activeYearCourseId, ...newYearForm }),
        });
        showToast('Academic year added.');
      }
      setEditingYearId(null);
      setNewYearForm({ yearNumber: 1, label: '' });
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save academic year.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    const academicYearId = newSemForm.academicYearId || yearsForSelectedCourse[0]?.id || 0;
    if (!activeYearCourseId || !academicYearId) {
      showToast('Create or select an academic year first.', 'error');
      return;
    }
    setBusy(true);
    try {
      if (editingSemId) {
        await apiRequest(`/api/admin/semesters/${editingSemId}`, {
          method: 'PUT',
          body: JSON.stringify({
            academicYearId,
            semesterNumber: newSemForm.semesterNumber,
            label: newSemForm.label,
            assignedGroup: newSemForm.assignedGroup || null,
          }),
        });
        showToast('Semester updated.');
      } else {
        await apiRequest('/api/admin/semesters', {
          method: 'POST',
          body: JSON.stringify({
            courseId: activeYearCourseId,
            academicYearId,
            semesterNumber: newSemForm.semesterNumber,
            label: newSemForm.label,
            assignedGroup: newSemForm.assignedGroup || null,
          }),
        });
        showToast('Semester added.');
      }
      setEditingSemId(null);
      setNewSemForm({ academicYearId, semesterNumber: 1, label: '', assignedGroup: '' });
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save semester.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const course = academicTree?.courses.find((c) => c.id === subjForm.courseId);
    const sem = academicTree?.semesters.find((s) => s.id === subjForm.semesterId);
    if (!course || !sem) {
      showToast('Select a valid course and semester.', 'error');
      return;
    }
    const isCommon = subjForm.subjectCategory === 'common';
    const isElectiveAll = subjForm.subjectCategory === 'elective' && subjForm.electiveAllBranches;
    const effectiveBranchIds = isCommon || isElectiveAll ? [] : subjForm.branchIds;

    if (subjSelectedCourse?.hasBranches && subjBranches.length > 0) {
      if (subjForm.subjectCategory === 'branch' && effectiveBranchIds.length === 0) {
        showToast('Please select at least one branch for a branch-specific subject.', 'error');
        return;
      }
      if (subjForm.subjectCategory === 'elective' && !isElectiveAll && effectiveBranchIds.length === 0) {
        showToast('Select applicable branches or mark this elective as open to all branches.', 'error');
        return;
      }
    }

    setBusy(true);
    try {
      const payload = {
        universityId: course.universityId,
        courseId: course.id,
        semesterId: sem.id,
        name: subjForm.name,
        code: subjForm.code,
        credits: subjForm.credits,
        subjectCategory: subjForm.subjectCategory,
        electiveAllBranches: isElectiveAll,
        isSharedFirstYear: isCommon,
        firstYearGroup: isSubjFormFirstYear ? subjForm.firstYearGroup : 'common',
        branchIds: effectiveBranchIds,
      };
      if (editingSubjectId) {
        await apiRequest(`/api/admin/subjects/${editingSubjectId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Subject updated.');
      } else {
        await apiRequest('/api/admin/subjects', {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            defaultUnitCount: subjForm.defaultUnitCount,
          }),
        });
        showToast('Subject added with syllabus units.');
      }
      setEditingSubjectId(null);
      setSubjForm((p) => ({
        ...p,
        name: '',
        code: '',
        subjectCategory: 'branch',
        electiveAllBranches: false,
        branchIds: [],
        isSharedFirstYear: false,
        firstYearGroup: 'group_a',
      }));
      await refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save subject.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleSubjBranch = (branchId: number) => {
    setSubjForm((p) => ({
      ...p,
      branchIds: p.branchIds.includes(branchId)
        ? p.branchIds.filter((id) => id !== branchId)
        : [...p.branchIds, branchId],
    }));
  };

  const getUnivName = (id: number) =>
    academicTree?.universities.find((u) => u.id === id)?.shortName || '—';
  const getCourseName = (id: number) =>
    academicTree?.courses.find((c) => c.id === id)?.shortName || '—';

  const SUB_TABS: { key: SubTab; label: string }[] = [
    { key: 'subjects', label: 'Subjects' },
    { key: 'universities', label: 'Universities' },
    { key: 'courses', label: 'Courses' },
    { key: 'branches', label: 'Branches' },
    { key: 'years', label: 'Years & Semesters' },
  ];

  return (
    <div className="space-y-5">
      {/* Sub-navigation & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-100 p-1">
          {SUB_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setSubTab(t.key);
                setSearch('');
              }}
              className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                subTab === t.key
                  ? 'bg-white text-[#102A66] shadow-xs'
                  : 'text-slate-600 hover:text-[#102A66]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab !== 'years' && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${subTab}...`}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-[#102A66] focus:border-[#1454E8] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Universities */}
      {subTab === 'universities' && (
        <div className="space-y-5">
          {canManageStructure && (
            <form onSubmit={submitUniversity} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-sm font-bold text-[#102A66]">
                  {editingUnivId ? 'Edit University' : 'Add University'}
                </h2>
                {editingUnivId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUnivId(null);
                      setUnivForm({ name: '', shortName: '', code: '', city: '', state: '' });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#102A66] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" /> Cancel
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  required
                  value={univForm.name}
                  onChange={(e) => setUnivForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Full University Name"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs sm:col-span-2"
                />
                <input
                  required
                  value={univForm.shortName}
                  onChange={(e) => setUnivForm((p) => ({ ...p, shortName: e.target.value }))}
                  placeholder="Short Name (e.g. AKTU)"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                />
                <input
                  required
                  value={univForm.code}
                  onChange={(e) => setUnivForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="Code (e.g. AKTU)"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                />
                <input
                  value={univForm.city}
                  onChange={(e) => setUnivForm((p) => ({ ...p, city: e.target.value }))}
                  placeholder="City (optional)"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                />
              </div>
              <button
                disabled={busy}
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{editingUnivId ? 'Save Changes' : 'Add University'}</span>
              </button>
            </form>
          )}

          <div className="space-y-2.5 md:hidden">
            {univList.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-xs text-slate-500">
                No universities match your search.
              </div>
            ) : (
              univList.map((u) => (
                <div key={u.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[#1454E8]">{u.code}</span>
                      <div className="mt-0.5 font-semibold text-[#102A66] break-words">{u.name}</div>
                      <div className="text-slate-600 break-words">
                        {u.shortName}
                        {[u.city, u.state].filter(Boolean).length > 0
                          ? ` · ${[u.city, u.state].filter(Boolean).join(', ')}`
                          : ''}
                      </div>
                    </div>
                  </div>
                  {canManageStructure && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUnivId(u.id);
                          setUnivForm({
                            name: u.name,
                            shortName: u.shortName,
                            code: u.code,
                            city: u.city || '',
                            state: u.state || '',
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      {canDeleteUniversity && (
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              label: u.shortName,
                              endpoint: `/api/admin/universities/${u.id}`,
                            })
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 px-2.5 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Code</th>
                  <th className="px-4 py-2.5 font-semibold">University Name</th>
                  <th className="px-4 py-2.5 font-semibold">Short Name</th>
                  <th className="px-4 py-2.5 font-semibold">Location</th>
                  {canManageStructure && <th className="px-4 py-2.5 text-right font-semibold">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {univList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No universities match your search.
                    </td>
                  </tr>
                ) : (
                  univList.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#1454E8]">{u.code}</td>
                      <td className="px-4 py-2.5 font-medium text-[#102A66]">{u.name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{u.shortName}</td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {[u.city, u.state].filter(Boolean).join(', ') || '—'}
                      </td>
                      {canManageStructure && (
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUnivId(u.id);
                                setUnivForm({
                                  name: u.name,
                                  shortName: u.shortName,
                                  code: u.code,
                                  city: u.city || '',
                                  state: u.state || '',
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            {canDeleteUniversity && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    label: u.shortName,
                                    endpoint: `/api/admin/universities/${u.id}`,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Courses */}
      {subTab === 'courses' && (
        <div className="space-y-5">
          {canManageStructure && (
            <form onSubmit={submitCourse} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-sm font-bold text-[#102A66]">
                  {editingCourseId ? 'Edit Course' : 'Add Course'}
                </h2>
                {editingCourseId && (
                  <button
                    type="button"
                    onClick={() => setEditingCourseId(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" /> Cancel
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  value={courseForm.universityId}
                  onChange={(e) => setCourseForm((p) => ({ ...p, universityId: Number(e.target.value) }))}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
                >
                  {(academicTree?.universities || []).map((u) => (
                    <option key={u.id} value={u.id}>{u.shortName} — {u.name}</option>
                  ))}
                </select>
                <input
                  required
                  value={courseForm.name}
                  onChange={(e) => setCourseForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Course Name (e.g. Bachelor of Technology)"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                />
                <input
                  required
                  value={courseForm.shortName}
                  onChange={(e) => setCourseForm((p) => ({ ...p, shortName: e.target.value }))}
                  placeholder="Short Name (e.g. B.Tech)"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                />
                <input
                  required
                  value={courseForm.code}
                  onChange={(e) => setCourseForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="Code (e.g. BTECH)"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  Years
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={courseForm.durationYears}
                    onChange={(e) => setCourseForm((p) => ({ ...p, durationYears: Number(e.target.value) }))}
                    className="h-9 w-16 rounded-lg border border-slate-200 px-2 text-xs tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  Semesters
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={courseForm.totalSemesters}
                    onChange={(e) => setCourseForm((p) => ({ ...p, totalSemesters: Number(e.target.value) }))}
                    className="h-9 w-16 rounded-lg border border-slate-200 px-2 text-xs tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={courseForm.hasBranches}
                    onChange={(e) => setCourseForm((p) => ({ ...p, hasBranches: e.target.checked }))}
                    className="accent-[#1454E8]"
                  />
                  Includes branches
                </label>
                <button
                  disabled={busy}
                  type="submit"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{editingCourseId ? 'Save Changes' : 'Create Course'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5 md:hidden">
            {courseList.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-xs text-slate-500">
                No courses found.
              </div>
            ) : (
              courseList.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#102A66] break-words">
                      {c.shortName}
                      <span className="ml-1.5 font-normal text-slate-500">{c.name}</span>
                    </div>
                    <div className="mt-0.5 text-slate-600 break-words">{getUnivName(c.universityId)}</div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-slate-500 tabular-nums">
                      <span>{c.durationYears} yrs · {c.totalSemesters} sem</span>
                      <span>Branches: {c.hasBranches ? 'Yes' : 'No'}</span>
                    </div>
                  </div>
                  {canManageStructure && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCourseId(c.id);
                          setCourseForm({
                            universityId: c.universityId,
                            name: c.name,
                            shortName: c.shortName,
                            code: c.code,
                            durationYears: c.durationYears,
                            totalSemesters: c.totalSemesters,
                            hasBranches: c.hasBranches,
                            description: c.description || '',
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            label: c.shortName,
                            endpoint: `/api/admin/courses/${c.id}`,
                          })
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 px-2.5 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Course</th>
                  <th className="px-4 py-2.5 font-semibold">University</th>
                  <th className="px-4 py-2.5 font-semibold">Duration</th>
                  <th className="px-4 py-2.5 font-semibold">Branches</th>
                  {canManageStructure && <th className="px-4 py-2.5 text-right font-semibold">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {courseList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No courses found.
                    </td>
                  </tr>
                ) : (
                  courseList.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-[#102A66]">{c.shortName}</span>
                        <span className="ml-2 text-slate-500">{c.name}</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{getUnivName(c.universityId)}</td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                        {c.durationYears} yrs · {c.totalSemesters} sem
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{c.hasBranches ? 'Yes' : 'No'}</td>
                      {canManageStructure && (
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCourseId(c.id);
                                setCourseForm({
                                  universityId: c.universityId,
                                  name: c.name,
                                  shortName: c.shortName,
                                  code: c.code,
                                  durationYears: c.durationYears,
                                  totalSemesters: c.totalSemesters,
                                  hasBranches: c.hasBranches,
                                  description: c.description || '',
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  label: c.shortName,
                                  endpoint: `/api/admin/courses/${c.id}`,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Branches */}
      {subTab === 'branches' && (
        <div className="space-y-5">
          {canManageStructure && (
            <form onSubmit={submitBranch} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-sm font-bold text-[#102A66]">
                  {editingBranchId ? 'Edit Branch' : 'Add Branch'}
                </h2>
                {editingBranchId && (
                  <button
                    type="button"
                    onClick={() => setEditingBranchId(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" /> Cancel
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  value={branchForm.courseId}
                  onChange={(e) => setBranchForm((p) => ({ ...p, courseId: Number(e.target.value) }))}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
                >
                  {(academicTree?.courses || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {getUnivName(c.universityId)} — {c.shortName}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={branchForm.name}
                  onChange={(e) => setBranchForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Full Branch Name"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                />
                <input
                  required
                  value={branchForm.shortName}
                  onChange={(e) => setBranchForm((p) => ({ ...p, shortName: e.target.value }))}
                  placeholder="Short Name (e.g. CSE (AI/ML))"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                />
                <input
                  required
                  value={branchForm.code}
                  onChange={(e) => setBranchForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="Code (e.g. CSE_AIML)"
                  className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
                />
              </div>
              <button
                disabled={busy}
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{editingBranchId ? 'Save Changes' : 'Add Branch'}</span>
              </button>
            </form>
          )}

          <div className="space-y-2.5 md:hidden">
            {branchList.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-xs text-slate-500">
                No branches configured yet.
              </div>
            ) : (
              branchList.map((b) => (
                <div key={b.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2">
                  <div className="min-w-0">
                    <span className="font-mono font-semibold text-[#1454E8]">{b.code}</span>
                    <div className="mt-0.5 font-semibold text-[#102A66] break-words">{b.shortName}</div>
                    <div className="text-slate-500 break-words">{b.name}</div>
                    <div className="mt-0.5 text-slate-600 break-words">{getCourseName(b.courseId)}</div>
                  </div>
                  {canManageStructure && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBranchId(b.id);
                          setBranchForm({
                            courseId: b.courseId,
                            name: b.name,
                            shortName: b.shortName,
                            code: b.code,
                            description: b.description || '',
                          });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            label: b.shortName,
                            endpoint: `/api/admin/branches/${b.id}`,
                          })
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 px-2.5 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Code</th>
                  <th className="px-4 py-2.5 font-semibold">Branch Name</th>
                  <th className="px-4 py-2.5 font-semibold">Course</th>
                  {canManageStructure && <th className="px-4 py-2.5 text-right font-semibold">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {branchList.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      No branches configured yet.
                    </td>
                  </tr>
                ) : (
                  branchList.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#1454E8]">{b.code}</td>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-[#102A66]">{b.shortName}</span>
                        <span className="ml-2 text-slate-500">{b.name}</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{getCourseName(b.courseId)}</td>
                      {canManageStructure && (
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBranchId(b.id);
                                setBranchForm({
                                  courseId: b.courseId,
                                  name: b.name,
                                  shortName: b.shortName,
                                  code: b.code,
                                  description: b.description || '',
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  label: b.shortName,
                                  endpoint: `/api/admin/branches/${b.id}`,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Academic Years & Semesters */}
      {subTab === 'years' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <label className="text-xs font-semibold text-slate-600">Select Course:</label>
            <select
              value={activeYearCourseId}
              onChange={(e) => {
                setYearCourseFilter(Number(e.target.value));
                setEditingYearId(null);
                setEditingSemId(null);
              }}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#102A66]"
            >
              {(academicTree?.courses || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {getUnivName(c.universityId)} — {c.shortName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Academic Years */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="font-heading text-sm font-bold text-[#102A66]">Academic Years</h3>
              {canManageStructure && (
                <form onSubmit={submitYear} className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={newYearForm.yearNumber}
                    onChange={(e) => setNewYearForm((p) => ({ ...p, yearNumber: Number(e.target.value) }))}
                    className="h-9 w-16 rounded-lg border border-slate-200 px-2 text-xs tabular-nums"
                  />
                  <input
                    required
                    value={newYearForm.label}
                    onChange={(e) => setNewYearForm((p) => ({ ...p, label: e.target.value }))}
                    placeholder="e.g. 5th Year"
                    className="h-9 w-full min-w-0 rounded-lg border border-slate-200 px-3 text-xs sm:w-auto sm:flex-1 sm:min-w-[140px]"
                  />
                  <button
                    disabled={busy}
                    type="submit"
                    className="h-9 rounded-lg bg-[#1454E8] px-3.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {editingYearId ? 'Save' : 'Add'}
                  </button>
                  {editingYearId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingYearId(null);
                        setNewYearForm({ yearNumber: 1, label: '' });
                      }}
                      className="text-xs text-slate-500 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </form>
              )}
              <div className="divide-y divide-slate-100 text-xs">
                {yearsForSelectedCourse.length === 0 ? (
                  <p className="py-4 text-slate-500">No academic years configured for this course.</p>
                ) : (
                  yearsForSelectedCourse.map((y) => (
                    <div key={y.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div>
                        <span className="font-semibold text-[#102A66]">{y.label}</span>
                        <span className="ml-2 font-mono text-slate-400">Year {y.yearNumber}</span>
                      </div>
                      {canManageStructure && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingYearId(y.id);
                              setNewYearForm({ yearNumber: y.yearNumber, label: y.label });
                            }}
                            className="font-semibold text-[#1454E8] hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                label: y.label,
                                endpoint: `/api/admin/academic-years/${y.id}`,
                              })
                            }
                            className="font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Semesters */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="font-heading text-sm font-bold text-[#102A66]">Semesters</h3>
              {canManageStructure && (
                <form onSubmit={submitSemester} className="flex flex-wrap items-center gap-2">
                  <select
                    value={newSemForm.academicYearId || yearsForSelectedCourse[0]?.id || 0}
                    onChange={(e) => setNewSemForm((p) => ({ ...p, academicYearId: Number(e.target.value) }))}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    {yearsForSelectedCourse.map((y) => (
                      <option key={y.id} value={y.id}>{y.label}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={newSemForm.semesterNumber}
                    onChange={(e) => setNewSemForm((p) => ({ ...p, semesterNumber: Number(e.target.value) }))}
                    className="h-9 w-16 rounded-lg border border-slate-200 px-2 text-xs tabular-nums"
                  />
                  <input
                    required
                    value={newSemForm.label}
                    onChange={(e) => setNewSemForm((p) => ({ ...p, label: e.target.value }))}
                    placeholder="e.g. Semester 1"
                    className="h-9 w-full min-w-0 rounded-lg border border-slate-200 px-3 text-xs sm:w-auto sm:flex-1 sm:min-w-[120px]"
                  />
                  <select
                    aria-label="Assigned student group"
                    value={newSemForm.assignedGroup}
                    onChange={(e) =>
                      setNewSemForm((p) => ({
                        ...p,
                        assignedGroup: e.target.value as '' | StudentFirstYearGroup,
                      }))
                    }
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#102A66]"
                  >
                    <option value="">No Group</option>
                    {FIRST_YEAR_RESOURCE_GROUP_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={busy}
                    type="submit"
                    className="h-9 rounded-lg bg-[#1454E8] px-3.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {editingSemId ? 'Save' : 'Add'}
                  </button>
                  {editingSemId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSemId(null);
                        setNewSemForm({
                          academicYearId: 0,
                          semesterNumber: 1,
                          label: '',
                          assignedGroup: '',
                        });
                      }}
                      className="text-xs text-slate-500 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </form>
              )}
              <div className="divide-y divide-slate-100 text-xs">
                {semsForSelectedCourse.length === 0 ? (
                  <p className="py-4 text-slate-500">No semesters configured for this course.</p>
                ) : (
                  semsForSelectedCourse.map((s) => {
                    const yr = yearsForSelectedCourse.find((y) => y.id === s.academicYearId);
                    const groupLabel = getFirstYearGroupLabel(s.assignedGroup);
                    return (
                      <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#102A66]">
                            {formatSemesterOptionLabel(s)}
                          </span>
                          {yr && <span className="text-slate-500">· {yr.label}</span>}
                          {groupLabel && (
                            <span className="inline-flex items-center rounded-md bg-[#EAF2FF] px-2 py-0.5 text-[10px] font-bold text-[#1454E8]">
                              {groupLabel}
                            </span>
                          )}
                        </div>
                        {canManageStructure && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSemId(s.id);
                                setNewSemForm({
                                  academicYearId: s.academicYearId,
                                  semesterNumber: s.semesterNumber,
                                  label: s.label,
                                  assignedGroup:
                                    s.assignedGroup === 'group_a' || s.assignedGroup === 'group_b'
                                      ? s.assignedGroup
                                      : '',
                                });
                              }}
                              className="font-semibold text-[#1454E8] hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  label: s.label,
                                  endpoint: `/api/admin/semesters/${s.id}`,
                                })
                              }
                              className="font-semibold text-red-600 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subjects */}
      {subTab === 'subjects' && (
        <div className="space-y-5">
          <form onSubmit={submitSubject} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-bold text-[#102A66]">
                {editingSubjectId ? 'Edit Subject' : 'Add Subject & Assign Academic Mapping'}
              </h2>
              {editingSubjectId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingSubjectId(null);
                    setSubjForm((p) => ({
                      ...p,
                      name: '',
                      code: '',
                      subjectCategory: 'branch',
                      electiveAllBranches: false,
                      branchIds: [],
                      isSharedFirstYear: false,
                      firstYearGroup: 'group_a',
                    }));
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              )}
            </div>

            {/* Subject Category Selection */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-700">Subject Category *</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    {
                      key: 'branch' as SubjectCategory,
                      title: 'Branch Subject',
                      desc: 'Assigned to one or multiple specific branches.',
                    },
                    {
                      key: 'common' as SubjectCategory,
                      title: 'Common Subject',
                      desc: 'Shared across all branches in this semester.',
                    },
                    {
                      key: 'elective' as SubjectCategory,
                      title: 'Elective Subject',
                      desc: 'Cross-branch or branch-specific elective.',
                    },
                  ]
                ).map((opt) => {
                  const selected = subjForm.subjectCategory === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        setSubjForm((p) => ({
                          ...p,
                          subjectCategory: opt.key,
                          isSharedFirstYear: opt.key === 'common',
                          electiveAllBranches: opt.key === 'elective' ? p.electiveAllBranches : false,
                          branchIds: opt.key === 'common' ? [] : p.branchIds,
                        }))
                      }
                      className={`rounded-lg border p-2.5 text-left transition cursor-pointer ${
                        selected
                          ? 'border-[#1454E8] bg-[#EAF2FF]/70 text-[#102A66]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className={`text-xs font-bold ${selected ? 'text-[#1454E8]' : 'text-[#102A66]'}`}>
                        {opt.title}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-slate-500">
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <select
                value={subjForm.universityId}
                onChange={(e) =>
                  setSubjForm((p) => ({
                    ...p,
                    universityId: Number(e.target.value),
                    courseId: 0,
                    academicYearId: 0,
                    semesterId: 0,
                    firstYearGroup: 'group_a',
                    branchIds: [],
                  }))
                }
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
              >
                <option value={0}>Select University</option>
                {(academicTree?.universities || []).map((u) => (
                  <option key={u.id} value={u.id}>{u.shortName}</option>
                ))}
              </select>
              <select
                required
                value={subjForm.courseId}
                onChange={(e) =>
                  setSubjForm((p) => ({
                    ...p,
                    courseId: Number(e.target.value),
                    academicYearId: 0,
                    semesterId: 0,
                    firstYearGroup: 'group_a',
                    branchIds: [],
                  }))
                }
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
              >
                <option value={0}>Select Course *</option>
                {subjCourses.map((c) => (
                  <option key={c.id} value={c.id}>{c.shortName}</option>
                ))}
              </select>
              <select
                value={subjForm.academicYearId}
                onChange={(e) => {
                  const nextYrId = Number(e.target.value);
                  const nextYr = subjYears.find((y) => y.id === nextYrId);
                  setSubjForm((p) => ({
                    ...p,
                    academicYearId: nextYrId,
                    semesterId: 0,
                    ...(nextYr?.yearNumber === 1 ? { firstYearGroup: p.firstYearGroup } : { firstYearGroup: 'group_a' as StudentFirstYearGroup }),
                  }));
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
              >
                <option value={0}>All Academic Years</option>
                {subjYears.map((y) => (
                  <option key={y.id} value={y.id}>{y.label}</option>
                ))}
              </select>
              <select
                required
                value={subjForm.semesterId}
                onChange={(e) => {
                  const nextSemId = Number(e.target.value);
                  const semRow = (academicTree?.semesters || []).find((s) => s.id === nextSemId);
                  const yrRow = semRow
                    ? (academicTree?.academicYears || []).find((y) => y.id === semRow.academicYearId)
                    : null;
                  setSubjForm((p) => ({
                    ...p,
                    semesterId: nextSemId,
                    academicYearId: semRow?.academicYearId || p.academicYearId,
                    firstYearGroup:
                      semRow?.assignedGroup === 'group_a' || semRow?.assignedGroup === 'group_b'
                        ? semRow.assignedGroup
                        : yrRow?.yearNumber === 1
                          ? p.firstYearGroup
                          : ('group_a' as StudentFirstYearGroup),
                  }));
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
              >
                <option value={0}>Select Semester *</option>
                {subjSemesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {formatSemesterOptionLabel(s)}
                  </option>
                ))}
              </select>
              <input
                required
                value={subjForm.name}
                onChange={(e) => setSubjForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Subject Name *"
                className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
              />
              <input
                required
                value={subjForm.code}
                onChange={(e) => setSubjForm((p) => ({ ...p, code: e.target.value }))}
                placeholder="Code (e.g. BCS301) *"
                className="h-9 rounded-lg border border-slate-200 px-3 text-xs"
              />
            </div>

            {subjForm.subjectCategory === 'common' && (
              <div className="rounded-lg border border-blue-100 bg-[#F4F8FF] px-3 py-2 text-xs text-[#17366F]">
                This subject will be automatically accessible as a single shared entry to all branches in the selected course and semester.
              </div>
            )}

            {isSubjFormFirstYear && (
              <div className="rounded-xl border border-[#1454E8]/25 bg-[#EAF2FF]/45 p-3 space-y-1.5">
                <label
                  htmlFor="admin-subj-first-year-group"
                  className="block text-xs font-bold text-[#102A66]"
                >
                  1st-Year Student Group
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    id="admin-subj-first-year-group"
                    required
                    value={subjForm.firstYearGroup}
                    onChange={(e) =>
                      setSubjForm((p) => ({
                        ...p,
                        firstYearGroup: e.target.value as StudentFirstYearGroup,
                      }))
                    }
                    className="h-9 rounded-lg border border-[#1454E8]/35 bg-white px-3 text-xs font-semibold text-[#102A66]"
                  >
                    {FIRST_YEAR_RESOURCE_GROUP_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] text-[#4A608A]">
                    Applies strictly to 1st-year students. Assign each 1st-year subject exclusively to Group A or Group B.
                  </span>
                </div>
              </div>
            )}

            {subjForm.subjectCategory === 'elective' && subjSelectedCourse?.hasBranches && (
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subjForm.electiveAllBranches}
                  onChange={(e) =>
                    setSubjForm((p) => ({
                      ...p,
                      electiveAllBranches: e.target.checked,
                      branchIds: e.target.checked ? [] : p.branchIds,
                    }))
                  }
                  className="accent-[#1454E8]"
                />
                Open to all branches in this semester (cross-branch elective)
              </label>
            )}

            {subjSelectedCourse?.hasBranches &&
              subjBranches.length > 0 &&
              subjForm.subjectCategory !== 'common' &&
              !(subjForm.subjectCategory === 'elective' && subjForm.electiveAllBranches) && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-600">
                    {subjForm.subjectCategory === 'elective'
                      ? 'Select Eligible Branches for This Elective *'
                      : 'Assign Branches (select one or multiple) *'}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {subjBranches.map((b) => {
                      const selected = subjForm.branchIds.includes(b.id);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => toggleSubjBranch(b.id)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                            selected
                              ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {b.shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-600">
                Credits
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={subjForm.credits}
                  onChange={(e) => setSubjForm((p) => ({ ...p, credits: Number(e.target.value) }))}
                  className="h-8 w-14 rounded-lg border border-slate-200 px-2 text-xs tabular-nums"
                />
              </label>
              <button
                disabled={busy}
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1454E8] px-4 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{editingSubjectId ? 'Save Changes' : 'Add Subject'}</span>
              </button>
            </div>
          </form>

          {/* Category filter bar above subjects list */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: 'all', label: 'All Categories' },
                { key: 'common', label: 'Common Subjects' },
                { key: 'elective', label: 'Elective Subjects' },
                { key: 'branch', label: 'Branch Subjects' },
              ] as const
            ).map((tab) => {
              const active = subjectCategoryFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSubjectCategoryFilter(tab.key)}
                  className={`h-8 rounded-lg border px-3 text-xs font-semibold cursor-pointer transition ${
                    active
                      ? 'border-[#1454E8] bg-[#1454E8] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}

            <select
              aria-label="Filter 1st-year subjects by group"
              value={subjectGroupFilter}
              onChange={(e) => setSubjectGroupFilter(e.target.value as 'all' | StudentFirstYearGroup)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#102A66] sm:ml-auto"
            >
              <option value="all">All 1st-Year Groups</option>
              {FIRST_YEAR_RESOURCE_GROUP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  1st-Year: {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5 md:hidden">
            {filteredSubjects.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-xs text-slate-500">
                No subjects found for this filter. Use the form above to add subjects and map them to semesters.
              </div>
            ) : (
              filteredSubjects.map((s) => {
                const cat = resolveSubjectCategory(s);
                const branchNames =
                  cat === 'common'
                    ? 'All branches'
                    : cat === 'elective' && s.electiveAllBranches
                      ? 'All branches (open elective)'
                      : (s.branchIds || [])
                          .map((id) => academicTree?.branches.find((b) => b.id === id)?.shortName)
                          .filter(Boolean)
                          .join(', ') || 'Unassigned';
                const semObj = (academicTree?.semesters || []).find((sem) => sem.id === s.semesterId);
                return (
                  <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2">
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[#1454E8]">{s.code}</span>
                      <div className="mt-0.5 font-semibold text-[#102A66] break-words">{s.name}</div>
                      <div className="mt-0.5 text-slate-600 break-words">
                        {[
                          SUBJECT_CATEGORY_LABELS[cat],
                          s.yearNumber === 1 ? getFirstYearGroupLabel(s.firstYearGroup) : null,
                          getUnivName(s.universityId),
                          s.courseShortName,
                          s.yearLabel,
                          s.semesterLabel,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                      <div className="mt-0.5 text-slate-500 break-words">Branches: {branchNames}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => openUnitEditor(s)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 font-semibold text-[#102A66] hover:bg-slate-50 cursor-pointer"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-[#1454E8]" /> Units ({s.units?.length || 0})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubjectId(s.id);
                          setSubjForm({
                            universityId: s.universityId,
                            courseId: s.courseId,
                            academicYearId: semObj?.academicYearId || 0,
                            semesterId: s.semesterId,
                            name: s.name,
                            code: s.code,
                            credits: s.credits,
                            subjectCategory: cat,
                            electiveAllBranches: Boolean(s.electiveAllBranches),
                            isSharedFirstYear: cat === 'common',
                            firstYearGroup: s.firstYearGroup === 'group_b' ? 'group_b' : 'group_a',
                            branchIds: s.branchIds || [],
                            defaultUnitCount: 5,
                          });
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 px-2.5 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            label: `${s.code} (${s.name})`,
                            endpoint: `/api/admin/subjects/${s.id}`,
                          })
                        }
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 px-2.5 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Code</th>
                  <th className="px-4 py-2.5 font-semibold">Subject</th>
                  <th className="px-4 py-2.5 font-semibold">Category</th>
                  <th className="px-4 py-2.5 font-semibold">Academic Mapping</th>
                  <th className="px-4 py-2.5 font-semibold">Branches</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubjects.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No subjects found for this filter. Use the form above to add subjects and map them to semesters.
                    </td>
                  </tr>
                ) : (
                  filteredSubjects.map((s) => {
                    const cat = resolveSubjectCategory(s);
                    const branchNames =
                      cat === 'common'
                        ? 'All branches'
                        : cat === 'elective' && s.electiveAllBranches
                          ? 'All branches (open elective)'
                          : (s.branchIds || [])
                              .map((id) => academicTree?.branches.find((b) => b.id === id)?.shortName)
                              .filter(Boolean)
                              .join(', ') || 'Unassigned';
                    const semObj = (academicTree?.semesters || []).find((sem) => sem.id === s.semesterId);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono font-semibold text-[#1454E8]">{s.code}</td>
                        <td className="px-4 py-2.5 font-medium text-[#102A66]">{s.name}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-700 whitespace-nowrap">
                          {SUBJECT_CATEGORY_LABELS[cat]}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {[
                            getUnivName(s.universityId),
                            s.courseShortName,
                            s.yearLabel,
                            s.semesterLabel,
                            s.yearNumber === 1 ? getFirstYearGroupLabel(s.firstYearGroup) : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">{branchNames}</td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openUnitEditor(s)}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold cursor-pointer ${
                                managingUnitsSubjectId === s.id
                                  ? 'bg-[#1454E8] text-white'
                                  : 'text-[#102A66] hover:bg-slate-100'
                              }`}
                            >
                              <BookOpen className="h-3.5 w-3.5" /> Units ({s.units?.length || 0})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSubjectId(s.id);
                                setSubjForm({
                                  universityId: s.universityId,
                                  courseId: s.courseId,
                                  academicYearId: semObj?.academicYearId || 0,
                                  semesterId: s.semesterId,
                                  name: s.name,
                                  code: s.code,
                                  credits: s.credits,
                                  subjectCategory: cat,
                                  electiveAllBranches: Boolean(s.electiveAllBranches),
                                  isSharedFirstYear: cat === 'common',
                                  firstYearGroup: s.firstYearGroup === 'group_b' ? 'group_b' : 'group_a',
                                  branchIds: s.branchIds || [],
                                  defaultUnitCount: 5,
                                });
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[#1454E8] hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  label: `${s.code} (${s.name})`,
                                  endpoint: `/api/admin/subjects/${s.id}`,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {managedUnitsSubject && (
            <div className="rounded-xl border border-[#1454E8]/25 bg-[#F8FAFF] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-heading text-sm font-bold text-[#102A66]">
                    Syllabus Units — {managedUnitsSubject.code} · {managedUnitsSubject.name}
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Enter the actual unit title from the official syllabus. Leave blank to display only &ldquo;Unit N&rdquo;.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setManagingUnitsSubjectId(null)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> Close
                </button>
              </div>

              <div className="space-y-2">
                {(managedUnitsSubject.units || [])
                  .slice()
                  .sort((a, b) => a.unitNumber - b.unitNumber)
                  .map((u) => {
                    const draftValue =
                      unitDrafts[u.id] !== undefined
                        ? unitDrafts[u.id]
                        : getCleanUnitTitle(u.unitNumber, u.title) || '';
                    const isSaving = savingUnitId === u.id;
                    return (
                      <div key={u.id} className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:flex-row sm:items-center">
                        <span className="w-16 shrink-0 font-mono text-xs font-bold text-[#1454E8]">
                          Unit {u.unitNumber}
                        </span>
                        <input
                          type="text"
                          value={draftValue}
                          onChange={(e) =>
                            setUnitDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                          }
                          placeholder={`Actual syllabus title for Unit ${u.unitNumber} (optional)`}
                          className="h-8.5 flex-1 rounded-lg border border-slate-200 px-3 text-xs text-[#102A66] focus:border-[#1454E8] focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => void handleSaveUnitTitle(u.id, u.unitNumber)}
                            className="inline-flex h-8.5 items-center gap-1 rounded-lg bg-[#1454E8] px-3 text-xs font-semibold text-white hover:bg-[#0E3EB5] cursor-pointer disabled:opacity-60"
                          >
                            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                label: formatUnitLabel(u.unitNumber, u.title, ' — '),
                                endpoint: `/api/admin/units/${u.id}`,
                              })
                            }
                            className="inline-flex h-8.5 items-center justify-center rounded-lg border border-red-200 px-2.5 text-red-600 hover:bg-red-50 cursor-pointer"
                            aria-label={`Delete Unit ${u.unitNumber}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>

              <div className="flex flex-col gap-2 border-t border-slate-200 pt-3 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={newUnitTitle}
                  onChange={(e) => setNewUnitTitle(e.target.value)}
                  placeholder="Optional title for next unit..."
                  className="h-8.5 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-[#102A66] focus:border-[#1454E8] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAddUnit(managedUnitsSubject)}
                  className="inline-flex h-8.5 items-center justify-center gap-1 rounded-lg border border-[#1454E8]/30 bg-[#EAF2FF] px-3.5 text-xs font-semibold text-[#1454E8] hover:bg-[#DFECFF] cursor-pointer disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Unit
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.label || 'item'}?`}
        description="This will permanently remove this record from the academic structure. Linked records may also be affected."
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
