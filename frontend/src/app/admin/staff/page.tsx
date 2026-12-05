'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const ROLES = ['مدیرعامل', 'رئیس هیئت‌مدیره', 'مدیر داخلی', 'حسابدار', 'انباردار', 'مشاور', 'مشتری'] as const;
type Role = typeof ROLES[number];
type StaffUser = {
  id: number; mobile: string | null; username: string; first_name: string; last_name: string;
  full_name: string; roles: string[]; role: string; is_active: boolean; is_staff: boolean;
  is_superuser: boolean; date_joined: string;
};
type HistoryItem = {
  id: number; actor: string; target: string; previous_roles: string[];
  new_role: string; created_at: string;
};
type StaffResponse = { count: number; page: number; page_size: number; results: StaffUser[] };

class ApiRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-pink-600 focus:ring-2 focus:ring-pink-100';
const buttonClass = 'rounded-xl border border-pink-200 bg-white px-4 py-2.5 text-sm font-bold text-pink-950 hover:bg-pink-50 disabled:opacity-50';
const number = (value: number) => new Intl.NumberFormat('fa-IR').format(value);
const date = (value: string) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  dateStyle: 'medium', timeStyle: 'short',
}).format(new Date(value));

function getRequestErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) return 'نشست ورود معتبر نیست یا منقضی شده است. لطفاً خارج شوید و دوباره وارد شوید.';
    if (error.status === 403) return 'شما مجوز مدیریت کارکنان و مشاهده این اطلاعات را ندارید. این بخش فقط برای مدیرعامل یا رئیس هیئت‌مدیره مجاز است.';
    if (error.status >= 500) return 'سرور هنگام دریافت اطلاعات کارکنان با خطا مواجه شد. لطفاً کمی بعد دوباره تلاش کنید.';
    return error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

export default function StaffManagementPage() {
  const { token, user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const [rows, setRows] = useState<StaffUser[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [draftRoles, setDraftRoles] = useState<Record<number, Role>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [revoking, setRevoking] = useState<number | null>(null);
  const [showAllAccounts, setShowAllAccounts] = useState(false);
  const [showAllRoleHistory, setShowAllRoleHistory] = useState(false);

  const request = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
    if (!token) throw new Error('نشست کاربری معتبر نیست.');
    const response = await fetch(`${API_URL}/auth/${path}`, {
      ...init,
      headers: {
        Authorization: `Token ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiRequestError(data?.detail || 'درخواست با خطا مواجه شد.', response.status);
    }
    return data as T;
  }, [token]);

  const load = useCallback(async (preserveDrafts = false): Promise<boolean> => {
    if (!token) return false;
    setLoading(true);
    try {
      const query = new URLSearchParams({ page: String(page) });
      if (search.trim()) query.set('search', search.trim());
      const [staff, events] = await Promise.all([
        request<StaffResponse>(`staff/?${query.toString()}`),
        request<HistoryItem[]>('staff/history/'),
      ]);
      setRows(staff.results);
      setCount(staff.count);
      setHistory(events);
      setDraftRoles(prev => Object.fromEntries(staff.results.map(row => [
        row.id,
        (preserveDrafts && prev[row.id] ? prev[row.id] : (row.roles.length === 1 ? row.roles[0] : 'مشتری')) as Role,
      ])));
      return true;
    } catch (err) {
      showToast(getRequestErrorMessage(err, 'دریافت اطلاعات کارکنان ناموفق بود.'),'error');
      return false;
    } finally {
      setLoading(false);
    }
  }, [token, page, search, request]);

  useEffect(() => { if (token && user?.can_manage_staff) void load(); }, [token, user, load]);

  const saveRole = async (row: StaffUser) => {
    const role = draftRoles[row.id];
    if (!role || (row.roles.length === 1 && row.roles[0] === role)) return;
    setSaving(row.id);
    try {
      await request(`staff/${row.id}/role/`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      showToast(`نقش ${row.full_name || row.mobile || row.username} به «${role}» تغییر کرد.`);
      await load(true);
    } catch (err) {
      showToast(getRequestErrorMessage(err, 'تغییر نقش انجام نشد.'), 'error');
    } finally {
      setSaving(null);
    }
  };

  const revokeSuperuser = async (row: StaffUser) => {
    if (!user?.is_superuser || !row.is_superuser || row.id === user.id) return;
    const label = row.full_name || row.mobile || row.username;
    const confirmed = window.confirm(
      `آیا مطمئن هستید دسترسی مدیر سیستمی حساب «${label}» لغو شود؟ این حساب به مشتری عادی تبدیل می‌شود و دسترسی‌های مدیریتی آن حذف خواهد شد.`
    );
    if (!confirmed) return;

    setRevoking(row.id);
    try {
      await request(`staff/${row.id}/revoke-superuser/`, { method: 'POST' });
      showToast(`دسترسی مدیر سیستمی حساب ${label} لغو شد و نقش آن به مشتری تغییر کرد.`);
      await load(true);
    } catch (err) {
      showToast(getRequestErrorMessage(err, 'لغو دسترسی مدیر سیستمی انجام نشد.'), 'error');
    } finally {
      setRevoking(null);
    }
  };


  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    void load();
  };

  if (authLoading) return <main className="grid min-h-[50vh] place-items-center">در حال بررسی دسترسی...</main>;
  if (!user || !token) return <main className="container mx-auto px-4 py-16 text-center">برای مدیریت کارکنان وارد حساب شوید.</main>;
  if (!user.can_manage_staff) return <main className="container mx-auto px-4 py-16 text-center text-amber-800">فقط مدیرعامل یا رئیس هیئت‌مدیره مجاز به مدیریت کارکنان هستند.</main>;

  return (
    <main className="min-h-screen bg-page py-8" dir="rtl">
      <div className="container mx-auto max-w-7xl space-y-6 px-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-label">مدیریت فروشگاه</p>
            <h1 className="text-3xl font-bold text-pink-950">کارکنان و نقش‌ها</h1>
            <p className="mt-2 text-sm text-slate-600">تخصیص یکی از هفت نقش استاندارد و مشاهده سوابق تغییر نقش</p>
          </div>
        </header>


        <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 shadow-sm sm:p-6">
          <div className="mb-4">
            <p className="text-xs font-bold text-violet-800">مرجع تصمیم‌گیری مدیران</p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">راهنمای نقش‌ها، وظایف و دسترسی‌ها</h2>
            <p className="mt-2 text-sm leading-7 text-slate-700">
              پیش از تخصیص نقش، مسئولیت‌های آن را در زنجیره‌های کاری و حدود اختیارش بررسی کنید. این راهنما ساختار عملیاتی مصوب مادوان را توضیح می‌دهد؛ دسترسی‌های فنی سامانه نیز در کنار آن مشخص شده‌اند.
            </p>
          </div>

          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-7 text-amber-950">
            <strong>نکته درباره وضعیت فعلی سامانه:</strong> نقش «انباردار» جایگزین نام قدیمی «ثبت‌کننده» شده است. با اجرای فرمان تنظیم نقش‌ها، عضویت کارکنان دارای نقش قدیمی به نقش جدید منتقل می‌شود. گردش خروج فروش نیز پس از پرداخت از طریق سند انبار و تأییدهای لازم انجام خواهد شد.
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <article className="rounded-xl border border-amber-200 bg-white p-4">
              <h3 className="font-bold text-amber-950">مدیرعامل و رئیس هیئت‌مدیره</h3>
              <p className="mt-2 text-sm leading-7 text-slate-700">دو جایگاه هم‌سطح در بالاترین سطح مدیریت کسب‌وکار؛ مسئول نظارت کلان، تصمیم‌های نهایی، کنترل عملکرد واحدها و رسیدگی به موارد استثنایی.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>اختیارات:</strong> انجام یا تأیید اقدامات کسب‌وکار در زنجیره‌های انبار، مالی، سفارش و مرجوعی؛ مشاهده گزارش‌های مدیریتی و اقدام در مراحل پایین‌تر در صورت نیاز.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>اصل حسابرسی:</strong> حتی اگر یکی از این دو نفر به‌جای نقش پایین‌تر اقدام کند، نام و هویت واقعی همان اقدام‌کننده باید در سوابق ثبت شود.</p>
            </article>

            <article className="rounded-xl border border-pink-200 bg-white p-4">
              <h3 className="font-bold text-pink-950">مدیر داخلی</h3>
              <p className="mt-2 text-sm leading-7 text-slate-700">مسئول اداره عملیات روزمره، نظارت بر اجرای رویه‌ها و تأیید مدیریتی اسناد پس از بررسی تخصصی.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>وظایف:</strong> تأیید نهایی اسناد ورود و خروج انبار، مدیریت وضعیت سفارش‌ها و هزینه ارسال، رسیدگی به مغایرت‌ها و بررسی درخواست‌های مرجوعی طبق سطح دسترسی.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>دسترسی‌های فعال:</strong> تأیید نهایی اسناد انبار، مشاهده گزارش‌ها، مدیریت حداقل موجودی، مدیریت وضعیت سفارش، هزینه ارسال، مغایرت‌ها و بررسی درخواست مرجوعی.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>محدودیت:</strong> جایگزین ثبت فیزیکی انباردار یا بررسی تخصصی حسابدار نیست؛ اقدام مدیریتی باید بر پایه سوابق و مستندات قبلی باشد.</p>
            </article>

            <article className="rounded-xl border border-sky-200 bg-white p-4">
              <h3 className="font-bold text-sky-950">حسابدار</h3>
              <p className="mt-2 text-sm leading-7 text-slate-700">مسئول کنترل مالی، بررسی صحت اسناد نیازمند بررسی تخصصی و تطبیق مبالغ و سوابق؛ همچنین ناظر مالی فروش‌های آنلاین.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>وظایف:</strong> بررسی اسناد ورود، خرید و سایر اسناد نیازمند بررسی حسابداری؛ تطبیق مالی اسناد فروش آنلاین و مشاهده گزارش‌های انبار. سند خروج فروش آنلاین برای حسابدار قابل مشاهده و تطبیق است، اما برای تأیید مدیریتی آن نیازی به تأیید حسابدار نیست.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>دسترسی‌های فعال:</strong> بررسی اسناد نیازمند بررسی حسابداری، مشاهده و تطبیق مالی اسناد فروش آنلاین و مشاهده گزارش‌های انبار.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>محدودیت:</strong> به‌تنهایی تأیید مدیریتی نهایی یا ثبت عملیات فیزیکی انبار را انجام نمی‌دهد.</p>
            </article>

            <article className="rounded-xl border border-emerald-200 bg-white p-4">
              <h3 className="font-bold text-emerald-950">انباردار</h3>
              <p className="mt-2 text-sm leading-7 text-slate-700">مسئول اجرای عملیات فیزیکی و ثبت دقیق رویدادهای موجودی؛ از دریافت کالا تا آماده‌سازی و تحویل سفارش.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>وظایف:</strong> ثبت ورود کالا و اطلاعات بچ، شمارش و کنترل کالا، جمع‌آوری سفارش، ثبت خروج، ثبت دریافت کالای مرجوعی در قرنطینه و اعلام مغایرت یا ضایعات.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>دسترسی‌های فعال:</strong> ایجاد اسناد انبار و ثبت تحویل سفارش آماده‌شده به شرکت حمل‌ونقل؛ مشاهده صف سفارش‌های در حال آماده‌سازی.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>محدودیت:</strong> ثبت سند به معنی تأیید نهایی آن نیست؛ اسناد نیازمند بررسی از زنجیره حسابداری و مدیریتی عبور می‌کنند و سند فروش آنلاین مستقیماً برای تأیید مدیریتی ارسال می‌شود.</p>
            </article>

            <article className="rounded-xl border border-indigo-200 bg-white p-4">
              <h3 className="font-bold text-indigo-950">مشاور</h3>
              <p className="mt-2 text-sm leading-7 text-slate-700">مسئول راهنمایی مشتری درباره انتخاب کالا، ویژگی‌ها، سایزبندی و استفاده مناسب از محصولات.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>وضعیت دسترسی فعلی:</strong> هنوز مجوز اختصاصی Backend و ابزار مستقل مدیریت مشاوره برای این نقش تعریف نشده است؛ شرح وظایف آن، هدف طراحی نقش است و نه قابلیت تکمیل‌شده.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>محدودیت:</strong> دسترسی به ثبت یا تأیید اسناد انبار، تغییر قیمت و تخفیف یا مدیریت کارکنان ندارد.</p>
            </article>

            <article className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="font-bold text-slate-950">مشتری</h3>
              <p className="mt-2 text-sm leading-7 text-slate-700">استفاده‌کننده از فروشگاه برای مشاهده محصولات، ثبت سفارش و پیگیری خدمات پس از خرید.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>وظایف و امکانات:</strong> مدیریت اطلاعات حساب، سبد خرید، پرداخت، مشاهده وضعیت مالی و عملیاتی سفارش، ثبت درخواست مرجوعی و پیگیری نتیجه آن.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>محدودیت:</strong> فقط به اطلاعات و سفارش‌های متعلق به حساب خودش دسترسی دارد و به ابزارهای داخلی کارکنان دسترسی ندارد.</p>
            </article>

            <article className="rounded-xl border border-slate-300 bg-slate-100 p-4 lg:col-span-2">
              <h3 className="font-bold text-slate-950">مدیر کل سیستم (Superuser)</h3>
              <p className="mt-2 text-sm leading-7 text-slate-700">حساب فنی و زیرساختی برای نگهداری و پیکربندی کل سامانه، رفع اشکال و مدیریت سطح سیستم است؛ با نقش‌های عملیاتی کسب‌وکار یکسان نیست.</p>
              <p className="mt-2 text-sm leading-7 text-slate-700"><strong>اختیارات:</strong> دسترسی کامل مدیریتی در سطح Django و سامانه. این دسترسی باید به حداقل افراد ضروری محدود و استفاده از آن قابل حسابرسی باشد. این حساب یک نقش عادی قابل تخصیص از فهرست کارکنان نیست.</p>
            </article>
          </div>

          <div className="mt-4 rounded-xl border border-violet-200 bg-white p-4">
            <h3 className="font-bold text-slate-900">زنجیره‌های اصلی انجام و تأیید کار</h3>
            <div className="mt-3 grid gap-3 text-sm md:grid-cols-2">
              <div className="rounded-lg bg-emerald-50 p-3">
                <strong className="text-emerald-950">ورود کالا به انبار</strong>
                <p className="mt-2 leading-7 text-slate-700">انباردار: ثبت و مستندسازی ← حسابدار: بررسی سند ← مدیر داخلی یا مدیرعامل/رئیس هیئت‌مدیره: تأیید نهایی</p>
              </div>
              <div className="rounded-lg bg-sky-50 p-3">
                <strong className="text-sky-950">خروج فروش و آماده‌سازی سفارش</strong>
                <p className="mt-2 leading-7 text-slate-700">پس از پرداخت، سفارش برای آماده‌سازی به انبار ارجاع می‌شود: انباردار: جمع‌آوری و ارسال سند خروج ← مدیر داخلی یا مدیرعامل/رئیس هیئت‌مدیره: تأیید نهایی و ثبت خروج قطعی ← ثبت تحویل به حمل‌ونقل. حسابدار در تمام مراحل به سند و مبالغ فروش برای مشاهده، تطبیق و گزارش‌گیری دسترسی دارد، اما تأیید حسابدار پیش‌شرط خروج فروش آنلاین نیست.</p>
              </div>
              <div className="rounded-lg bg-amber-50 p-3">
                <strong className="text-amber-950">مرجوعی و بازگشت کالا</strong>
                <p className="mt-2 leading-7 text-slate-700">مشتری: ثبت و پیگیری درخواست ← مدیر داخلی یا مدیر مجاز: بررسی درخواست ← انباردار: دریافت و قرنطینه کالا ← بررسی و تأیید سند انبار طبق زنجیره مالی و مدیریتی</p>
              </div>
              <div className="rounded-lg bg-violet-50 p-3">
                <strong className="text-violet-950">بازپرداخت وجه</strong>
                <p className="mt-2 leading-7 text-slate-700">بررسی استحقاق بازپرداخت و ثبت مستندات مالی ← پیگیری وضعیت واریز تا ثبت نتیجه موفق یا ناموفق؛ تأیید درخواست مرجوعی به‌تنهایی به معنی واریز وجه نیست.</p>
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs leading-6 text-slate-600">
            دسترسی‌های فنی فعلی نیز در Backend کنترل می‌شوند و این راهنما جایگزین کنترل مجوز نیست. در تکمیل گردش‌های کاری، متن این راهنما و مجوزهای واقعی باید با هم بازبینی شوند.
          </p>
        </section>

        <section className="rounded-2xl border border-pink-200 bg-rose-50/60 p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-900">فهرست حساب‌ها</h2>
              <p className="mt-1 text-sm text-slate-600"><>تعداد کل: {number(count)} · نمایش ۲۵ حساب در هر صفحه</></p>
            </div>
            <button type="button" className={buttonClass + ' transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-400 hover:bg-pink-50 hover:shadow-sm active:translate-y-0 active:scale-[0.98]'} onClick={async () => { const refreshed = await load(true); if (refreshed) showToast('اطلاعات کارکنان با موفقیت به‌روزرسانی شد.'); }} disabled={loading}>{loading ? 'در حال دریافت...' : 'به‌روزرسانی'}</button>
          </div>
          <form onSubmit={submitSearch} className="mb-4 flex flex-col gap-2 sm:flex-row">
            <input className={inputClass} value={search} onChange={event => setSearch(event.target.value)} placeholder="جست‌وجو با نام، نام خانوادگی یا شماره موبایل" />
            <button className="rounded-xl bg-pink-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-pink-900">جست‌وجو</button>
          </form>
          <p className="mb-4 text-xs text-slate-600">
            هر بار ثبت نقش فقط روی همان حساب اعمال می‌شود؛ انتخاب‌های ذخیره‌نشده سایر حساب‌ها پس از ثبت حفظ می‌شوند.
          </p>

          {loading ? <p className="py-10 text-center text-slate-600">در حال دریافت اطلاعات...</p> : rows.length === 0 ? (
            <p className="rounded-xl bg-white p-8 text-center text-slate-600">حسابی پیدا نشد.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-separate border-spacing-y-2 text-sm">
                <thead><tr className="text-right text-slate-600">
                  <th className="px-3 py-2">کاربر</th><th className="px-3 py-2">شماره موبایل</th>
                  <th className="px-3 py-2">وضعیت</th><th className="px-3 py-2">نقش فعلی</th>
                  <th className="px-3 py-2">نقش جدید</th><th className="px-3 py-2">عملیات</th>
                </tr></thead>
                <tbody>
                  {(showAllAccounts ? rows : rows.slice(0, 5)).map(row => (
                    <tr key={row.id} className="bg-white shadow-sm [&>td]:border-y [&>td]:border-pink-100 [&>td]:px-3 [&>td]:py-3 first:[&>td]:rounded-r-xl last:[&>td]:rounded-l-xl">
                      <td className="font-bold text-slate-900">{row.full_name || row.username}
                        {row.is_superuser && <span className="mr-2 rounded-md bg-amber-100 px-2 py-1 text-xs text-amber-900">مدیر سیستمی</span>}
                      </td>
                      <td dir="ltr" className="text-right text-slate-700">{row.mobile || '—'}</td>
                      <td><span className={row.is_active ? 'rounded-full bg-emerald-100 px-2.5 py-1 text-xs text-emerald-800' : 'rounded-full bg-red-100 px-2.5 py-1 text-xs text-red-800'}>{row.is_active ? 'فعال' : 'غیرفعال'}</span></td>
                      <td className="text-slate-700">{row.roles.length ? row.roles.join('، ') : 'بدون نقش'}</td>
                      <td>
                        <select className={inputClass} value={draftRoles[row.id] ?? 'مشتری'} disabled={row.is_superuser || row.id === user.id} onChange={event => setDraftRoles(prev => ({ ...prev, [row.id]: event.target.value as Role }))}>
                          {ROLES.map(role => <option key={role} value={role}>{role}</option>)}
                        </select>
                      </td>
                      <td className="space-y-2">
                        {row.is_superuser ? (
                          user.is_superuser && row.id !== user.id ? (
                            <button type="button" className="block rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-red-800 hover:shadow-md active:scale-[0.98] disabled:opacity-40" disabled={revoking === row.id} onClick={() => void revokeSuperuser(row)}>
                              {revoking === row.id ? 'در حال لغو دسترسی...' : 'لغو دسترسی ادمین'}
                            </button>
                          ) : <span className="text-xs text-slate-500">حساب مدیر سیستمی محافظت‌شده</span>
                        ) : (
                          <button type="button" className="rounded-lg bg-pink-800 px-3 py-2 text-xs font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-pink-900 hover:shadow-md active:scale-[0.98] disabled:opacity-40" disabled={saving === row.id || row.id === user.id || (row.roles.length === 1 && row.roles[0] === draftRoles[row.id])} onClick={() => void saveRole(row)}>{saving === row.id ? 'در حال ذخیره...' : 'ثبت نقش'}</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows.length > 5 && <button type="button" className={buttonClass + ' mt-3'} onClick={() => setShowAllAccounts(value => !value)}>{showAllAccounts ? 'نمایش کمتر' : `نمایش همه ${number(rows.length)} حساب این صفحه`}</button>}
          <div className="mt-4 flex items-center justify-between gap-3">
            <button type="button" className={buttonClass} disabled={page <= 1 || loading} onClick={() => setPage(value => Math.max(1, value - 1))}>صفحه قبل</button>
            <span className="text-sm text-slate-600">صفحه {number(page)} از {number(Math.max(1, Math.ceil(count / 25)))}</span>
            <button type="button" className={buttonClass} disabled={page * 25 >= count || loading} onClick={() => setPage(value => value + 1)}>صفحه بعد</button>
          </div>
        </section>

        <section className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-sm sm:p-6">
          <h2 className="text-xl font-bold text-slate-900">سوابق تغییر نقش</h2>
          <p className="mt-1 text-sm text-slate-600">۵۰ تغییر آخر به همراه اقدام‌کننده، نقش قبلی و نقش جدید</p>
          {history.length === 0 ? <p className="mt-4 rounded-xl bg-white p-5 text-sm text-slate-600">هنوز تغییری ثبت نشده است.</p> : (
            <div className="mt-4 space-y-2">
              {(showAllRoleHistory ? history : history.slice(0, 5)).map(item => (
                <article key={item.id} className="rounded-xl border border-sky-100 bg-white p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-slate-900">{item.target}</strong>
                    <time className="text-xs text-slate-500">{date(item.created_at)}</time>
                  </div>
                  <p className="mt-2 text-slate-700">تغییر توسط {item.actor}: {item.previous_roles.join('، ') || 'بدون نقش'} ← <strong className="text-pink-900">{item.new_role}</strong></p>
                </article>
              ))}
            </div>
          )}
          {history.length > 5 && <button type="button" className={buttonClass + ' mt-3'} onClick={() => setShowAllRoleHistory(value => !value)}>{showAllRoleHistory ? 'نمایش کمتر' : `نمایش همه ${number(history.length)} تغییر`}</button>}
        </section>
      </div>
    </main>
  );
}
