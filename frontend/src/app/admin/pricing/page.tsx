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
    .replace(/[٬,\\s]/g, '');
}

export default function PricingAdminPage() {
  const { token, user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const [manualMode, setManualMode] = useState<'fixed' | 'increase_percent' | 'decrease_percent'>('fixed');
  const [importMode, setImportMode] = useState<'fixed' | 'increase_percent' | 'decrease_percent'>('fixed');
  const [manualRows, setManualRows] = useState<{ sku: string; value: string }[]>([{ sku: '', value: '' }]);
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [history, setHistory] = useState<ProductPriceHistoryRow[]>([]);
  const [historySku, setHistorySku] = useState('');
  const [historyTimeSort, setHistoryTimeSort] = useState<'default' | 'asc' | 'desc'>('default');
  const [showAllHistory, setShowAllHistory] = useState(false);
  const sortedHistory = historyTimeSort === 'default' ? history : [...history].sort((a, b) => {
    const difference = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    return historyTimeSort === 'asc' ? difference : -difference;
  });
  const [loading, setLoading] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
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

  const submitBulk = async () => {
    if (!token || manualBusy) return;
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
    setManualBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await bulkUpdateProductPrices(token, { mode: manualMode, items, note });
      setResult(response);
      setManualRows([{ sku: '', value: '' }]);
      showToast(`${number(response.updated_count)} قیمت با موفقیت به‌روزرسانی شد.`);
      await loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'به‌روزرسانی قیمت انجام نشد.', 'error');
    } finally {
      setManualBusy(false);
    }
  };

  const submitImport = async () => {
    if (!token || !file || importBusy) {
      if (!file) setError('فایل CSV یا XLSX را انتخاب کنید.');
      return;
    }
    setImportBusy(true);
    setError('');
    setResult(null);
    try {
      const response = await importProductPrices(token, file, importMode);
      setResult(response);
      setFile(null);
      showToast(`ورود فایل انجام شد؛ ${number(response.updated_count)} قیمت تغییر کرد.`);
      await loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ورود فایل انجام نشد.', 'error');
    } finally {
      setImportBusy(false);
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
      <div className="container mx-auto max-w-7xl space-y-6 rounded-3xl border border-slate-300 bg-gradient-to-br from-slate-100 via-stone-100 to-zinc-100 p-4 shadow-sm sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="section-label">مدیریت فروشگاه</p>
            <h1 className="text-3xl font-bold text-slate-900">قیمت‌گذاری محصولات</h1>
            <p className="mt-2 text-sm text-gray-600">تغییر قیمت SKU، ورود گروهی و مشاهده سابقه تغییرات</p>
          </div>
          <a href="/admin/products" className="rounded-xl border border-rose-200 bg-gradient-to-l from-rose-100 via-pink-50 to-violet-100 px-4 py-2.5 text-sm font-bold text-pink-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-400 hover:from-rose-200 hover:to-violet-200 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2">بازگشت به صفحه مدیریت محصولات</a>
        </header>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="flex h-full flex-col space-y-4 rounded-2xl border border-zinc-400 bg-gradient-to-br from-zinc-300 via-stone-300 to-slate-300 p-5 shadow-sm">
            <div>
              <h2 className="text-xl font-bold text-gray-900">تغییر دستی قیمت</h2>
              <p className="mt-1 text-xs leading-6 text-slate-600">ابتدا نوع تغییر را انتخاب کنید؛ سپس برای هر محصول شناسه SKU و قیمت یا درصد تغییر را وارد کنید.</p>
            </div>
            <div className="space-y-2">
              <span className="block text-sm font-bold text-zinc-800">نوع تغییر قیمت</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {([
                  ['fixed', 'قیمت ثابت (تومان)'],
                  ['increase_percent', 'افزایش درصدی'],
                  ['decrease_percent', 'کاهش درصدی'],
                ] as const).map(([value, label]) => (
                  <button key={value} type="button" onClick={() => setManualMode(value)} aria-pressed={manualMode === value} className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition-all ${manualMode === value ? 'border-zinc-800 bg-zinc-800 text-white shadow-md' : 'border-zinc-400 bg-zinc-100 text-zinc-800 hover:border-zinc-600 hover:bg-zinc-200'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-700">SKU و مقدار</span>
                <span className="text-xs text-slate-500">برای هر محصول یک ردیف وارد کنید.</span>
              </div>
              <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] items-center gap-2 text-xs font-bold text-slate-600">
                <span>شناسه SKU</span><span>{manualMode === 'fixed' ? 'قیمت جدید (تومان)' : 'درصد تغییر (%)'}</span><span className="w-9" />
              </div>
              {manualRows.map((row, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] items-center gap-2">
                  <input className={inputClass + ' font-mono'} dir="ltr" value={row.sku} onChange={(event) => setManualRows((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, sku: event.target.value } : item))} placeholder="SKU-001" aria-label={`SKU ردیف ${index + 1}`} />
                  <input className={inputClass} inputMode="decimal" dir="ltr" value={row.value} onChange={(event) => setManualRows((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, value: event.target.value } : item))} placeholder={manualMode === 'fixed' ? '125000' : '10'} aria-label={`مقدار ردیف ${index + 1}`} />
                  <button type="button" onClick={() => setManualRows((current) => current.length > 1 ? current.filter((_, rowIndex) => rowIndex !== index) : [{ sku: '', value: '' }])} className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-300 bg-zinc-100 text-zinc-800 transition-colors hover:border-slate-500 hover:bg-slate-300 hover:text-slate-950" aria-label={`حذف ردیف ${index + 1}`} title="حذف ردیف">×</button>
                </div>
              ))}
              <button type="button" onClick={() => setManualRows((current) => [...current, { sku: '', value: '' }])} className="rounded-lg border border-zinc-400 bg-zinc-200 px-3 py-2 text-xs font-bold text-zinc-900 transition-colors hover:border-slate-600 hover:bg-slate-300">+ افزودن محصول</button>
            </div>
            <label className="block space-y-2 text-sm font-medium text-gray-700">
              توضیح تغییر (اختیاری)
              <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} />
            </label>
            <button type="button" onClick={() => void submitBulk()} disabled={manualBusy} className="mt-auto w-full rounded-xl bg-gradient-to-l from-zinc-800 via-slate-800 to-stone-700 px-4 py-3 font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:from-slate-900 hover:via-zinc-900 hover:to-stone-800 hover:shadow-lg active:translate-y-0 active:scale-[0.98] focus:from-zinc-800 focus:via-slate-800 focus:to-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{manualBusy ? 'در حال اعمال تغییر...' : 'اعمال تغییر قیمت'}</button>
          </div>

          <div className="flex h-full flex-col space-y-4 rounded-2xl border border-zinc-300 bg-gradient-to-br from-stone-300 via-slate-300 to-zinc-300 p-5 shadow-sm">
            <div>
              <h2 className="text-xl font-bold text-gray-900">تغییر گروهی قیمت</h2>
              <p className="mt-1 text-xs leading-6 text-gray-600">فایل باید ستون‌های sku و price داشته باشد. مقدار ستون price بر اساس نوع تغییر انتخاب‌شده تفسیر می‌شود؛ حداکثر ۵۰۰۰ ردیف و ۲ مگابایت.</p>
            </div>
            <div className="space-y-2">
              <span className="block text-sm font-bold text-zinc-800">نوع تغییر قیمت فایل</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {([
                  ['fixed', 'قیمت ثابت (تومان)'],
                  ['increase_percent', 'افزایش درصدی'],
                  ['decrease_percent', 'کاهش درصدی'],
                ] as const).map(([value, label]) => (
                  <button key={value} type="button" onClick={() => setImportMode(value)} aria-pressed={importMode === value} className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition-all ${importMode === value ? 'border-zinc-800 bg-zinc-800 text-white shadow-md' : 'border-zinc-400 bg-zinc-100 text-zinc-800 hover:border-zinc-600 hover:bg-zinc-200'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-zinc-400 bg-gradient-to-br from-zinc-200 via-stone-200 to-slate-300 p-4 shadow-sm">
              <h3 className="font-bold text-zinc-900">۴. ساختار سربرگ فایل</h3>
              <p className="mt-1 text-xs leading-6 text-zinc-700">ردیف زیر را به‌عنوان سربرگ در فایل Excel یا CSV قرار دهید. فایل باید دقیقاً شامل این دو ستون باشد.</p>
              <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-500 bg-zinc-400/70 p-3 shadow-inner">
                <code dir="ltr" className="block min-w-max whitespace-nowrap text-sm font-bold leading-7 text-zinc-900 selection:bg-slate-200">sku,price</code>
              </div>
            </div>
            <p className="text-xs text-zinc-600">فایل XLSX یا CSV با کدگذاری UTF-8 پذیرفته می‌شود؛ فایل قدیمی XLS پشتیبانی نمی‌شود.</p>
            <div className="space-y-2">
              <span className="block text-sm font-bold text-slate-700">فایل اطلاعات قیمت</span>
              <input id="pricing-import-file" type="file" accept=".csv,.xlsx" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
              <label htmlFor="pricing-import-file" className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-400 bg-gradient-to-l from-zinc-200 to-stone-300 px-4 py-3 text-sm font-bold text-blue-950 shadow-sm transition-all hover:-translate-y-0.5 hover:border-slate-600 hover:from-slate-300 hover:to-zinc-300 hover:shadow-md focus-within:ring-2 focus-within:ring-blue-400">
                <span aria-hidden="true">↑</span>
                انتخاب فایل قیمت
              </label>
              <p className="text-xs text-slate-600">{file ? `فایل انتخاب‌شده: ${file.name}` : 'هنوز فایلی انتخاب نشده است.'}</p>
            </div>
            <button type="button" onClick={() => void submitImport()} disabled={importBusy || !file} className="mt-auto w-full rounded-xl border border-zinc-700 bg-gradient-to-l from-zinc-800 via-slate-800 to-stone-700 px-4 py-3 font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-stone-600 hover:from-slate-900 hover:via-zinc-900 hover:to-stone-800 hover:shadow-lg active:translate-y-0 active:scale-[0.98] focus:from-zinc-800 focus:via-slate-800 focus:to-stone-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{importBusy ? 'در حال ورود فایل...' : 'اعتبارسنجی و ورود فایل'}</button>
          </div>
        </section>

        {result && (
          <section className="rounded-2xl border border-slate-300 bg-gradient-to-br from-slate-200 via-zinc-100 to-stone-300 p-5 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">نتیجه آخرین عملیات</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm">
                <thead><tr className="border-b bg-slate-200 text-center text-slate-800"><th className="p-3 text-center align-middle">SKU</th><th className="p-3 text-center align-middle">قیمت قبلی</th><th className="p-3 text-center align-middle">قیمت جدید</th></tr></thead>
                <tbody>{result.items.map((item) => <tr key={item.sku} className="border-b border-slate-200 odd:bg-zinc-100 even:bg-stone-200 transition-colors hover:bg-slate-300"><td className="p-3 text-center align-middle font-mono" dir="ltr">{item.sku}</td><td className="p-3 text-center align-middle">{number(item.old_price)}</td><td className="p-3 text-center align-middle font-bold text-slate-800">{number(item.new_price)}</td></tr>)}</tbody>
              </table>
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-slate-300 bg-gradient-to-br from-slate-200 via-zinc-100 to-stone-300 p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-xl font-bold text-gray-900">سوابق تغییر قیمت</h2><p className="mt-1 text-xs text-gray-500">۱۰۰ تغییر اخیر؛ فقط کاربران دارای مجوز مدیریت قیمت به این اطلاعات دسترسی دارند.</p></div>
            <div className="flex gap-2">
              <input className={inputClass + ' min-w-48 focus:border-blue-600 focus:ring-2 focus:ring-blue-100'} value={historySku} onChange={(event) => setHistorySku(event.target.value)} placeholder="جست‌وجو با SKU" />
              <button type="button" onClick={() => void loadHistory()} className="rounded-xl border border-zinc-700 bg-gradient-to-l from-zinc-800 via-slate-800 to-stone-700 px-4 py-2 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-stone-600 hover:from-slate-900 hover:via-zinc-900 hover:to-stone-800 hover:shadow-lg active:scale-[0.98]">جست‌وجو</button>
            </div>
          </div>
          {loading ? <p className="py-8 text-center text-sm text-gray-500">در حال دریافت سوابق...</p> : history.length === 0 ? <p className="py-8 text-center text-sm text-gray-500">سابقه‌ای یافت نشد یا مجوز مشاهده ندارید.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead><tr className="border-b border-zinc-300 bg-zinc-300 text-center text-zinc-900"><th className="p-3 text-center align-middle"><button type="button" onClick={() => setHistoryTimeSort((current) => current === 'default' ? 'asc' : current === 'asc' ? 'desc' : 'default')} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold transition-colors hover:bg-slate-300 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">زمان <span aria-hidden="true">{historyTimeSort === 'asc' ? '↑' : historyTimeSort === 'desc' ? '↓' : '↕'}</span></button></th><th className="p-3 text-center align-middle">محصول / SKU</th><th className="p-3 text-center align-middle">قیمت قبلی</th><th className="p-3 text-center align-middle">قیمت جدید</th><th className="p-3 text-center align-middle">نوع تغییر</th><th className="p-3 text-center align-middle">کاربر</th></tr></thead>
                <tbody>{(showAllHistory ? sortedHistory : sortedHistory.slice(0, 5)).map((row) => <tr key={row.id} className="border-b border-slate-200 odd:bg-zinc-100 even:bg-stone-200 transition-colors hover:bg-slate-300"><td className="p-3 text-center align-middle whitespace-nowrap">{formatPersianDateTime(row.created_at)}</td><td className="p-3 text-center align-middle"><div>{row.product_name}</div><div className="font-mono text-xs text-gray-500" dir="ltr">{row.sku}</div></td><td className="p-3 text-center align-middle">{number(row.old_price)}</td><td className="p-3 text-center align-middle font-bold text-slate-800">{number(row.new_price)}</td><td className="p-3 text-center align-middle">{row.change_type === 'import' ? 'ورود فایل' : row.change_type === 'manual' ? 'دستی' : 'گروهی'}</td><td className="p-3 text-center align-middle">{row.changed_by__username === 'admin' ? 'مدیر سیستم' : row.changed_by__username ?? '—'}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          {history.length > 5 && <button type="button" onClick={() => setShowAllHistory(value => !value)} className="mt-3 rounded-lg border border-zinc-400 bg-zinc-100 px-4 py-2 text-sm font-bold text-zinc-900 transition hover:bg-zinc-200">{showAllHistory ? 'نمایش کمتر' : `نمایش همه ${number(history.length)} تغییر`}</button>}
        </section>
      </div>
    </main>
  );
}
