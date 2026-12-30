import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageCircleHeart,
  Send,
  Users,
} from 'lucide-react';
import {
  getSignMeta,
  PreparedGesture,
  SharedExercise,
  UserRole,
} from '../types/gesture';
import {
  confirmSharedExercise,
  createSharedExercise,
  fetchSharedExercises,
} from '../lib/api';
import { formatRelativeTime } from '../lib/progressStore';

interface SharedExerciseViewProps {
  role: UserRole;
  gestures: PreparedGesture[];
  familyCode: string | null;
  dark?: boolean;
  onPracticeSign?: (signId: string) => void;
}

const DIALOGUE_PROMPTS: Record<string, { prompt: string; reply: string }> = {
  'انا محتاج مساعدتك': {
    prompt: 'أنا محتاج مساعدتك دلوقتي',
    reply: 'أنا معاك، انت محتاج مساعدتي في إيه؟',
  },
  'انت محتاج مساعدتي؟': {
    prompt: 'انت محتاج مساعدتي؟',
    reply: 'أيوه، شكراً إنك سألتني',
  },
  'مساعدة': {
    prompt: 'ممكن مساعدة؟',
    reply: 'طبعاً، أنا جايلك حالاً',
  },
  'خطر': {
    prompt: 'انتبه، فيه خطر هنا',
    reply: 'فهمتك، هنبعد عن المكان فوراً',
  },
  'اسعاف': {
    prompt: 'محتاجين إسعاف بسرعة',
    reply: 'فهمتك، هنطلب الإسعاف دلوقتي',
  },
  'شرطة': {
    prompt: 'محتاجين نتصل بالشرطة',
    reply: 'فهمتك، أنا بتواصل معاهم',
  },
};

export function SharedExerciseView({
  role,
  gestures,
  familyCode,
  dark = false,
  onPracticeSign,
}: SharedExerciseViewProps) {
  const [exercises, setExercises] = useState<SharedExercise[]>([]);
  const [selectedSignId, setSelectedSignId] = useState<string>(
    gestures.find((g) => g.label === 'انا محتاج مساعدتك')?.id ?? gestures[0]?.id ?? ''
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSharedExercises();
      setExercises(res.exercises);
    } catch {
      // Ignore if family not linked yet
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedGesture =
    gestures.find((g) => g.id === selectedSignId) ?? gestures[0];
  const pair =
    (selectedGesture && DIALOGUE_PROMPTS[selectedGesture.label]) ?? {
      prompt: selectedGesture ? `عملت إشارة "${selectedGesture.label}"` : '',
      reply: 'فهمت إشارتك وكرّرتها معاك',
    };

  const handleStart = async () => {
    if (!selectedGesture) return;
    setBusy(true);
    setMessage(null);
    try {
      await createSharedExercise({
        signId: selectedGesture.id,
        promptText: pair.prompt,
        replyText: pair.reply,
        score: 0.85,
      });
      setMessage('اتسجّلت رسالة التواصل! الطرف التاني يقدر يأكد فهمه من حسابه.');
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'حصلت مشكلة.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (id: string) => {
    setBusy(true);
    try {
      await confirmSharedExercise(id, 0.9);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const cardBg = dark
    ? 'border-white/12 bg-[#0C0F17]/86 text-slate-100'
    : 'border-white/95 bg-white/95 text-slate-800 shadow-sm';

  return (
    <div className="flex flex-col gap-4">
      <div className={`rounded-3xl border-2 p-5 ${cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MessageCircleHeart
              className={`h-6 w-6 ${dark ? 'text-teal-400' : 'text-pink-500'}`}
              aria-hidden="true"
            />
            <div>
              <h2 className="font-kids text-xl font-extrabold">
                تمرين التواصل المشترك
              </h2>
              <p
                className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}
              >
                حوار قصير بالإشارات بين الطفل وولي الأمر لتأكيد الفهم مع بعض.
              </p>
            </div>
          </div>
          {familyCode && (
            <span
              className={`rounded-xl px-3 py-1 text-xs font-bold tracking-wider ${
                dark
                  ? 'bg-teal-500/15 text-teal-300'
                  : 'bg-indigo-50 text-indigo-700'
              }`}
              dir="ltr"
            >
              {familyCode}
            </span>
          )}
        </div>

        {/* Choose sign for the dialogue */}
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {gestures.map((g) => {
            const active = g.id === selectedSignId;
            const meta = getSignMeta(g.label);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedSignId(g.id)}
                className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2 transition-all ${
                  active
                    ? dark
                      ? 'border-teal-400 bg-teal-500/15'
                      : 'border-emerald-500 bg-emerald-50'
                    : dark
                      ? 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                      : 'border-slate-100 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                <img
                  src={meta.hintImage}
                  alt={g.label}
                  className="h-10 w-10 rounded-xl object-cover"
                />
                <span className="font-kids line-clamp-2 text-center text-[10px] font-bold leading-tight">
                  {g.label}
                </span>
              </button>
            );
          })}
        </div>

        {selectedGesture && (
          <div
            className={`mt-4 rounded-2xl border p-4 ${
              dark
                ? 'border-white/10 bg-white/[0.03]'
                : 'border-sky-100 bg-sky-50/70'
            }`}
          >
            <div className="flex flex-col gap-2 text-sm">
              <p>
                <span className="font-kids font-bold text-emerald-500">
                  {role === 'child' ? 'دورك (الطفل):' : 'دورك (ولي الأمر):'}
                </span>{' '}
                اعمِل إشارة <strong>&quot;{selectedGesture.label}&quot;</strong> — معناها:{' '}
                {pair.prompt}
              </p>
              <p className={dark ? 'text-slate-300' : 'text-slate-600'}>
                <span className="font-kids font-bold text-sky-500">
                  الرد المتوقع:
                </span>{' '}
                {pair.reply}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleStart}
                disabled={busy}
                className="font-kids inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-white shadow-sm hover:bg-emerald-400 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                سجّل إرسال الإشارة للطرف التاني
              </button>
              {onPracticeSign && (
                <button
                  type="button"
                  onClick={() => onPracticeSign(selectedGesture.id)}
                  className={`font-kids inline-flex h-10 items-center rounded-xl border px-4 text-xs font-bold transition-colors ${
                    dark
                      ? 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                      : 'border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                  }`}
                >
                  تدرّب عليها بالكاميرا الأول
                </button>
              )}
            </div>
            {message && (
              <p
                className={`mt-2.5 text-xs font-semibold ${
                  dark ? 'text-teal-300' : 'text-emerald-700'
                }`}
              >
                {message}
              </p>
            )}
          </div>
        )}
      </div>

      {/* History & Partner confirmation */}
      <div className={`overflow-hidden rounded-3xl border-2 ${cardBg}`}>
        <div
          className={`flex items-center gap-2 border-b px-5 py-3 ${
            dark ? 'border-white/10' : 'border-slate-100'
          }`}
        >
          <Users className="h-4 w-4 text-teal-500" aria-hidden="true" />
          <h3 className="font-kids text-sm font-extrabold">
            سجل الحوارات المشتركة
          </h3>
        </div>

        {loading ? (
          <div className="flex justify-center p-6">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
          </div>
        ) : exercises.length === 0 ? (
          <p
            className={`px-5 py-6 text-sm ${
              dark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            لسه مفيش تمرين تواصل مشترك متسجّل. ابدأ أول حوار بالإشارات فوق!
          </p>
        ) : (
          <ul
            className={`divide-y ${
              dark ? 'divide-white/8' : 'divide-slate-100'
            }`}
          >
            {exercises.map((ex) => (
              <li
                key={ex.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-kids font-bold">
                    {ex.initiatorName}{' '}
                    <span className="font-normal opacity-70">
                      ({ex.initiatorRole === 'child' ? 'طفل' : 'ولي أمر'}) ·{' '}
                      {ex.signLabel}
                    </span>
                  </p>
                  <p
                    className={`mt-0.5 text-xs ${
                      dark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {ex.promptText} ← {ex.replyText} ·{' '}
                    {formatRelativeTime(ex.createdAt)}
                  </p>
                </div>

                {ex.partnerConfirmed ? (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-500">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    تم تأكيد الفهم
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleConfirm(ex.id)}
                    disabled={busy}
                    className="font-kids inline-flex h-8 items-center gap-1 rounded-xl bg-amber-500 px-3 text-xs font-bold text-white hover:bg-amber-400"
                  >
                    أكّد إنك فهمتها
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
