import { FormEvent, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Camera,
  Loader2,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { AuthUser, UserRole } from '../types/gesture';
import { demoEnter } from '../lib/api';
import { KidsBackdrop } from './KidsBackdrop';
import { ParentBackdrop } from './ParentBackdrop';

interface AuthGateProps {
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [role, setRole] = useState<UserRole>('child');
  const [mode, setMode] = useState<'register' | 'signin'>('register');
  const [name, setName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const isChild = role === 'child';
  const isAdmin = role === 'admin';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { user } = await demoEnter({
        role,
        name: name.trim() || undefined,
        email: email.trim() || undefined,
      });
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حصلت مشكلة، جرّب تاني.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      className={`relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-8 transition-colors duration-500 ${
        isChild ? 'bg-[#4E7CEB] text-slate-800' : 'bg-[#06070B] text-[#F4F5F7]'
      }`}
    >
      {isChild ? <KidsBackdrop /> : <ParentBackdrop />}

      <div className="relative z-10 w-full max-w-[470px]">
        <div className="mb-6 text-center">
          <div className="inline-flex items-center justify-center gap-2">
            {isChild && (
              <Star
                className="animate-wiggle-gentle h-6 w-6 fill-yellow-300 text-yellow-300 drop-shadow-[0_2px_6px_rgba(250,204,21,0.55)]"
                aria-hidden="true"
              />
            )}
            <h1
              className={`font-kids text-4xl font-extrabold tracking-tight transition-colors ${
                isChild
                  ? 'text-white drop-shadow-[0_3px_12px_rgba(30,58,138,0.45)]'
                  : 'text-[#F4F5F7]'
              }`}
            >
              إشارة
            </h1>
            {isChild && (
              <Sparkles
                className="animate-twinkle h-6 w-6 text-yellow-200 drop-shadow-[0_2px_6px_rgba(255,255,255,0.55)]"
                aria-hidden="true"
              />
            )}
          </div>
          <p
            className={`mt-2 text-xs font-semibold sm:text-sm ${
              isChild
                ? 'inline-block rounded-2xl bg-white/92 px-4 py-1 text-indigo-900 shadow-sm backdrop-blur-sm'
                : 'text-[#C2CAD6]'
            }`}
          >
            {isChild
              ? 'تقييم تفصيلي · تعلّم شخصي · أسرة كوحدة واحدة'
              : isAdmin
                ? 'لوحة مدير النظام: القوالب، الإشارات، وقياس دقة DTW'
                : 'اتعلّم نفس الإشارات مع طفلك وتابع تقرير الأسبوع'}
          </p>
        </div>

        <div
          className={`overflow-hidden rounded-3xl border-2 backdrop-blur-md transition-all duration-300 ${
            isChild
              ? 'border-sky-200 bg-white/95 shadow-[0_24px_60px_-20px_rgba(14,165,233,0.28)]'
              : 'border-white/14 bg-[#0C0F17]/88 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85)]'
          }`}
        >
          {/* 3-Role Selector */}
          <div
            className={`border-b p-4 ${
              isChild ? 'border-amber-100' : 'border-white/8'
            }`}
          >
            <p
              className={`mb-2.5 text-xs font-semibold ${
                isChild ? 'text-slate-500' : 'text-[#96A0B0]'
              }`}
            >
              عايز تدخل إزاي؟
            </p>
            <div
              className="grid grid-cols-3 gap-2"
              role="radiogroup"
              aria-label="اختار نوع الحساب"
            >
              <button
                type="button"
                role="radio"
                aria-checked={role === 'child'}
                onClick={() => setRole('child')}
                className={`flex flex-col items-start gap-1 rounded-2xl border-2 px-3 py-2.5 text-right transition-all ${
                  role === 'child'
                    ? 'border-emerald-400 bg-emerald-50 text-slate-900 shadow-sm'
                    : 'border-white/10 bg-white/[0.02] text-[#96A0B0] hover:border-white/20 hover:text-[#DCE1E8]'
                }`}
              >
                <Camera
                  className={`h-4 w-4 ${
                    role === 'child' ? 'text-emerald-500' : 'text-[#818B9B]'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-kids text-sm font-bold">طفل</span>
                <span
                  className={`text-[10px] leading-snug ${
                    role === 'child' ? 'text-emerald-700' : 'text-[#8C96A6]'
                  }`}
                >
                  كاميرا وتدريب
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={role === 'parent'}
                onClick={() => setRole('parent')}
                className={`flex flex-col items-start gap-1 rounded-2xl border-2 px-3 py-2.5 text-right transition-all ${
                  role === 'parent'
                    ? 'border-teal-400/70 bg-teal-500/12 text-[#F4F5F7]'
                    : isChild
                      ? 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                      : 'border-white/10 bg-white/[0.02] text-[#96A0B0] hover:border-white/20'
                }`}
              >
                <BarChart3
                  className={`h-4 w-4 ${
                    role === 'parent' ? 'text-teal-400' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-kids text-sm font-bold">ولي أمر</span>
                <span
                  className={`text-[10px] leading-snug ${
                    role === 'parent'
                      ? 'text-teal-300'
                      : isChild
                        ? 'text-slate-500'
                        : 'text-[#8C96A6]'
                  }`}
                >
                  تعلّم ومتابعة
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={role === 'admin'}
                onClick={() => setRole('admin')}
                className={`flex flex-col items-start gap-1 rounded-2xl border-2 px-3 py-2.5 text-right transition-all ${
                  role === 'admin'
                    ? 'border-violet-400/70 bg-violet-500/15 text-[#F4F5F7]'
                    : isChild
                      ? 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                      : 'border-white/10 bg-white/[0.02] text-[#96A0B0] hover:border-white/20'
                }`}
              >
                <ShieldCheck
                  className={`h-4 w-4 ${
                    role === 'admin' ? 'text-violet-300' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-kids text-sm font-bold">مدير</span>
                <span
                  className={`text-[10px] leading-snug ${
                    role === 'admin'
                      ? 'text-violet-300'
                      : isChild
                        ? 'text-slate-500'
                        : 'text-[#8C96A6]'
                  }`}
                >
                  معلمة / مشرف
                </span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 p-5" noValidate>
            <div
              className={`mb-1 flex items-center justify-between border-b pb-2.5 ${
                isChild ? 'border-amber-100' : 'border-white/8'
              }`}
            >
              <span
                className={`font-kids text-base font-bold ${
                  isChild ? 'text-slate-800' : 'text-[#F4F5F7]'
                }`}
              >
                {isAdmin
                  ? mode === 'register'
                    ? 'حساب مدير جديد'
                    : 'دخول المدير'
                  : mode === 'register'
                    ? isChild
                      ? 'حساب طفل جديد'
                      : 'حساب ولي أمر جديد'
                    : isChild
                      ? 'دخول الطفل'
                      : 'دخول ولي الأمر'}
              </span>
              <button
                type="button"
                onClick={() => setMode((m) => (m === 'register' ? 'signin' : 'register'))}
                className={`shrink-0 whitespace-nowrap text-xs font-semibold transition-colors ${
                  isChild
                    ? 'text-emerald-600 hover:text-emerald-700'
                    : isAdmin
                      ? 'text-violet-300 hover:text-violet-200'
                      : 'text-teal-400 hover:text-teal-300'
                }`}
              >
                {mode === 'register' ? 'عندك حساب؟ ادخل' : 'حساب جديد؟ سجّل'}
              </button>
            </div>

            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className={`mb-1 block text-xs font-semibold ${
                    isChild ? 'text-slate-600' : 'text-[#B4BCC9]'
                  }`}
                >
                  {isChild ? 'اسم الطفل' : isAdmin ? 'الاسم' : 'اسمك'}
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    isChild ? 'مثلاً: عمر أو ملك' : isAdmin ? 'مثلاً: أ. سلمى' : 'مثلاً: ماما سارة'
                  }
                  className={`h-10 w-full rounded-xl border-2 px-3.5 text-sm transition-colors focus:outline-none ${
                    isChild
                      ? 'border-slate-200 bg-[#FFFBF5] text-slate-900 placeholder:text-slate-400 focus:border-emerald-400'
                      : 'border-white/12 bg-[#0E1013] text-[#F4F5F7] placeholder:text-[#5B6472] focus:border-teal-400/70'
                  }`}
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className={`mb-1 block text-xs font-semibold ${
                  isChild ? 'text-slate-600' : 'text-[#B4BCC9]'
                }`}
              >
                البريد الإلكتروني
              </label>
              <input
                id="auth-email"
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                dir="ltr"
                className={`h-10 w-full rounded-xl border-2 px-3.5 text-right text-sm transition-colors focus:outline-none ${
                  isChild
                    ? 'border-slate-200 bg-[#FFFBF5] text-slate-900 placeholder:text-slate-400 focus:border-emerald-400'
                    : 'border-white/12 bg-[#0E1013] text-[#F4F5F7] placeholder:text-[#5B6472] focus:border-teal-400/70'
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className={`mb-1 block text-xs font-semibold ${
                  isChild ? 'text-slate-600' : 'text-[#B4BCC9]'
                }`}
              >
                كلمة السر
              </label>
              <input
                id="auth-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                dir="ltr"
                className={`h-10 w-full rounded-xl border-2 px-3.5 text-right text-sm transition-colors focus:outline-none ${
                  isChild
                    ? 'border-slate-200 bg-[#FFFBF5] text-slate-900 placeholder:text-slate-400 focus:border-emerald-400'
                    : 'border-white/12 bg-[#0E1013] text-[#F4F5F7] placeholder:text-[#5B6472] focus:border-teal-400/70'
                }`}
              />
            </div>

            {error && (
              <p
                role="alert"
                className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                  isChild
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-rose-500/15 text-rose-200'
                }`}
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className={`font-kids mt-2 inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-4 text-base font-bold transition-all active:scale-[0.98] disabled:opacity-60 ${
                isChild
                  ? 'bg-emerald-500 text-white shadow-[0_5px_0_0_#15803D] hover:bg-emerald-400'
                  : isAdmin
                    ? 'bg-violet-500 text-white hover:bg-violet-400'
                    : 'bg-teal-400 text-[#051C1B] hover:bg-teal-300'
              }`}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <>
                  {isChild
                    ? 'ابدأ التدريب'
                    : isAdmin
                      ? 'افتح لوحة المدير'
                      : 'افتح حساب ولي الأمر'}
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
