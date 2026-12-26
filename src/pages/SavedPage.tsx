import React, { useEffect, useState } from 'react';
import { Bookmark, Clock, Trash2 } from 'lucide-react';
import { CampusShell } from '../components/layout/CampusShell.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { PdfViewerModal } from '../components/ui/PdfViewerModal.tsx';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  getProfileScopeKey,
  MATERIAL_TYPE_LABELS,
  type ImportantQuestionItem,
  type StudyMaterialItem,
} from '../lib/types.ts';

interface SavedResponse {
  materials: StudyMaterialItem[];
  questions: ImportantQuestionItem[];
  recentlyViewed: {
    id: number;
    itemType: string;
    viewedAt: string;
    materialTitle: string | null;
    pyqTitle: string | null;
  }[];
}

export const SavedPage: React.FC = () => {
  const { profile, showToast } = useAuth();
  const profileScopeKey = getProfileScopeKey(profile);
  const [tab, setTab] = useState<'materials' | 'questions' | 'recent'>('materials');
  const [data, setData] = useState<SavedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeDoc, setActiveDoc] = useState<StudyMaterialItem | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<SavedResponse>('/api/saved');
      setData(res);
    } catch {
      setData({ materials: [], questions: [], recentlyViewed: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setActiveDoc(null);
    load();
  }, [profileScopeKey]);

  const removeMaterial = async (id: number) => {
    try {
      await apiRequest(`/api/saved/materials/${id}`, { method: 'POST' });
      showToast('Removed from saved materials.');
      load();
    } catch {
      showToast('Unable to remove bookmark.', 'error');
    }
  };

  const removeQuestion = async (id: number) => {
    try {
      await apiRequest(`/api/saved/questions/${id}`, { method: 'POST' });
      showToast('Removed from bookmarked questions.');
      load();
    } catch {
      showToast('Unable to remove bookmark.', 'error');
    }
  };

  return (
    <CampusShell>
      <div>
        <h1 className="font-heading text-xl font-bold text-[#102A66] sm:text-2xl">Saved Study Library</h1>
        <p className="mt-1 text-xs leading-relaxed text-[#4A608A] sm:text-sm">
          Quick access to your bookmarked notes, important questions, and recently viewed items.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 sm:mt-5">
        {[
          { key: 'materials' as const, label: `Saved Materials (${data?.materials.length ?? 0})` },
          { key: 'questions' as const, label: `Bookmarked Questions (${data?.questions.length ?? 0})` },
          { key: 'recent' as const, label: `Recently Viewed (${data?.recentlyViewed.length ?? 0})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`min-h-[38px] rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer tabular-nums whitespace-nowrap ${
              tab === t.key
                ? 'bg-[#1454E8] text-white shadow-xs'
                : 'border border-[#DCE5F5] bg-white text-[#4A608A] hover:bg-[#EAF2FF]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {loading ? (
          <div className="h-40 animate-pulse rounded-2xl bg-[#EAF2FF]/60" />
        ) : tab === 'materials' ? (
          data && data.materials.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2">
              {data.materials.map((m) => (
                <div key={m.id} className="campus-card flex items-start justify-between gap-3 rounded-2xl p-4 sm:p-5">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#1454E8]">
                      {MATERIAL_TYPE_LABELS[m.materialType] || m.materialType}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveDoc(m)}
                      className="mt-1 text-left font-heading text-sm font-bold text-[#102A66] hover:text-[#1454E8] cursor-pointer sm:text-base break-words"
                    >
                      {m.title}
                    </button>
                    <p className="mt-0.5 truncate text-xs text-[#4A608A]">{m.subjectName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMaterial(m.id)}
                    aria-label="Remove saved material"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#5A6E94] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No saved materials yet"
              description="Tap the bookmark icon on any note or PDF inside Study Materials to save it here for quick exam revision."
            />
          )
        ) : tab === 'questions' ? (
          data && data.questions.length > 0 ? (
            <div className="space-y-3">
              {data.questions.map((q) => (
                <div key={q.id} className="campus-card flex items-start justify-between gap-3 rounded-2xl p-4 sm:p-5">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-[#4A608A] tabular-nums break-words">
                      <span className="font-semibold text-[#1454E8]">{q.marks} Marks</span> · {q.difficulty} · {q.subjectName}
                    </div>
                    <p className="mt-1.5 font-heading text-sm font-semibold text-[#102A66] break-words">
                      {q.questionText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeQuestion(q.id)}
                    aria-label="Remove bookmark"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#5A6E94] hover:bg-[#FEE2E2] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Bookmark className="h-4 w-4 fill-current text-[#1454E8]" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No bookmarked questions yet"
              description="Bookmark important exam questions to build your personal quick-revision list."
            />
          )
        ) : data && data.recentlyViewed.length > 0 ? (
          <div className="campus-card divide-y divide-[#102A66]/8 rounded-2xl">
            {data.recentlyViewed.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-3.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Clock className="h-4 w-4 shrink-0 text-[#1454E8]" />
                  <span className="truncate font-medium text-[#102A66]">
                    {item.materialTitle || item.pyqTitle || 'Study item'}
                  </span>
                </div>
                <span className="shrink-0 pl-6.5 text-xs text-[#4A608A] tabular-nums sm:pl-0">
                  {new Date(item.viewedAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Nothing viewed recently"
            description="Open any PDF note or previous-year paper and it will be logged here automatically."
          />
        )}
      </div>

      <PdfViewerModal
        open={Boolean(activeDoc)}
        onClose={() => setActiveDoc(null)}
        itemType="material"
        id={activeDoc?.id || 0}
        title={activeDoc?.title || ''}
        fileUrl={activeDoc?.fileUrl}
        fileName={activeDoc?.fileName}
        contentBody={activeDoc?.contentBody}
      />
    </CampusShell>
  );
};
