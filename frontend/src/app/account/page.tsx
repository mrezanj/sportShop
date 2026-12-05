
'use client';

import { formatMoney } from '@/lib/format';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { formatPersianDate } from '@/lib/dates';
import {
  cancelOrder,
  fetchMyOrders,
  fetchProfile,
  updateProfile,
  type OrderDetail,
  type PaginatedResponse,
  type UserProfile,
} from '@/lib/api';

function formatOrderDate(value: string) {
  return formatPersianDate(value);
}
const normalizeDigits = (value: string) => value
  .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

const jalaliDateToIso = (value: string): string | null => {
  const normalized = normalizeDigits(value.trim()).replace(/-/g, '/');
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (!match) return null;

  const [year, month, day] = match.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;

  const formatter = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC',
  });
  const getJalaliParts = (date: Date) => {
    const parts = Object.fromEntries(
      formatter.formatToParts(date).map(part => [part.type, part.value]),
    );
    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
    };
  };
  const findYearStart = (jalaliYear: number): Date | null => {
    const approximate = Date.UTC(jalaliYear + 621, 2, 19);
    for (let offset = -2; offset <= 3; offset += 1) {
      const candidate = new Date(approximate + offset * 86400000);
      const parts = getJalaliParts(candidate);
      if (parts.year === jalaliYear && parts.month === 1 && parts.day === 1) {
        return candidate;
      }
    }
    return null;
  };

  const yearStart = findYearStart(year);
  const nextYearStart = findYearStart(year + 1);
  if (!yearStart || !nextYearStart) return null;

  const yearLength = Math.round((nextYearStart.getTime() - yearStart.getTime()) / 86400000);
  const monthLength = month <= 6 ? 31 : month <= 11 ? 30 : yearLength - 336;
  if (day > monthLength) return null;

  const daysBeforeMonth = month <= 6
    ? (month - 1) * 31
    : 186 + (month - 7) * 30;
  const result = new Date(yearStart.getTime() + (daysBeforeMonth + day - 1) * 86400000);
  const parts = getJalaliParts(result);
  if (parts.year !== year || parts.month !== month || parts.day !== day) return null;

  return result.toISOString().slice(0, 10);
};

const isoToJalaliDate = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}/${values.month}/${values.day}`;
};

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  paid: 'bg-blue-100 text-blue-800 border-blue-200',
  processing: 'bg-purple-800 text-purple-200',
  shipped: 'bg-indigo-800 text-indigo-800',
  delivered: 'bg-green-100 text-green-800 border-green-200',
  cancelled: 'bg-red-100 text-red-800 border-red-200',
};

export default function AccountPage() {
  const router = useRouter();
  const { isAuthenticated, loading: authLoading, token, user, logout } =
    useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] =
    useState<PaginatedResponse<OrderDetail> | null>(null);
  const [showAllOrders, setShowAllOrders] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [birthDate, setBirthDate] = useState('');
  const [birthDateInput, setBirthDateInput] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/login?returnTo=/account');
    }
  }, [authLoading, isAuthenticated, router]);

  const handleCancelOrder = async (orderNumber: string) => {
    if (!token || cancellingOrder) return;
    if (!window.confirm(`آیا از لغو سفارش ${orderNumber} و آزادسازی موجودی رزروشده مطمئن هستید؟`)) return;
    setCancellingOrder(orderNumber);
    
    
    try {
      await cancelOrder(orderNumber, token);
      setOrders(await fetchMyOrders(token));
      showToast(`سفارش ${orderNumber} با موفقیت لغو شد و موجودی رزروشده آزاد شد.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'لغو سفارش انجام نشد.', 'error');
    } finally {
      setCancellingOrder(null);
    }
  };

  const handleProfileSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!token) return;

    if (birthDateInput.trim() && !birthDate) {
      setProfileError('تاریخ تولد معتبر نیست. لطفاً تاریخ شمسی را به‌صورت سال/ماه/روز وارد کنید.');
      
      return;
    }

    setProfileSaving(true);
    setProfileError(null);
    

    try {
      const updatedProfile = await updateProfile(
        { birth_date: birthDate || null, first_name: firstName, last_name: lastName },
        token
      );
      setProfile(updatedProfile);
      setBirthDate(updatedProfile.birth_date ?? '');
      setBirthDateInput(updatedProfile.birth_date ? isoToJalaliDate(updatedProfile.birth_date) : '');
      setFirstName(updatedProfile.first_name ?? '');
      setLastName(updatedProfile.last_name ?? '');
      window.dispatchEvent(new Event('profile-updated'));
      showToast('اطلاعات پروفایل با موفقیت ذخیره شد.');
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : 'خطا در ذخیره اطلاعات پروفایل.'
      );
    } finally {
      setProfileSaving(false);
    }
  };

  useEffect(() => {
    if (!token) return;

    fetchMyOrders(token)
      .then(setOrders)
      .catch(() => setError('خطا در دریافت سفارش‌ها.'))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!token) return;

    fetchProfile(token)
      .then((data) => {
        setProfile(data);
        setBirthDate(data.birth_date ?? '');
        setBirthDateInput(data.birth_date ? isoToJalaliDate(data.birth_date) : '');
        setFirstName(data.first_name ?? '');
        setLastName(data.last_name ?? '');
      })
      .catch(() => {
        setProfileError('خطا در دریافت اطلاعات پروفایل.');
      })
      .finally(() => setProfileLoading(false));
  }, [token]);

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-500">
        در حال بارگذاری...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page" dir="rtl">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Profile header */}
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-6 mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <p className="text-xs text-gray-600 mb-1">حساب کاربری</p>
            <p className="text-lg font-bold text-pink-900">
              {[profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || 'حساب کاربری'}
            </p>
            <p className="text-xs text-gray-500 mt-1" dir="ltr">
              {profile?.mobile ?? user?.mobile}
            </p>
          </div>

          <button
            type="button"
            onClick={logout}
            className="cursor-pointer text-sm font-semibold text-rose-800 hover:text-white border border-rose-300 rounded-lg px-4 py-2 bg-white hover:bg-rose-800 hover:border-rose-800 transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
          >
            خروج از حساب
          </button>
        </div>

        {/* Profile form */}
        <div className="rounded-2xl border border-rose-200 bg-rose-50/75 p-6 mb-8 shadow-sm">
          <h2 className="text-lg font-bold text-pink-900 mb-2">
            اطلاعات پروفایل
          </h2>

          <p className="text-sm text-gray-600 mb-5">
            نام و نام خانوادگی شما در سربرگ سایت و به‌صورت پیش‌فرض در اطلاعات گیرنده سفارش نمایش داده می‌شود.
          </p>

          {profileError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3 mb-4">
              {profileError}
            </div>
          )}

          <form onSubmit={handleProfileSave}>
            <div className="grid sm:grid-cols-2 gap-3 mb-4">
              <div>
                <label htmlFor="profile-first-name" className="block text-sm font-medium text-gray-700 mb-2">
                  نام
                </label>
                <input
                  id="profile-first-name"
                  type="text"
                  maxLength={150}
                  value={firstName}
                  onChange={(event) => {
                    setFirstName(event.target.value);
                    setProfileError(null);
                    
                  }}
                  disabled={profileLoading || profileSaving}
                  autoComplete="given-name"
                  placeholder="نام شما"
                  className="w-full border border-rose-200 bg-white rounded-lg px-3 py-2 text-gray-800 transition-colors focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-200 disabled:bg-rose-100 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label htmlFor="profile-last-name" className="block text-sm font-medium text-gray-700 mb-2">
                  نام خانوادگی
                </label>
                <input
                  id="profile-last-name"
                  type="text"
                  maxLength={150}
                  value={lastName}
                  onChange={(event) => {
                    setLastName(event.target.value);
                    setProfileError(null);
                    
                  }}
                  disabled={profileLoading || profileSaving}
                  autoComplete="family-name"
                  placeholder="نام خانوادگی شما"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-800 disabled:bg-gray-100"
                />
              </div>
            </div>

            <div className="mb-5">
              <label
                htmlFor="birth-date"
                className="block text-sm font-medium text-gray-700 mb-2"
              >
                تاریخ تولد
              </label>

              <input
                id="birth-date"
                type="text"
                inputMode="numeric"
                dir="ltr"
                placeholder="۱۴۰۵/۰۹/۰۸"
                value={birthDateInput}
                onChange={(event) => {
                  const value = event.target.value;
                  const isoDate = value.trim() ? jalaliDateToIso(value) : '';
                  setBirthDateInput(value);
                  setBirthDate(isoDate ?? '');
                  setProfileError(value.trim() && !isoDate
                    ? 'تاریخ شمسی معتبر نیست. قالب صحیح سال/ماه/روز است.'
                    : null);
                  
                }}
                disabled={profileLoading || profileSaving}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-800 disabled:bg-gray-100"
              />

              <p className="text-xs text-gray-500 mt-2">
                تاریخ را شمسی و به‌صورت سال/ماه/روز وارد کنید. در صورت نداشتن محدودیت سنی
                برای محصولات، ثبت آن الزامی نیست.
              </p>
            </div>

            <button
              type="submit"
              disabled={profileLoading || profileSaving}
              className="cursor-pointer bg-pink-800 hover:bg-pink-900 disabled:bg-gray-400 disabled:cursor-not-allowed text-white rounded-lg px-6 py-2 text-sm font-semibold shadow-sm hover:shadow-md transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2"
            >
              {profileSaving ? 'در حال ذخیره...' : 'ذخیره اطلاعات'}
            </button>
          </form>
        </div>

        {/* Orders */}
        <section className="rounded-2xl border border-rose-300 bg-rose-100/70 p-4 shadow-sm sm:p-6">
          <h1 className="text-xl font-bold text-pink-900 mb-4">
            سفارش‌های من
          </h1>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3 mb-4">
              {error}
            </div>
          )}

          {!orders || orders.results.length === 0 ? (
            <div className="text-center py-16 rounded-xl border border-dashed border-rose-200 bg-white">
              <div className="text-5xl mb-3">📦</div>

              <p className="text-gray-700 mb-4">
                هنوز سفارشی ثبت نکرده‌اید.
              </p>

              <Link
                href="/products"
                className="inline-block bg-pink-800 hover:bg-pink-900 text-white px-6 py-2 rounded-lg text-sm"
              >
                مشاهده محصولات
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {(showAllOrders ? orders.results : orders.results.slice(0, 5)).map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-rose-200 bg-rose-50/90 p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-500 hover:bg-white hover:shadow-md"
                >
                  <Link
                    href={`/account/orders/${order.order_number}`}
                    className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-pink-400"
                  >
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div>
                      <p className="text-xs text-gray-500">شماره سفارش</p>

                      <p
                        className="font-bold text-gray-900 text-sm"
                        dir="ltr"
                      >
                        {order.order_number}
                      </p>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      <span className={`text-xs px-3 py-1 rounded-full border ${STATUS_COLORS[order.status] ?? 'bg-gray-100 text-gray-800 border-gray-200'}`}>
                        وضعیت سفارش: {order.status_display}
                      </span>
                      <span className={`text-xs px-3 py-1 rounded-full border ${order.payment_status === 'success' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : order.payment_status === 'failed' ? 'bg-rose-100 text-rose-800 border-rose-200' : 'bg-amber-100 text-amber-800 border-amber-200'}`}>
                        وضعیت مالی: {order.payment_status_display}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-between gap-3 text-sm">
                    <div className="text-gray-600">
                      <span>{order.items.length} کالا</span>
                      <span className="mx-2">·</span>
                      <span>
                        {formatOrderDate(order.created_at)}
                      </span>
                    </div>

                    <div className="font-bold text-pink-900">
                      {formatMoney(order.total_amount)} تومان
                    </div>
                  </div>

                  {order.status === 'shipped' && (
                    <div className="mt-2 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                      <p>شرکت حمل‌ونقل: {order.carrier_name || 'ثبت نشده'}</p>
                      {order.handed_to_carrier_at && <p className="mt-1">زمان تحویل: {formatOrderDate(order.handed_to_carrier_at)}</p>}
                      {order.tracking_code && <p className="mt-1">کد رهگیری: <span dir="ltr">{order.tracking_code}</span></p>}
                    </div>
                  )}
                  </Link>
                  {order.status === 'pending' && (
                    <div className="mt-3 flex justify-end border-t border-rose-100 pt-3">
                      <button
                        type="button"
                        disabled={!!cancellingOrder}
                        onClick={() => void handleCancelOrder(order.order_number)}
                        className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-rose-300 bg-white px-4 py-2 text-xs font-bold text-rose-800 transition-all duration-200 hover:border-rose-600 hover:bg-rose-800 hover:text-white hover:shadow-sm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {cancellingOrder === order.order_number ? 'در حال لغو سفارش...' : 'لغو سفارش'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {(orders?.results.length ?? 0) > 5 && (
            <button type="button" onClick={() => setShowAllOrders(value => !value)} className="mt-3 cursor-pointer rounded-lg border border-rose-400 bg-white px-4 py-2 text-sm font-bold text-pink-900 transition-all duration-200 hover:bg-pink-800 hover:border-pink-800 hover:text-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2">
              {showAllOrders ? 'نمایش کمتر' : `نمایش همه ${(orders?.results.length ?? 0).toLocaleString('fa-IR')} سفارش`}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
