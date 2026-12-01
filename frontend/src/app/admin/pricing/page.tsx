'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { formatPersianDateTime } from '@/lib/dates';
import {
  bulkUpdateProductPrices,
  fetchProductPriceHistory,
  importProductPrices,
  type ProductPriceHistoryRow,
  type ProductPriceUpdateResult,
} from '@/lib/api';

const number = (value: number | string | null) =>
  value === null ? '—' : Number(value).toLocaleString('fa-IR');

const inputClass = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500';

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[٬,\s]/g, '');
}

export default function PricingAdminPage() {
  const { token, user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const [mode, setMode] = useState<'fixed' | 'increase_percent' | 'decrease_percent'>('fixed');
  const [manualRows, setManualRows] = useState<{ sku: string; value: string }[]>([{ sku: '', value: '' }]);
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [history, setHistory] = useState<ProductPriceHistoryRow[]>([]);
  const [historySku, setHistorySku] = useState('');
  const [historyTimeSort, setHistoryTimeSort] = useState<'default' | 'asc' | 'desc'>('default');
  const sortedHistory = historyTimeSort === 'default' ? history : [...history].sort((a, b) => {
    const difference = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    return historyTimeSort === 'asc' ? difference : -difference;
  });
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ProductPriceUpdateResult | null>(null);

  const loadHistory = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      setHistory(await fetchProductPriceHistory(token, historySku));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دریافت سوابق قیمت انجام نشد.');
    } finally {
      setLoading(false);
    }
  }, [token, historySku]);

  useEffect(() => {
    if (token && user && (user.is_superuser || user.permissions.includes('catalog.can_manage_product_prices'))) void loadHistory();
  }, [token, user, loadHistory]);

  const submitBulk = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    const rows = manualRows.filter((row) => row.sku.trim() || row.value.trim());
    const items: { sku: string; value: number }[] = [];
    for (const [index, row] of rows.entries()) {
      const sku = row.sku.trim();
      const value = Number(normalizeDigits(row.value));
      if (!sku || !Number.isFinite(value) || value <= 0) {
        setError(`اطلاعات ردیف ${index + 1} کامل یا معتبر نیست؛ SKU و مقدار را بررسی کنید.`);
        return;
      }
      items.push({ sku, value });
    }
    if (!items.length) {
      setError('حداقل یک SKU و مقدار قیمت وارد کنید.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await bulkUpdateProductPrices(token, { mode, items, note });
      setResult(response);
      setManualRows([{ sku: '', value: '' }]);
      showToast(`${number(response.updated_count)} قیمت با موفقیت به‌روزرسانی شد.`);
      await loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'به‌روزرسانی قیمت انجام نشد.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitImport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !file) {
      setError('فایل CSV یا XLSX را انتخاب کنید.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await importProductPrices(token, file);
      setResult(response);
      setFile(null);
      showToast(`ورود فایل انجام شد؛ ${number(response.updated_count)} قیمت تغییر کرد.`);
      await loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ورود فایل انجام نشد.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return <main className="grid min-h-[60vh] place-items-center text-slate-800">در حال بررسی دسترسی...</main>;
  }
  if (!user || !token) {
    return <main className="container mx-auto px-4 py-16 text-center">برای ورود به مدیریت قیمت ابتدا وارد حساب کاربری شوید.</main>;
  }
  if (!user.is_superuser && !user.permissions.includes('catalog.can_manage_product_prices')) {
    return <main className="container mx-auto px-4 py-16 text-center text-amber-800">این بخش فقط برای کاربران داخلی فروشگاه است.</main>;
  }

  return (
    <main className="min-h-screen bg-white py-8" dir="rtl">
      <div className="container mx-auto max-w-7xl space-y-6 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-label">مدیریت فروشگاه</p>
            <h1 className="text-3xl font-bold text-slate-900">قیمت‌گذاری محصولات</h1>
            <p className="mt-2 text-sm text-gray-600">تغییر قیمت SKU، ورود گروهی و مشاهده سابقه تغییرات</p>
          </div>
          <a href="/admin/products" className="rounded-xl border border-rose-200 bg-gradient-to-l from-rose-100 via-pink-50 to-violet-100 px-4 py-2.5 text-sm font-bold text-pink-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-400 hover:from-rose-200 hover:to-violet-200 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2">بازگشت به صفحه مدیریت محصولات</a>
        </header>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

        <section className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={submitBulk} className="space-y-4 rounded-2xl border border-blue-200 bg-gradient-to-br from-indigo-200 via-blue-100 to-violet-200 p-5 shadow-sm">
            <div>
              <h2 className="text-xl font-bold text-gray-900">تغییر دستی یا گروهی قیمت</h2>
              <p className="mt-1 text-xs leading-6 text-slate-600">برای هر محصول، شناسه SKU و مقدار تغییر را در دو کادر مجزا وارد کنید.</p>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-700">SKU و مقدار</span>
                <span className="text-xs text-slate-500">برای هر محصول یک ردیف وارد کنید.</span>
              </div>
              <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] items-center gap-2 text-xs font-bold text-slate-600">
                <span>شناسه SKU</span><span>مقدار (تومان / درصد)</span><span className="w-9" />
              </div>
              {manualRows.map((row, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] items-center gap-2">
                  <input className={inputClass + ' font-mono'} dir="ltr" value={row.sku} onChange={(event) => setManualRows((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, sku: event.target.value } : item))} placeholder="SKU-001" aria-label={`SKU ردیف ${index + 1}`} />
                  <input className={inputClass} inputMode="decimal" dir="ltr" value={row.value} onChange={(event) => setManualRows((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, value: event.target.value } : item))} placeholder={mode === 'fixed' ? '125000' : '10'} aria-label={`مقدار ردیف ${index + 1}`} />
                  <button type="button" onClick={() => setManualRows((current) => current.length > 1 ? current.filter((_, rowIndex) => rowIndex !== index) : [{ sku: '', value: '' }])} className="grid h-9 w-9 place-items-center rounded-lg border border-blue-200 bg-white text-blue-800 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700" aria-label={`حذف ردیف ${index + 1}`} title="حذف ردیف">×</button>
                </div>
              ))}
              <button type="button" onClick={() => setManualRows((current) => [...current, { sku: '', value: '' }])} className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-blue-900 transition-colors hover:border-blue-500 hover:bg-blue-100">+ افزودن محصول</button>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-700">SKU و مقدار</span>
                <span className="text-xs text-slate-500">برای هر محصول یک ردیف وارد کنید.</span>
              </div>
              <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] items-center gap-2 text-xs font-bold text-slate-600">
                <span>شناسه SKU</span><span>مقدار (تومان / درصد)</span><span className="w-9" />
              </div>
              {manualRows.map((row, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] items-center gap-2">
                  <input className={inputClass + ' font-mono'} dir="ltr" value={row.sku} onChange={(event) => setManualRows((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, sku: event.target.value } : item))} placeholder="SKU-001" aria-label={`SKU ردیف ${index + 1}`} />
                  <input className={inputClass} inputMode="decimal" dir="ltr" value={row.value} onChange={(event) => setManualRows((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, value: event.target.value } : item))} placeholder={mode === 'fixed' ? '125000' : '10'} aria-label={`مقدار ردیف ${index + 1}`} />
                  <button type="button" onClick={() => setManualRows((current) => current.length > 1 ? current.filter((_, rowIndex) => rowIndex !== index) : [{ sku: '', value: '' }])} className="grid h-9 w-9 place-items-center rounded-lg border border-blue-200 bg-white text-blue-800 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700" aria-label={`حذف ردیف ${index + 1}`} title="حذف ردیف">×</button>
                </div>
              ))}
              <button type="button" onClick={() => setManualRows((current) => [...current, { sku: '', value: '' }])} className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-blue-900 transition-colors hover:border-blue-500 hover:bg-blue-100">+ افزودن محصول</button>
            </div>
            <label className="block space-y-2 text-sm font-medium text-gray-700">
              توضیح تغییر (اختیاری)
              <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} />
            </label>
            <button disabled={busy} className="w-full rounded-xl bg-gradient-to-l from-slate-800 via-blue-900 to-indigo-900 px-4 py-3 font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:from-blue-900 hover:via-indigo-900 hover:to-slate-900 hover:shadow-lg active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'در حال پردازش...' : 'اعمال تغییر قیمت'}</button>
          </form>

          <form onSubmit={submitImport} className="space-y-4 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-200 via-cyan-100 to-indigo-200 p-5 shadow-sm">
            <div>
              <h2 className="text-xl font-bold text-gray-900">ورود قیمت از فایل Excel یا CSV</h2>
              <p className="mt-1 text-xs leading-6 text-gray-500">فایل باید ستون‌های sku و price داشته باشد. حداکثر ۵۰۰۰ ردیف و ۲ مگابایت.</p>
            </div>
            <div className="rounded-xl border border-sky-300 bg-sky-100/80 p-4 text-sm leading-7 text-slate-900">
              <p className="font-bold">قالب فایل</p>
              <p dir="ltr">sku,price</p>
              <p dir="ltr">SKU-001,125000</p>
              <p dir="ltr">SKU-002,250000</p>
              <p className="mt-2 text-xs text-gray-600">فایل XLSX یا CSV با کدگذاری UTF-8 پذیرفته می‌شود؛ فایل قدیمی XLS پشتیبانی نمی‌شود.</p>
            </div>
            <div className="space-y-2">
              <span className="block text-sm font-bold text-slate-700">فایل اطلاعات قیمت</span>
              <input id="pricing-import-file" type="file" accept=".csv,.xlsx" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
              <label htmlFor="pricing-import-file" className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-blue-300 bg-gradient-to-l from-blue-50 to-indigo-100 px-4 py-3 text-sm font-bold text-blue-950 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-400 hover:from-blue-100 hover:to-indigo-200 hover:shadow-md focus-within:ring-2 focus-within:ring-blue-400">
                <span aria-hidden="true">↑</span>
                انتخاب فایل قیمت
              </label>
              <p className="text-xs text-slate-600">{file ? `فایل انتخاب‌شده: ${file.name}` : 'هنوز فایلی انتخاب نشده است.'}</p>
            </div>
            <button disabled={busy || !file} className="w-full rounded-xl border border-indigo-800 bg-gradient-to-l from-slate-800 via-blue-900 to-indigo-900 px-4 py-3 font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-500 hover:from-blue-900 hover:via-indigo-900 hover:to-violet-900 hover:shadow-lg active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'در حال پردازش...' : 'اعتبارسنجی و ورود فایل'}</button>
          </form>
        </section>

        {result && (
          <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-violet-200 via-indigo-100 to-blue-200 p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">نتیجه آخرین عملیات</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead><tr className="border-b bg-slate-200 text-center text-slate-800"><th className="p-3 text-center align-middle">SKU</th><th className="p-3 text-center align-middle">قیمت قبلی</th><th className="p-3 text-center align-middle">قیمت جدید</th></tr></thead>
                <tbody>{result.items.map((item) => <tr key={item.sku} className="border-b border-slate-200 odd:bg-indigo-100/80 even:bg-sky-100/80 transition-colors hover:bg-violet-200"><td className="p-3 text-center align-middle font-mono" dir="ltr">{item.sku}</td><td className="p-3 text-center align-middle">{number(item.old_price)}</td><td className="p-3 text-center align-middle font-bold text-slate-800">{number(item.new_price)}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-violet-200 via-indigo-100 to-blue-200 p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-xl font-bold text-gray-900">سوابق تغییر قیمت</h2><p className="mt-1 text-xs text-gray-500">۱۰۰ تغییر اخیر؛ فقط کاربران دارای مجوز مدیریت قیمت به این اطلاعات دسترسی دارند.</p></div>
            <div className="flex gap-2">
              <input className={inputClass + ' min-w-48 focus:border-blue-600 focus:ring-2 focus:ring-blue-100'} value={historySku} onChange={(event) => setHistorySku(event.target.value)} placeholder="جست‌وجو با SKU" />
              <button type="button" onClick={() => void loadHistory()} className="rounded-xl border border-indigo-800 bg-gradient-to-l from-slate-800 via-blue-900 to-indigo-900 px-4 py-2 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-500 hover:from-blue-900 hover:via-indigo-900 hover:to-violet-900 hover:shadow-lg active:scale-[0.98]">جست‌وجو</button>
            </div>
          </div>
          {loading ? <p className="py-8 text-center text-sm text-gray-500">در حال دریافت سوابق...</p> : history.length === 0 ? <p className="py-8 text-center text-sm text-gray-500">سابقه‌ای یافت نشد یا مجوز مشاهده ندارید.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead><tr className="border-b bg-slate-100 text-right text-slate-700"><th className="p-3 text-center align-middle"><button type="button" onClick={() => setHistoryTimeSort((current) => current === 'default' ? 'asc' : current === 'asc' ? 'desc' : 'default')} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold transition-colors hover:bg-indigo-200 hover:text-indigo-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">زمان <span aria-hidden="true">{historyTimeSort === 'asc' ? '↑' : historyTimeSort === 'desc' ? '↓' : '↕'}</span></button></th><th className="p-3 text-center align-middle">محصول / SKU</th><th className="p-3 text-center align-middle">قیمت قبلی</th><th className="p-3 text-center align-middle">قیمت جدید</th><th className="p-3 text-center align-middle">نوع تغییر</th><th className="p-3 text-center align-middle">کاربر</th></tr></thead>
                <tbody>{sortedHistory.map((row) => <tr key={row.id} className="border-b border-slate-200 odd:bg-indigo-100/80 even:bg-sky-100/80 transition-colors hover:bg-violet-200"><td className="p-3 text-center align-middle whitespace-nowrap">{formatPersianDateTime(row.created_at)}</td><td className="p-3 text-center align-middle"><div>{row.product_name}</div><div className="font-mono text-xs text-gray-500" dir="ltr">{row.sku}</div></td><td className="p-3 text-center align-middle">{number(row.old_price)}</td><td className="p-3 text-center align-middle font-bold text-slate-800">{number(row.new_price)}</td><td className="p-3 text-center align-middle">{row.change_type === 'import' ? 'ورود فایل' : row.change_type === 'manual' ? 'دستی' : 'گروهی'}</td><td className="p-3 text-center align-middle">{row.changed_by__username === 'admin' ? 'مدیر سیستم' : row.changed_by__username ?? '—'}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
