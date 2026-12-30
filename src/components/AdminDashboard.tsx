import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FlaskConical,
  Loader2,
  LogOut,
  MessageSquareText,
  Save,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  AdminOverview,
  FeedbackTemplate,
  PARAMETER_LABELS_AR,
  PARAMETER_ORDER,
  PreparedGesture,
  SignCatalogItem,
} from '../types/gesture';
import {
  fetchAdminOverview,
  updateAdminSign,
  updateAdminTemplate,
} from '../lib/api';
import { runComparisonBenchmark } from '../lib/kinematicEvaluator';
import { ParentBackdrop } from './ParentBackdrop';

interface AdminDashboardProps {
  adminName: string;
  gestures: PreparedGesture[];
  signs: SignCatalogItem[];
  templates: FeedbackTemplate[];
  onSignsChanged: (next: SignCatalogItem[]) => void;
  onTemplatesChanged: (next: FeedbackTemplate[]) => void;
  onSwitchAccount: () => void;
}

type AdminTab = 'overview' | 'templates' | 'signs' | 'benchmark';

export function AdminDashboard({
  adminName,
  gestures,
  signs,
  templates,
  onSignsChanged,
  onTemplatesChanged,
  onSwitchAccount,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [draftTemplates, setDraftTemplates] = useState<Record<string, { textAr: string; speechAr: string }>>({});
  const [draftSigns, setDraftSigns] = useState<Record<string, { category: string; description: string; sourceName: string; sourceLicense: string; isDailyDefault: boolean }>>({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminOverview();
      setOverview(data);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const tMap: Record<string, { textAr: string; speechAr: string }> = {};
    for (const t of templates) {
      tMap[t.id] = { textAr: t.textAr, speechAr: t.speechAr };
    }
    setDraftTemplates(tMap);
  }, [templates]);

  useEffect(() => {
    const sMap: Record<string, { category: string; description: string; sourceName: string; sourceLicense: string; isDailyDefault: boolean }> = {};
    for (const s of signs) {
      sMap[s.id] = {
        category: s.category,
        description: s.description,
        sourceName: s.sourceName,
        sourceLicense: s.sourceLicense,
        isDailyDefault: s.isDailyDefault,
      };
    }
    setDraftSigns(sMap);
  }, [signs]);

  // Real mathematical comparison benchmark executed on the loaded 6 gestures
  const benchmark = useMemo(() => {
    if (gestures.length === 0) return null;
    return runComparisonBenchmark(gestures);
  }, [gestures]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  const handleSaveTemplate = async (id: string) => {
    const draft = draftTemplates[id];
    if (!draft) return;
    setSavingId(id);
    try {
      const { template } = await updateAdminTemplate(id, draft);
      onTemplatesChanged(templates.map((t) => (t.id === id ? template : t)));
      showToast('تم حفظ قالب التغذية الراجعة في قاعدة البيانات.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل الحفظ.');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveSign = async (id: string) => {
    const draft = draftSigns[id];
    if (!draft) return;
    setSavingId(id);
    try {
      const { sign } = await updateAdminSign(id, draft);
      onSignsChanged(
        signs.map((s) =>
          s.id === id
            ? sign
            : draft.isDailyDefault
              ? { ...s, isDailyDefault: false }
              : s
        )
      );
      showToast('تم تحديث توثيق الإشارة بنجاح.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل التحديث.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <main className="relative min-h-dvh overflow-x-hidden bg-[#06070B] px-4 py-6 text-[#F4F5F7] sm:px-6 sm:py-8">
      <ParentBackdrop />
      <div className="relative z-10 mx-auto flex w-full max-w-[980px] flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 pb-4">
          <div className="flex items-baseline gap-3">
            <h1 className="font-kids flex items-center gap-2 text-xl font-bold text-white">
              <ShieldCheck className="h-5 w-5 text-violet-400" />
              إشارة
            </h1>
            <span className="text-[#3A4250]">/</span>
            <p className="text-sm text-[#B4BCC9]">لوحة المدير / المعلمة · {adminName}</p>
          </div>
          <button
            type="button"
            onClick={onSwitchAccount}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-[#DCE1E8] hover:bg-white/[0.1]"
          >
            <LogOut className="h-3.5 w-3.5" />
            خروج
          </button>
        </header>

        <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/12 bg-[#0C0F17]/84 p-1.5">
          {(
            [
              { id: 'overview', label: 'نظرة عامة', Icon: Users },
              { id: 'templates', label: 'قوالب التغذية الراجعة (DB)', Icon: MessageSquareText },
              { id: 'signs', label: 'توثيق الإشارات', Icon: BookOpen },
              { id: 'benchmark', label: 'قياس الدقة (DTW)', Icon: FlaskConical },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`font-kids inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${
                tab === id
                  ? 'bg-violet-500 text-white'
                  : 'text-[#B4BCC9] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </nav>

        {toast && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200">
            {toast}
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="flex flex-col gap-4">
            {loading || !overview ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-white/12 bg-[#0C0F17]/84 p-4">
                    <p className="text-xs text-slate-400">المستخدمين</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{overview.totals.users}</p>
                  </div>
                  <div className="rounded-2xl border border-white/12 bg-[#0C0F17]/84 p-4">
                    <p className="text-xs text-slate-400">العائلات المربوطة</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-teal-300">
                      {overview.totals.families}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/12 bg-[#0C0F17]/84 p-4">
                    <p className="text-xs text-slate-400">إجمالي المحاولات</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-400">
                      {overview.totals.attempts}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/12 bg-[#0C0F17]/84 p-4">
                    <p className="text-xs text-slate-400">حوارات مشتركة</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-violet-300">
                      {overview.totals.sharedExercises}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-white/12 bg-[#0C0F17]/84 p-5">
                  <h2 className="font-kids mb-3 text-base font-bold">دليل العائلات المسجّلة</h2>
                  {overview.families.length === 0 ? (
                    <p className="text-sm text-slate-400">مفيش عائلات مسجّلة لسه.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-sm">
                        <thead>
                          <tr className="border-b border-white/10 text-xs text-slate-400">
                            <th className="py-2">العيلة</th>
                            <th className="py-2">الكود</th>
                            <th className="py-2">الأعضاء</th>
                            <th className="py-2">المحاولات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {overview.families.map((f) => (
                            <tr key={f.id}>
                              <td className="py-2.5 font-semibold">{f.name}</td>
                              <td className="py-2.5 font-mono text-xs text-teal-300" dir="ltr">
                                {f.familyCode}
                              </td>
                              <td className="py-2.5 tabular-nums">{f.memberCount}</td>
                              <td className="py-2.5 tabular-nums">{f.attemptCount}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* TEMPLATES */}
        {tab === 'templates' && (
          <div className="space-y-3 rounded-2xl border border-white/12 bg-[#0C0F17]/84 p-5">
            <div>
              <h2 className="font-kids text-lg font-bold">
                قوالب التغذية الراجعة الثابتة بالعامية المصرية
              </h2>
              <p className="text-xs text-slate-400">
                محفوظة داخل SQLite — النظام لا يستخدم نماذج لغة لتوليد نصائح حركية منعاً للمعلومات المختلقة.
              </p>
            </div>
            <div className="space-y-3">
              {templates.map((t) => {
                const draft = draftTemplates[t.id] ?? { textAr: t.textAr, speechAr: t.speechAr };
                return (
                  <div
                    key={t.id}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-violet-300">
                        {t.parameter === 'ok'
                          ? 'نجاح'
                          : t.parameter === 'rest'
                            ? 'راحة'
                            : PARAMETER_LABELS_AR[t.parameter]}{' '}
                        · {t.mismatchKey}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleSaveTemplate(t.id)}
                        disabled={savingId === t.id}
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-violet-500 px-2.5 text-[11px] font-bold text-white hover:bg-violet-400 disabled:opacity-60"
                      >
                        <Save className="h-3 w-3" />
                        حفظ
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={draft.textAr}
                        onChange={(e) =>
                          setDraftTemplates((prev) => ({
                            ...prev,
                            [t.id]: { ...draft, textAr: e.target.value },
                          }))
                        }
                        className="h-9 rounded-lg border border-white/12 bg-[#090C12] px-3 text-xs text-white focus:border-violet-400 focus:outline-none"
                        placeholder="النص على الشاشة"
                      />
                      <input
                        value={draft.speechAr}
                        onChange={(e) =>
                          setDraftTemplates((prev) => ({
                            ...prev,
                            [t.id]: { ...draft, speechAr: e.target.value },
                          }))
                        }
                        className="h-9 rounded-lg border border-white/12 bg-[#090C12] px-3 text-xs text-white focus:border-violet-400 focus:outline-none"
                        placeholder="النطق الصوتي (TTS)"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SIGNS DOCUMENTATION */}
        {tab === 'signs' && (
          <div className="space-y-3 rounded-2xl border border-white/12 bg-[#0C0F17]/84 p-5">
            <h2 className="font-kids text-lg font-bold">توثيق الإشارات ومصدرها</h2>
            <div className="space-y-3">
              {signs.map((s) => {
                const draft = draftSigns[s.id] ?? {
                  category: s.category,
                  description: s.description,
                  sourceName: s.sourceName,
                  sourceLicense: s.sourceLicense,
                  isDailyDefault: s.isDailyDefault,
                };
                return (
                  <div
                    key={s.id}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-kids text-base font-bold text-white">
                        {s.label}
                      </span>
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-xs text-slate-300">
                          <input
                            type="checkbox"
                            checked={draft.isDailyDefault}
                            onChange={(e) =>
                              setDraftSigns((prev) => ({
                                ...prev,
                                [s.id]: { ...draft, isDailyDefault: e.target.checked },
                              }))
                            }
                          />
                          درس النهاردة الافتراضي
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleSaveSign(s.id)}
                          disabled={savingId === s.id}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-violet-500 px-2.5 text-[11px] font-bold text-white hover:bg-violet-400"
                        >
                          <Save className="h-3 w-3" />
                          حفظ
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={draft.category}
                        onChange={(e) =>
                          setDraftSigns((prev) => ({
                            ...prev,
                            [s.id]: { ...draft, category: e.target.value },
                          }))
                        }
                        className="h-9 rounded-lg border border-white/12 bg-[#090C12] px-3 text-xs text-white"
                        placeholder="التصنيف"
                      />
                      <input
                        value={draft.sourceName}
                        onChange={(e) =>
                          setDraftSigns((prev) => ({
                            ...prev,
                            [s.id]: { ...draft, sourceName: e.target.value },
                          }))
                        }
                        className="h-9 rounded-lg border border-white/12 bg-[#090C12] px-3 text-xs text-white"
                        placeholder="مصدر التوثيق"
                      />
                      <input
                        value={draft.sourceLicense}
                        onChange={(e) =>
                          setDraftSigns((prev) => ({
                            ...prev,
                            [s.id]: { ...draft, sourceLicense: e.target.value },
                          }))
                        }
                        className="h-9 rounded-lg border border-white/12 bg-[#090C12] px-3 text-xs text-white sm:col-span-2"
                        placeholder="الترخيص / الملاحظات"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* REAL DTW BENCHMARK */}
        {tab === 'benchmark' && benchmark && (
          <div className="space-y-4 rounded-2xl border border-white/12 bg-[#0C0F17]/84 p-5">
            <div>
              <h2 className="font-kids text-lg font-bold text-white">
                مقارنة حقيقية: التقييم لكل معامل vs خط الأساس (DTW بسيط)
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                محسوبة لحظياً داخل المتصفح على الإشارات الـ {benchmark.evaluatedSigns} المسجّلة فعلياً
                ({benchmark.positiveTests} عينة صحيحة + {benchmark.negativeTests} عينة خطأ مُصنّعة لكل معامل:
                انقلاب اتجاه، قبض الأصابع، انخفاض الموقع، عكس الحركة).
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4">
                <p className="text-xs font-bold text-amber-300">
                  خط الأساس: DTW قياسي على الفيديو كله
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-xl font-bold tabular-nums">{benchmark.baseline.precision}%</p>
                    <p className="text-[11px] text-slate-300">Precision</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold tabular-nums">{benchmark.baseline.recall}%</p>
                    <p className="text-[11px] text-slate-300">Recall</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold tabular-nums text-rose-300">
                      {benchmark.baseline.falsePositiveRate}%
                    </p>
                    <p className="text-[11px] text-slate-300">إنذارات كاذبة</p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-4">
                <p className="text-xs font-bold text-emerald-300">
                  نظام إشارة: DTW لكل معامل منفصل (4 معاملات)
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-xl font-bold tabular-nums">{benchmark.fourParam.precision}%</p>
                    <p className="text-[11px] text-slate-300">Precision</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold tabular-nums">{benchmark.fourParam.recall}%</p>
                    <p className="text-[11px] text-slate-300">Recall</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold tabular-nums text-emerald-300">
                      {benchmark.fourParam.falsePositiveRate}%
                    </p>
                    <p className="text-[11px] text-slate-300">إنذارات كاذبة</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <p className="font-kids mb-3 text-sm font-bold text-white">
                نسبة كشف الخطأ لكل معامل منفصل (Recall on Perturbations)
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {PARAMETER_ORDER.map((param) => {
                  const stat = benchmark.perParamRecall[param];
                  return (
                    <div
                      key={param}
                      className="rounded-xl border border-white/10 bg-[#0B1020] p-3 text-center"
                    >
                      <p className="font-kids text-xs font-bold text-slate-300">
                        {PARAMETER_LABELS_AR[param]}
                      </p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-violet-300">
                        {stat.rate}%
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {stat.caught} / {stat.total} حالة
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
