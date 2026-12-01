'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const inputClass = 'w-full rounded-xl border border-pink-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition-all duration-200 placeholder:text-gray-400 hover:border-pink-300 focus:border-pink-500 focus:ring-2 focus:ring-pink-100';

type DocumentType = 'inbound' | 'purchase' | 'return' | 'outbound' | 'waste' | 'adjustment';

const DOCUMENT_TYPES: { value: DocumentType; label: string; reason: string }[] = [
  { value: 'inbound', label: 'ورود کالا', reason: 'ورود کالا به انبار' },
  { value: 'outbound', label: 'خروج کالا', reason: 'خروج کالا از انبار' },
  { value: 'purchase', label: 'خرید', reason: 'ثبت خرید از تأمین‌کننده' },
  { value: 'return', label: 'مرجوعی', reason: 'ثبت کالای مرجوعی' },
  { value: 'waste', label: 'ضایعات', reason: 'ثبت کالای ضایعاتی یا آسیب‌دیده' },
  { value: 'adjustment', label: 'اصلاح موجودی', reason: 'اصلاح مغایرت موجودی پس از شمارش' },
];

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
  const [documentType, setDocumentType] = useState<DocumentType>('inbound');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('ورود کالا به انبار');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const selectedType = DOCUMENT_TYPES.find(item => item.value === documentType)!;
  const inbound = ['inbound', 'purchase', 'return'].includes(documentType);
  const isAdjustment = documentType === 'adjustment';

  useEffect(() => {
    setReason(DOCUMENT_TYPES.find(item => item.value === documentType)?.reason ?? '');
    setFile(null);
    const input = document.getElementById('inventory-import-file') as HTMLInputElement | null;
    if (input) input.value = '';
  }, [documentType]);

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
          'اقدام گروهی محصولات انجام نشد.';
        throw new Error(String(message));
      }
      setResult(data as Result);
      setFile(null);
      const input = document.getElementById('inventory-import-file') as HTMLInputElement | null;
      if (input) input.value = '';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'اقدام گروهی محصولات انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) return <main className="grid min-h-[60vh] place-items-center">در حال بررسی دسترسی...</main>;
  if (!user || !token) return <main className="container mx-auto px-4 py-16 text-center">برای ورود به مدیریت انبار ابتدا وارد حساب کاربری شوید.</main>;
  if (!user.is_superuser && !user.permissions.includes('inventory.can_create_inventory_document')) return <main className="container mx-auto px-4 py-16 text-center text-amber-800">برای ثبت اقدامات گروهی، مجوز ثبت سند انبار لازم است.</main>;
  const canManageCatalog = user.is_superuser ||
    (user.permissions.includes('catalog.can_manage_catalog') &&
      user.permissions.includes('catalog.can_manage_product_prices'));

  return (
    <main className="min-h-screen bg-gradient-to-b from-rose-50/80 via-pink-50/50 to-white py-8" dir="rtl">
      <div className="container mx-auto max-w-5xl space-y-6 px-4">
        <header>
          <p className="section-label">مدیریت فروشگاه</p>
          <h1 className="text-3xl font-bold text-[#633D4B]">اقدامات گروهی محصولات</h1>
          <p className="mt-2 text-sm text-gray-600">ثبت گروهی ورود، خروج، خرید، مرجوعی، ضایعات و اصلاح موجودی در قالب سند پیش‌نویس</p>
          <nav className="mt-4 flex w-full flex-wrap items-center justify-between gap-2">
            {canManageCatalog && <a href="/admin/catalog-import" className="rounded-xl border border-fuchsia-200 bg-fuchsia-50 px-4 py-2 text-sm font-bold text-fuchsia-900 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-fuchsia-400 hover:bg-fuchsia-100 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400 focus-visible:ring-offset-2">ورود کاتالوگ</a>}
            <a href="/admin/inventory" className="mr-auto rounded-xl border border-pink-200 bg-pink-50 px-4 py-2 text-sm font-bold text-[#805567] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-400 hover:bg-pink-100 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2">داشبورد انبار</a>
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
              <select value={documentType} onChange={event => setDocumentType(event.target.value as DocumentType)} className={inputClass}>
                {DOCUMENT_TYPES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm font-medium text-gray-700">شماره مرجع / فاکتور تأمین‌کننده (اختیاری)
              <input value={reference} onChange={event => setReference(event.target.value)} className={inputClass} maxLength={100} />
            </label>
          </div>
          <label className="block space-y-2 text-sm font-medium text-gray-700">دلیل عملیات{isAdjustment ? " *" : ""}
            <input required={isAdjustment} value={reason} onChange={event => setReason(event.target.value)} className={inputClass} />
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

        <section className="space-y-4 rounded-3xl border border-[#CDBBDF] bg-[#D9CBE8] p-4 shadow-sm md:p-5">
          <div className="rounded-2xl border border-[#CDB5E1] bg-[#E2D5EF] p-5">
            <p className="text-xs font-bold tracking-wide text-violet-700">راهنمای اقدام انتخاب‌شده</p>
            <h2 className="mt-1 text-lg font-bold text-violet-950">{selectedType.label}</h2>
            <p className="mt-2 text-sm leading-7 text-violet-950">
              {documentType === "inbound"
                ? "برای ثبت موجودی کالایی که از قبل در فهرست کالاهای سایت ثبت شده و اکنون در انبار وجود دارد. این اقدام کالای جدیدی به فهرست کالاهای سایت اضافه نمی‌کند."
                : documentType === "purchase"
                  ? "برای ثبت خرید کالا از تأمین‌کننده. بهای خرید هر واحد باید برای تمام ردیف‌ها در فایل درج شود و پس از تأیید سند، موجودی افزایش می‌یابد."
                  : documentType === "return"
                    ? "برای ثبت کالایی که مشتری خریداری کرده و بازگردانده است. کالای مرجوعی طبق روال انبار ثبت و تا تعیین تکلیف در وضعیت قرنطینه نگهداری می‌شود."
                    : documentType === "outbound"
                      ? "برای ثبت خروج فیزیکی کالا یا فروش خارج از سفارش‌های آنلاین. خروج سفارش‌های سایت پس از پرداخت موفق به‌صورت خودکار ثبت می‌شود و نباید دوباره از این بخش ثبت شود."
                      : documentType === "waste"
                        ? "برای خارج‌کردن کالای آسیب‌دیده، منقضی یا غیرقابل‌فروش از موجودی قابل فروش؛ گردش ضایعات در سابقه انبار باقی می‌ماند."
                        : "برای ثبت اختلاف میان موجودی واقعی شمارش‌شده و موجودی سیستم، بدون ثبت خرید یا فروش. هر ردیف می‌تواند موجودی را افزایش یا کاهش دهد و با عنوان اصلاح موجودی در سوابق ثبت می‌شود."}
            </p>
          </div>

          <div className="rounded-2xl border border-[#D8C4E5] bg-[#EDE3F3] p-5">
            <h3 className="font-bold text-pink-950">۱. سربرگ‌های الزامی فایل</h3>
            <p className="mt-1 text-xs leading-6 text-pink-900">این ستون‌ها باید در ردیف اول فایل وجود داشته باشند. نام انگلیسی آن‌ها را دقیقاً مطابق نمونه وارد کنید.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {["sku", "quantity", ...(isAdjustment ? ["direction"] : []), ...(documentType === "purchase" ? ["unit_cost"] : [])].map(name => (
                <code key={name} dir="ltr" className="rounded-lg border border-[#D9C9E7] bg-[#E4D9EE] px-3 py-1.5 text-sm font-bold text-[#713D50]">{name}</code>
              ))}
            </div>
            <ul className="mt-3 list-disc space-y-1 pr-5 text-sm leading-7 text-pink-950">
              <li><strong>sku:</strong> کد SKU کالایی که از قبل در فهرست کالاهای سایت ثبت شده است.</li>
              <li><strong>quantity:</strong> تعداد کالا؛ باید عدد صحیح بزرگ‌تر از صفر باشد.</li>
              {isAdjustment && <li><strong>direction:</strong> جهت اصلاح در همان ردیف؛ مقدار <code dir="ltr">inbound</code> برای افزایش و <code dir="ltr">outbound</code> برای کاهش موجودی.</li>}
              {documentType === "purchase" && <li><strong>unit_cost:</strong> بهای خرید هر واحد به تومان؛ در سند خرید الزامی و باید عددی بزرگ‌تر از صفر باشد.</li>}
            </ul>
          </div>

          <div className="rounded-2xl border border-[#E6C9D9] bg-[#F0E1E9] p-5">
            <h3 className="font-bold text-[#633D4B]">۲. سربرگ‌های اختیاری فایل</h3>
            <p className="mt-1 text-xs leading-6 text-[#805567]">در صورت نیاز این ستون‌ها را به فایل اضافه کنید؛ خالی‌گذاشتن آن‌ها مانع ثبت فایل نیست، مگر توضیح اختصاصی هر ستون خلاف آن را مشخص کند.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(inbound || isAdjustment ? ["batch_number", "expiration_date"] : []).concat(documentType !== "purchase" ? ["unit_cost"] : []).concat(["reason"]).map(name => (
                <code key={name} dir="ltr" className="rounded-lg border border-[#EED9E1] bg-white px-3 py-1.5 text-sm font-bold text-[#713D50]">{name}</code>
              ))}
            </div>
            <ul className="mt-3 list-disc space-y-1 pr-5 text-sm leading-7 text-sky-950">
              {(inbound || isAdjustment) && <li><strong>batch_number:</strong> شماره بچ کالا. در ورود و خرید، اگر بچی با همین SKU و شماره وجود داشته باشد به همان بچ متصل می‌شود؛ در مرجوعی، بچ برگشتی جداگانه ثبت می‌شود.</li>}
              {(inbound || isAdjustment) && <li><strong>expiration_date:</strong> تاریخ انقضای بچ؛ به‌صورت شمسی با قالب <code dir="ltr">YYYY/MM/DD</code> و ترجیحاً به شکل متن در Excel وارد شود.</li>}
              {documentType !== "purchase" && <li><strong>unit_cost:</strong> بهای هر واحد به تومان؛ در ورود کالا، مرجوعی، خروج، ضایعات و اصلاح موجودی اختیاری است.</li>}
              <li><strong>reason:</strong> توضیح اختصاصی همان ردیف؛ اختیاری است. دلیل اصلی سند را می‌توانید در بخش مشخصات سند وارد یا ویرایش کنید.</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#C8D1E5] bg-[#DFE4F0] p-5">
            <h3 className="font-bold text-[#624B4B]">۳. توضیحات کلی فایل</h3>
            <ul className="list-disc space-y-1.5 pr-5 text-sm leading-7 text-amber-950">
              <li>حداکثر حجم فایل ۲ مگابایت و حداکثر تعداد ردیف داده ۵۰۰۰ است؛ ردیف عنوان جزو این تعداد نیست.</li>
              <li>در فایل XLSX فقط برگه فعال خوانده می‌شود؛ فایل CSV باید با کدگذاری UTF-8 ذخیره شده باشد.</li>
              <li>SKU باید از قبل در فهرست کالاهای سایت وجود داشته باشد. برای ثبت چند بچ از یک کالا، SKU را در چند ردیف تکرار کنید.</li>
              {inbound && <li>در ورود و خرید، در صورت درج شماره بچ موجود، تاریخ انقضای مغایر با بچ ثبت‌شده پذیرفته نمی‌شود. اگر شماره بچ خالی باشد، بچ بدون شماره ثبت می‌شود.</li>}
              {(documentType === "outbound" || documentType === "waste") && <li>برای خروج و ضایعات، شماره بچ و تاریخ انقضا وارد نکنید؛ تخصیص بچ هنگام تأیید سند به‌صورت خودکار با اولویت FEFO انجام می‌شود و رزروهای فعال سفارش‌ها حفظ می‌شوند.</li>}
              <li>شماره مرجع / فاکتور تأمین‌کننده اختیاری است. دلیل عملیات در مشخصات سند وارد می‌شود و برای اصلاح موجودی الزامی است.</li>
              <li>پس از اعتبارسنجی، یک سند پیش‌نویس ایجاد می‌شود؛ موجودی تنها پس از طی مراحل بررسی و تأیید نهایی تغییر می‌کند.</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#D8CFB9] bg-[#EAE4D5] p-5">
            <h3 className="font-bold text-gray-900">۴. ساختار سربرگ فایل</h3>
            <p className="mt-1 text-xs leading-6 text-gray-600">ردیف زیر را می‌توانید به‌عنوان سربرگ در فایل Excel یا CSV کپی کنید. ستون‌های اختیاری را در صورت نیاز نگه دارید یا حذف کنید.</p>
            <div className="mt-3 overflow-x-auto rounded-xl border border-[#BDA7D5] bg-[#CDBBE0] p-3 shadow-inner">
              <code dir="ltr" className="block min-w-max whitespace-nowrap text-sm font-bold leading-7 text-gray-900 selection:bg-pink-200">
                {isAdjustment
                  ? "sku,quantity,direction,batch_number,expiration_date,unit_cost,reason"
                  : inbound
                    ? "sku,quantity,batch_number,expiration_date,unit_cost,reason"
                    : "sku,quantity,reason"}
              </code>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
