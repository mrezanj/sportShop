'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const inputClass = 'w-full rounded-xl border border-pink-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition-all duration-200 placeholder:text-gray-400 hover:border-pink-300 focus:border-pink-500 focus:ring-2 focus:ring-pink-100';

type Result = {
  success: boolean;
  document_id: number;
  document_number: string;
  status: string;
  rows_processed: number;
};

export default function InventoryImportPage() {
  const { token, user, loading: authLoading } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [documentNumber, setDocumentNumber] = useState('');
  const [documentType, setDocumentType] = useState<'inbound' | 'purchase' | 'return'>('inbound');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('ورود گروهی موجودی');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !file || !documentNumber.trim()) {
      setError('شماره سند و فایل را وارد کنید.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('document_number', documentNumber.trim());
      body.append('document_type', documentType);
      body.append('reference', reference.trim());
      body.append('reason', reason.trim());
      const response = await fetch(`${API_URL}/inventory/import/`, {
        method: 'POST',
        headers: { Authorization: `Token ${token}` },
        body,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = data?.detail || data?.file?.[0] || data?.sku?.[0] ||
          Object.values(data ?? {}).flat().find(value => typeof value === 'string') ||
          'ورود گروهی موجودی انجام نشد.';
        throw new Error(String(message));
      }
      setResult(data as Result);
      setFile(null);
      const input = document.getElementById('inventory-import-file') as HTMLInputElement | null;
      if (input) input.value = '';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود گروهی موجودی انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) return <main className="grid min-h-[60vh] place-items-center">در حال بررسی دسترسی...</main>;
  if (!user || !token) return <main className="container mx-auto px-4 py-16 text-center">برای ورود به مدیریت انبار ابتدا وارد حساب کاربری شوید.</main>;
  if (!user.is_superuser && !user.permissions.includes('inventory.can_create_inventory_document')) return <main className="container mx-auto px-4 py-16 text-center text-amber-800">برای ورود گروهی موجودی مجوز ثبت سند انبار لازم است.</main>;
  const canManageCatalog = user.is_superuser ||
    (user.permissions.includes('catalog.can_manage_catalog') &&
      user.permissions.includes('catalog.can_manage_product_prices'));

  return (
    <main className="min-h-screen bg-gradient-to-b from-rose-50/80 via-pink-50/50 to-white py-8" dir="rtl">
      <div className="container mx-auto max-w-5xl space-y-6 px-4">
        <header>
          <p className="section-label">مدیریت فروشگاه</p>
          <h1 className="text-3xl font-bold text-pink-950">ورود گروهی موجودی</h1>
          <p className="mt-2 text-sm text-gray-600">ثبت چند SKU و بچ در قالب یک سند پیش‌نویس انبار</p>
          <nav className="mt-4 flex w-full flex-wrap items-center justify-between gap-2">
            {canManageCatalog && <a href="/admin/catalog-import" className="rounded-xl border border-fuchsia-200 bg-fuchsia-50 px-4 py-2 text-sm font-bold text-fuchsia-900 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-fuchsia-400 hover:bg-fuchsia-100 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400 focus-visible:ring-offset-2">ورود کاتالوگ</a>}
            <a href="/admin/inventory" className="mr-auto rounded-xl border border-pink-200 bg-pink-50 px-4 py-2 text-sm font-bold text-pink-900 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-400 hover:bg-pink-100 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2">داشبورد انبار</a>
          </nav>
        </header>

        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
        {result && (
          <section role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <h2 className="font-bold text-emerald-900">فایل اعتبارسنجی و سند پیش‌نویس ایجاد شد</h2>
            <p className="mt-2 text-sm text-emerald-900">شماره سند: {result.document_number}</p>
            <p className="mt-1 text-sm text-emerald-900">تعداد ردیف: {result.rows_processed.toLocaleString('fa-IR')}</p>
            <a href="/admin/inventory" className="mt-3 inline-flex rounded-xl bg-pink-800 px-4 py-2 font-bold text-white">مشاهده سند در داشبورد انبار</a>
          </section>
        )}

        <form onSubmit={submit} className="space-y-5 rounded-2xl border border-[#F2A7C0] bg-[#FCE4EC] p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-xl font-bold text-gray-900">مشخصات سند</h2>
            <p className="mt-1 text-sm leading-7 text-gray-600">فایل حداکثر ۲ مگابایت و ۵۰۰۰ ردیف داده داشته باشد. تمام ردیف‌ها قبل از ایجاد سند بررسی می‌شوند؛ در صورت وجود خطا هیچ سند یا موجودی‌ای ثبت نخواهد شد.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium text-gray-700">شماره سند
              <input required value={documentNumber} onChange={event => setDocumentNumber(event.target.value)} className={inputClass} maxLength={50} />
            </label>
            <label className="space-y-2 text-sm font-medium text-gray-700">نوع سند
              <select value={documentType} onChange={event => setDocumentType(event.target.value as 'inbound' | 'purchase' | 'return')} className={inputClass}>
                <option value="inbound">ورود کالا (غیرخرید)</option>
                <option value="purchase">خرید</option>
                <option value="return">مرجوعی</option>
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium text-gray-700">شماره مرجع / فاکتور تأمین‌کننده
              <input value={reference} onChange={event => setReference(event.target.value)} className={inputClass} maxLength={100} />
            </label>
          </div>
          <label className="block space-y-2 text-sm font-medium text-gray-700">دلیل عملیات
            <input value={reason} onChange={event => setReason(event.target.value)} className={inputClass} />
          </label>
          <div className="space-y-2 text-sm font-medium text-gray-700">
            <div className="flex flex-wrap items-center gap-3">
              <input id="inventory-import-file" aria-label="بارگذاری فایل اکسل یا CSV" required type="file" accept=".csv,.xlsx" className="peer sr-only" onChange={event => setFile(event.target.files?.[0] ?? null)} />
              <label htmlFor="inventory-import-file" className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-pink-300 bg-white px-5 py-2.5 font-bold text-pink-900 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-500 hover:bg-pink-50 hover:shadow-md active:translate-y-0 active:scale-[0.98] peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-pink-500 peer-focus-visible:ring-offset-2">بارگذاری فایل</label>
              <span className="text-xs text-gray-600">{file ? file.name : 'هنوز فایلی انتخاب نشده است'}</span>
            </div>
            <p className="text-xs font-normal text-gray-600">فرمت مجاز: XLSX یا CSV · حداکثر حجم: ۲ مگابایت</p>
          </div>
          <button type="submit" disabled={busy || !file || !documentNumber.trim()} aria-busy={busy} className="group w-full rounded-xl border border-pink-900 bg-pink-800 px-4 py-3 font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-950 hover:bg-pink-900 hover:shadow-lg active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-sm"><span className="inline-flex items-center justify-center gap-2">{busy ? 'در حال اعتبارسنجی و ثبت پیش‌نویس...' : 'اعتبارسنجی و ایجاد سند پیش‌نویس'}</span></button>
        </form>

        <section className="rounded-2xl border border-[#B9A5E8] bg-[#EDE5FA] p-5 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900">قالب فایل</h2>
          <p className="mt-2 text-sm leading-7 text-gray-600">هر ردیف معرف یک SKU و مقدار ورودی آن است. شماره بچ اختیاری است؛ برای کالاهای بچ‌دار می‌توانید آن را وارد کنید و برای افزودن چند بچ به یک SKU، SKU را در چند ردیف تکرار کنید.</p>
          <p className="mt-2 text-sm leading-7 text-violet-950">فایل باید در ردیف اول، نام ستون‌ها را دقیقاً مطابق نمونه زیر داشته باشد. در فایل XLSX فقط برگه فعال خوانده می‌شود و در CSV کدگذاری UTF-8 لازم است.</p>
          <div className="mt-3 overflow-x-auto rounded-xl border-2 border-violet-300 bg-[#76619D] p-4 shadow-sm">
            <p className="mb-2 text-xs font-bold text-violet-100">سربرگ فایل — نام ستون‌ها را تغییر ندهید</p>
            <code dir="ltr" className="block min-w-max rounded-lg bg-white px-4 py-3 text-sm font-bold leading-7 text-violet-950 selection:bg-violet-200">sku,quantity,batch_number,expiration_date,unit_cost,reason</code>
          </div>
          <ul className="mt-3 list-disc space-y-1.5 pr-5 text-sm leading-7 text-violet-950">
            <li><strong>ستون‌های الزامی:</strong> sku و quantity؛ نام ستون‌ها باید دقیقاً انگلیسی و مطابق نمونه باشد.</li>
            <li><strong>sku:</strong> کد SKU کالا که باید از قبل در کاتالوگ ثبت شده باشد.</li>
            <li><strong>quantity:</strong> تعداد ورودی؛ عدد صحیح بزرگ‌تر از صفر.</li>
            <li><strong>batch_number:</strong> اختیاری؛ اگر کالا شماره بچ ندارد، این خانه را خالی بگذارید. در صورت درج شماره بچ، ترکیب SKU و شماره بچ نباید تکراری باشد.</li>
            <li><strong>expiration_date:</strong> اختیاری؛ تاریخ شمسی با قالب YYYY/MM/DD، مانند ۱۴۰۵/۰۹/۱۰. برای ورود تاریخ شمسی، مقدار را به‌صورت متن وارد کنید؛ سلول Date اکسل به‌عنوان تاریخ میلادی خوانده می‌شود.</li>
            <li><strong>unit_cost:</strong> اختیاری برای ورود کالا و مرجوعی؛ برای سند خرید الزامی و باید عدد صحیح بزرگ‌تر از صفر به تومان باشد.</li>
            <li><strong>reason:</strong> اختیاری؛ توضیح مربوط به همان ردیف.</li>
            <li>حداکثر حجم فایل ۲ مگابایت و حداکثر تعداد ردیف داده ۵۰۰۰ است؛ ردیف عنوان جزو این تعداد نیست.</li>
            <li>اگر شماره بچ وارد شود و بچی با همان SKU و شماره بچ از قبل وجود داشته باشد، به همان بچ متصل می‌شود؛ تاریخ انقضای مغایر پذیرفته نمی‌شود. اگر شماره بچ خالی باشد، موجودی با شناسه بچِ بدون شماره ثبت خواهد شد.</li>
            <li>نوع سند را پیش از بارگذاری انتخاب کنید. بهای واحد فقط برای سند خرید الزامی است؛ در ورود عادی کالا و مرجوعی می‌تواند خالی باشد.</li>
            <li>فایل پس از اعتبارسنجی، سند پیش‌نویس از نوع انتخاب‌شده ایجاد می‌کند. موجودی تا بررسی و تأییدهای لازم تغییر نمی‌کند.</li>
            <li>این فایل فقط برای ورود موجودی است؛ خروج، ضایعات و اصلاح موجودی باید از طریق اسناد عادی انبار ثبت شوند.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
