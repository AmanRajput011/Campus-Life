import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, GraduationCap, Loader2 } from 'lucide-react';
import { AuthLayout } from './auth/AuthLayout.tsx';
import { BrandLogo } from '../components/ui/BrandLogo.tsx';
import { MascotImage } from '../components/ui/MascotImage.tsx';
import { CAMPUS_ASSETS } from '../lib/assets.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatSemesterOptionLabel,
  GENDER_OPTIONS,
  type StudentGender,
  type UserProfile,
} from '../lib/types.ts';

export const OnboardingPage: React.FC = () => {
  const { profile, academicTree, setProfileState, showToast } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [gender, setGender] = useState<string>(profile?.gender || '');
  const [universityId, setUniversityId] = useState<number>(
    profile?.universityId || academicTree?.universities[0]?.id || 0,
  );
  const [collegeId, setCollegeId] = useState<number | null>(profile?.collegeId || null);
  const [courseId, setCourseId] = useState<number>(profile?.courseId || 0);
  const [branchId, setBranchId] = useState<number | null>(profile?.branchId || null);
  const [academicYearId, setAcademicYearId] = useState<number>(profile?.academicYearId || 0);
  const [semesterId, setSemesterId] = useState<number>(profile?.semesterId || 0);
  const [academicSession, setAcademicSession] = useState(profile?.academicSession || '2025-26');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!universityId && academicTree?.universities[0]?.id) {
      setUniversityId(academicTree.universities[0].id);
    }
  }, [academicTree, universityId]);

  const collegesForUniv = useMemo(
    () => (academicTree?.colleges || []).filter((c) => c.universityId === universityId),
    [academicTree, universityId],
  );

  const coursesForUniv = useMemo(
    () => (academicTree?.courses || []).filter((c) => c.universityId === universityId),
    [academicTree, universityId],
  );

  const selectedCourse = useMemo(
    () => (academicTree?.courses || []).find((c) => c.id === courseId) || null,
    [academicTree, courseId],
  );

  const branchesForCourse = useMemo(
    () => (academicTree?.branches || []).filter((b) => b.courseId === courseId),
    [academicTree, courseId],
  );

  const yearsForCourse = useMemo(
    () => (academicTree?.academicYears || []).filter((y) => y.courseId === courseId),
    [academicTree, courseId],
  );

  const selectedYear = useMemo(
    () => yearsForCourse.find((y) => y.id === academicYearId) || null,
    [yearsForCourse, academicYearId],
  );

  const semsForYear = useMemo(
    () => (academicTree?.semesters || []).filter((s) => s.academicYearId === academicYearId),
    [academicTree, academicYearId],
  );

  const handleComplete = async () => {
    setError('');
    if (!fullName.trim() || !universityId || !courseId || !academicYearId || !semesterId) {
      setError('Please complete all required selections.');
      return;
    }
    if (selectedCourse?.hasBranches && !branchId) {
      setError('Please select your branch or specialization.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ profile: UserProfile }>('/api/auth/onboarding', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim(),
          gender: gender ? (gender as StudentGender) : null,
          universityId,
          collegeId,
          courseId,
          branchId: selectedCourse?.hasBranches ? branchId : null,
          academicYearId,
          semesterId,
          academicSession,
        }),
      });
      setProfileState(res.profile);
      showToast('Academic profile saved! Welcome to Campus Life.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const canProceed = () => {
    if (step === 1) return Boolean(universityId);
    if (step === 2) return Boolean(courseId);
    if (step === 3) return !selectedCourse?.hasBranches || Boolean(branchId);
    if (step === 4) {
      return Boolean(academicYearId && semesterId);
    }
    return fullName.trim().length >= 2;
  };

  const totalSteps = 5;

  return (
    <AuthLayout showSideProps={false}>
      <BrandLogo size="sm" />
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-[#EAF2FF] p-3">
        <MascotImage
          src={CAMPUS_ASSETS.robotHelper}
          alt="Campus Life onboarding robot"
          className="h-12 w-12 rounded-xl object-contain mix-blend-multiply"
        />
        <div className="min-w-0">
          <h2 className="font-heading text-base font-bold text-[#102A66]">
            Personalize Your Campus
          </h2>
          <p className="text-xs font-medium text-[#4A608A]">
            Step {step} of {totalSteps}
          </p>
        </div>
      </div>

      {/* Progress Track */}
      <div className="mt-3 flex gap-1.5">
        {Array.from({ length: totalSteps }, (_, idx) => (
          <div
            key={idx}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              idx + 1 <= step ? 'bg-[#1454E8]' : 'bg-[#DCE5F5]'
            }`}
          />
        ))}
      </div>

      {error && (
        <div className="mt-3 rounded-xl bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="mt-4 min-h-[220px]">
        {step === 1 && (
          <div className="space-y-3">
            <label className="block font-heading text-sm font-bold text-[#102A66]">
              Select University & College
            </label>
            <select
              value={universityId}
              onChange={(e) => {
                setUniversityId(Number(e.target.value));
                setCollegeId(null);
                setCourseId(0);
                setBranchId(null);
                setAcademicYearId(0);
                setSemesterId(0);
              }}
              className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-4 text-sm font-medium text-[#102A66]"
            >
              <option value={0}>Choose University...</option>
              {(academicTree?.universities || []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.shortName} — {u.name}
                </option>
              ))}
            </select>

            {collegesForUniv.length > 0 && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#4A608A]">
                  Affiliated College (optional)
                </label>
                <div className="space-y-2">
                  {collegesForUniv.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCollegeId(collegeId === c.id ? null : c.id)}
                      className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition cursor-pointer ${
                        collegeId === c.id
                          ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                          : 'border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#F8FAFF]'
                      }`}
                    >
                      <span>{c.shortName || c.name}</span>
                      {collegeId === c.id && <Check className="h-4 w-4" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-2.5">
            <label className="block font-heading text-sm font-bold text-[#102A66]">
              Select Your Course
            </label>
            {coursesForUniv.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCourseId(c.id);
                  setBranchId(null);
                  setAcademicYearId(0);
                  setSemesterId(0);
                }}
                className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition cursor-pointer ${
                  courseId === c.id
                    ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                    : 'border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#F8FAFF]'
                }`}
              >
                <div>
                  <div className="font-heading text-sm font-bold">{c.shortName}</div>
                  <div className="text-xs text-[#4A608A]">
                    {c.name} · {c.durationYears} Years · {c.totalSemesters} Semesters
                  </div>
                </div>
                {courseId === c.id && <Check className="h-4 w-4 shrink-0" />}
              </button>
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-2.5">
            <label className="block font-heading text-sm font-bold text-[#102A66]">
              {selectedCourse?.hasBranches ? 'Select Your Branch / Specialization' : 'Branch Selection'}
            </label>
            {!selectedCourse?.hasBranches ? (
              <div className="flex flex-col items-center rounded-2xl bg-[#EAF2FF] p-6 text-center">
                <GraduationCap className="h-8 w-8 text-[#1454E8]" />
                <p className="mt-2 text-sm font-semibold text-[#102A66]">
                  {selectedCourse?.shortName} follows a unified curriculum.
                </p>
                <p className="mt-1 text-xs text-[#4A608A]">No separate branch selection required.</p>
              </div>
            ) : (
              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {branchesForCourse.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBranchId(b.id)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-2.5 text-left text-sm transition cursor-pointer ${
                      branchId === b.id
                        ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                        : 'border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#F8FAFF]'
                    }`}
                  >
                    <div>
                      <div className="font-semibold">{b.shortName}</div>
                      <div className="text-xs text-[#4A608A]">{b.name}</div>
                    </div>
                    {branchId === b.id && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div>
              <label className="mb-2 block font-heading text-sm font-bold text-[#102A66]">
                Academic Year
              </label>
              <div className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2">
                {yearsForCourse.map((y) => (
                  <button
                    key={y.id}
                    type="button"
                    onClick={() => {
                      setAcademicYearId(y.id);
                      setSemesterId(0);
                    }}
                    className={`rounded-2xl border px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                      academicYearId === y.id
                        ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                        : 'border-[#DCE5F5] bg-white text-[#102A66]'
                    }`}
                  >
                    {y.label}
                  </button>
                ))}
              </div>
            </div>

            {semsForYear.length > 0 && (
              <div>
                <label className="mb-2 block font-heading text-sm font-bold text-[#102A66]">
                  Current Semester
                </label>
                <div className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2">
                  {semsForYear.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSemesterId(s.id)}
                      className={`rounded-2xl border px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                        semesterId === s.id
                          ? 'border-[#1454E8] bg-[#1454E8] text-white'
                          : 'border-[#DCE5F5] bg-white text-[#102A66]'
                      }`}
                    >
                      {formatSemesterOptionLabel(s)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="space-y-3">
            <label className="block font-heading text-sm font-bold text-[#102A66]">
              Complete Your Profile
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your Full Name"
              className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-4 text-sm font-medium text-[#102A66]"
            />
            <select
              aria-label="Gender (optional)"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-4 text-sm font-medium text-[#102A66]"
            >
              <option value="">Gender (optional)</option>
              {GENDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={academicSession}
              onChange={(e) => setAcademicSession(e.target.value)}
              placeholder="Academic Session (e.g. 2025-26)"
              className="h-11 w-full rounded-xl border border-[#DCE5F5] bg-white px-4 text-sm font-medium text-[#102A66]"
            />
            <div className="rounded-2xl bg-[#EAF2FF] p-3.5 text-xs text-[#102A66] space-y-1">
              <div className="font-bold">Academic Summary</div>
              <div>
                {academicTree?.universities.find((u) => u.id === universityId)?.shortName} ·{' '}
                {selectedCourse?.shortName}
                {branchId
                  ? ` · ${academicTree?.branches.find((b) => b.id === branchId)?.shortName}`
                  : ''}
              </div>
              <div>
                {academicTree?.academicYears.find((y) => y.id === academicYearId)?.label} ·{' '}
                {(() => {
                  const sem = academicTree?.semesters.find((s) => s.id === semesterId);
                  return sem ? formatSemesterOptionLabel(sem) : '';
                })()}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Buttons */}
      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1}
          className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[#DCE5F5] bg-white px-4 text-sm font-semibold text-[#102A66] disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        {step < totalSteps ? (
          <button
            type="button"
            disabled={!canProceed()}
            onClick={() => setStep((s) => s + 1)}
            className="campus-btn-primary inline-flex h-11 items-center gap-1.5 rounded-full px-6 text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            Next <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!canProceed() || saving}
            onClick={handleComplete}
            className="campus-btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Enter Campus Life</span>
          </button>
        )}
      </div>
    </AuthLayout>
  );
};
