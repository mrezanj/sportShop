'use client';

import { formatMoney } from '@/lib/format';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { OrderDetail } from '@/lib/api';

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type StaffOrderQueueItem = OrderDetail & {
  inventory_document_status: string | null;
  inventory_document_status_display: string;
};

type OrderQueueResponse = {
  count: number;
  next: string | null;
  previous: string | null;
  results: StaffOrderQueueItem[];
};

type HandoffDraft = {
  carrier_name: string;
  tracking_code: string;
};

const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-pink-600 focus:ring-2 focus:ring-pink-100';
const buttonClass = 'rounded-xl bg-pink-800 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-pink-900 disabled:cursor-not-allowed disabled:opacity-50';

export default function AdminOrdersPage() {
  const { token, isAuthenticated, loading: authLoading, user } = useAuth();
  const { showToast } = useToast();
  const [orders, setOrders] = useState<StaffOrderQueueItem[]>([]);
  const [drafts, setDrafts] = useState<Record<number, HandoffDraft>>({});
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<number | null>(null);
  const [error, setError] = useState('');
  const canHandoff = Boolean(user?.is_superuser || user?.permissions?.includes('orders.can_handoff_orders'));

  const loadOrders = useCallback(async (nextPage = 1) => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/orders/staff/?status=processing&page=${nextPage}`, {
        headers: { Authorization: `Token ${token}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'دریافت صف آماده‌سازی سفارش‌ها ناموفق بود.');
      const result = data as OrderQueueResponse;
      setOrders(result.results);
      setCount(result.count);
      setPage(result.results.length ? nextPage : Math.max(1, nextPage - 1));
      setDrafts(current => {
        const updated = { ...current };
        result.results.forEach(order => {
          updated[order.id] ??= { carrier_name: order.carrier_name || '', tracking_code: order.tracking_code || '' };
        });
        return updated;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دریافت سفارش‌ها ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) void loadOrders(1);
  }, [token, loadOrders]);

  async function submitHandoff(event: FormEvent<HTMLFormElement>, order: StaffOrderQueueItem) {
    event.preventDefault();
    if (!token) return;
    const draft = drafts[order.id] || { carrier_name: '', tracking_code: '' };
    if (!draft.carrier_name.trim() || !draft.tracking_code.trim()) {
      showToast('نام شرکت حمل‌ونقل و کد رهگیری را وارد کنید.');
      return;
    }
    setSubmitting(order.id);
    try {
      const response = await fetch(`${API_URL}/orders/${encodeURIComponent(order.order_number)}/handoff/`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          carrier_name: draft.carrier_name.trim(),
          tracking_code: draft.tracking_code.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'ثبت تحویل به حمل‌ونقل ناموفق بود.');
      showToast('تحویل بسته به شرکت حمل‌ونقل ثبت شد.');
      await loadOrders(page);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ثبت تحویل ناموفق بود.');
    } finally {
      setSubmitting(null);
    }
  }

  if (authLoading || (token && loading && !orders.length)) {
    return <main className="container mx-auto px-4 py-16 text-center text-slate-600">در حال دریافت صف سفارش‌ها...</main>;
  }

  if (!isAuthenticated) {
    return <main className="container mx-auto px-4 py-16 text-center text-slate-600">برای مشاهده صف سفارش‌ها وارد حساب کاربری شوید.</main>;
  }

  return (
    <main className="container mx-auto max-w-6xl px-4 py-8" dir="rtl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-pink-800">مدیریت عملیات فروشگاه</p>
          <h1 className="mt-1 text-2xl font-bold text-pink-950">صف آماده‌سازی و تحویل سفارش‌ها</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">فقط سفارش‌های پرداخت‌شده در انتظار آماده‌سازی نمایش داده می‌شوند. تحویل به حمل‌ونقل پس از تأیید نهایی سند خروج انبار امکان‌پذیر است.</p>
        </div>
        <button type="button" className={buttonClass} onClick={() => void loadOrders(page)} disabled={loading}>
          {loading ? 'در حال دریافت...' : 'به‌روزرسانی'}
        </button>
      </header>

      <section className="mb-5 rounded-2xl border border-pink-200 bg-rose-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-pink-950">سفارش‌های در حال آماده‌سازی</h2>
          <span className="text-sm text-slate-600">تعداد کل: {count.toLocaleString('fa-IR')}</span>
        </div>
      </section>

      {error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}

      {!orders.length && !loading && !error && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">در حال حاضر سفارشی در صف آماده‌سازی وجود ندارد.</div>
      )}

      <div className="space-y-4">
        {orders.map(order => {
          const draft = drafts[order.id] || { carrier_name: '', tracking_code: '' };
          const documentApproved = order.inventory_document_status === 'approved';
          return (
            <article key={order.id} className="rounded-2xl border border-pink-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-pink-100 pb-3">
                <div>
                  <p className="font-bold text-slate-900" dir="ltr">{order.order_number}</p>
                  <p className="mt-1 text-sm text-slate-600">{order.first_name} {order.last_name} · {order.mobile}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-bold text-emerald-800">{order.payment_status_display}</span>
                  <span className={`rounded-full border px-3 py-1 font-bold ${documentApproved ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                    سند انبار: {order.inventory_document_status_display}
                  </span>
                </div>
              </div>

              <div className="my-3 space-y-1 text-sm text-slate-700">
                {order.items.map(item => (
                  <p key={item.id}>{item.product_name} · {item.variant_label} · {item.quantity.toLocaleString('fa-IR')} عدد</p>
                ))}
                <p className="pt-1 font-bold text-pink-900">مبلغ پرداخت‌شده: {formatMoney(order.total_amount)} تومان</p>
              </div>

              {documentApproved && canHandoff ? (
                <form onSubmit={event => void submitHandoff(event, order)} className="grid gap-3 border-t border-pink-100 pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <label className="block text-sm font-semibold text-slate-700">
                    شرکت حمل‌ونقل
                    <input className={inputClass + ' mt-1'} value={draft.carrier_name} onChange={event => setDrafts(current => ({ ...current, [order.id]: { ...draft, carrier_name: event.target.value } }))} placeholder="مثلاً پست پیشتاز" maxLength={100} required />
                  </label>
                  <label className="block text-sm font-semibold text-slate-700">
                    کد رهگیری
                    <input className={inputClass + ' mt-1'} value={draft.tracking_code} onChange={event => setDrafts(current => ({ ...current, [order.id]: { ...draft, tracking_code: event.target.value } }))} dir="ltr" maxLength={100} required />
                  </label>
                  <button type="submit" className={buttonClass} disabled={submitting === order.id}>
                    {submitting === order.id ? 'در حال ثبت...' : 'ثبت تحویل به حمل‌ونقل'}
                  </button>
                </form>
              ) : documentApproved ? (
                <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm leading-6 text-sky-900">سند خروج تأیید شده است. ثبت تحویل فیزیکی به شرکت حمل‌ونقل فقط با نقش انباردار یا مدیران ارشد مجاز است.</p>
              ) : (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900">
                  {order.inventory_document_status === 'rejected'
                    ? 'سند خروج رد شده است؛ انباردار باید علت ثبت‌شده در تاریخچه سند را بررسی کند و پس از اصلاح یا رفع مغایرت، آن را دوباره برای بررسی ارسال کند.'
                    : order.inventory_document_status === 'pending_review'
                      ? 'سند خروج ارسال شده و در انتظار بررسی حسابدار است.'
                      : order.inventory_document_status === 'pending_approval'
                        ? 'بررسی حسابدار انجام شده و سند در انتظار تأیید نهایی مدیریتی است.'
                        : order.inventory_document_status === 'draft'
                          ? 'سند آماده‌سازی خروج ایجاد شده است؛ انباردار باید آن را از داشبورد انبار برای بررسی حسابدار ارسال کند.'
                          : 'سند خروج آماده‌سازی سفارش هنوز ایجاد نشده است؛ ابتدا وضعیت رزرو و سند سفارش باید بررسی شود.'}
                </p>
              )}
            </article>
          );
        })}
      </div>

      <footer className="mt-6 flex items-center justify-between gap-3">
        <button type="button" className={buttonClass} disabled={page <= 1 || loading} onClick={() => void loadOrders(page - 1)}>صفحه قبل</button>
        <span className="text-sm text-slate-600">صفحه {page.toLocaleString('fa-IR')}</span>
        <button type="button" className={buttonClass} disabled={orders.length < 25 || loading} onClick={() => void loadOrders(page + 1)}>صفحه بعد</button>
      </footer>
    </main>
  );
}
