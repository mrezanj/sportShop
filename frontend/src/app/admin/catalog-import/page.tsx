'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const inputClass = 'w-full rounded-xl border border-violet-200 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-fuchsia-300 focus:border-violet-500 focus:ring-2 focus:ring-violet-100';

type ImportResult = {
  success: boolean;
  rows_processed: number;
  products_created: number;
  products_updated: number;
  variants_created: number;
  variants_updated: number;
  price_history_entries: number;
};

const requiredColumns = ['product_slug', 'name_fa', 'brand_slug', 'category_slug', 'description', 'price'];
const optionalColumns = [
  'sku', 'name_en', 'flavor', 'weight', 'size', 'color', 'servings',
  'attributes', 'consumption_goals', 'minimum_age', 'requires_cold_shipping',
  'is_active', 'ingredients', 'usage', 'warnings', 'contraindications',
  'medical_advice', 'license_id', 'authenticity_code', 'license_details',
  'requires_special_packaging', 'shipping_weight_grams', 'shipping_length_cm',
  'shipping_width_cm', 'shipping_height_cm', 'special_packaging_cost',
];

export default function CatalogImportPage() {
  const { token, user, loading: authLoading } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !file || busy) {
      if (!file) setError('فایل CSV یا XLSX را انتخاب کنید.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch(`${API_URL}/products/import-catalog/`, {
        method: 'POST',
        headers: { Authorization: `Token ${token}` },
        body,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = extractApiError(data) || 'ورود کاتالوگ انجام نشد. لطفاً ساختار و محتوای فایل را بررسی کنید.';
        throw new Error(message);
      }
      setResult(data as ImportResult);
      setFile(null);
      const input = document.getElementById('catalog-import-file') as HTMLInputElement | null;
      if (input) input.value = '';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود کاتالوگ انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) return <main className="grid min-h-[60vh] place-items-center">در حال بررسی دسترسی...</main>;
  if (!user || !token) return <main className="container mx-auto px-4 py-16 text-center">برای ورود به مدیریت کاتالوگ ابتدا وارد حساب کاربری شوید.</main>;
  if (!user.is_superuser && (!user.permissions.includes('catalog.can_manage_catalog') || !user.permissions.includes('catalog.can_manage_product_prices'))) return <main className="container mx-auto px-4 py-16 text-center text-amber-800">برای ورود گروهی کاتالوگ مجوزهای لازم را ندارید.</main>;

  return (
    <main className="min-h-screen bg-gradient-to-br from-violet-50 via-fuchsia-50 to-pink-50 py-8" dir="rtl">
      <div className="container mx-auto max-w-6xl space-y-6 px-4">
        <div className="rounded-3xl border border-violet-200 bg-gradient-to-br from-violet-100/20 via-fuchsia-100/15 to-pink-100/20 p-4 shadow-sm sm:p-6">
          <div dir="ltr" className="mb-5 flex justify-start">
            <a href="/admin/products" className="inline-flex rounded-xl border border-rose-300 bg-gradient-to-br from-rose-200 via-pink-200 to-fuchsia-200 px-4 py-2 text-sm font-bold text-pink-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-400 hover:from-rose-300 hover:via-pink-300 hover:to-fuchsia-300 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2">بازگشت به صفحه مدیریت محصولات</a>
          </div>
          <header className="rounded-2xl border border-violet-200 bg-gradient-to-l from-violet-200 via-fuchsia-100 to-pink-100 p-5">
            <p className="section-label">مدیریت فروشگاه</p>
            <h1 className="text-3xl font-bold text-pink-950">ورود گروهی کاتالوگ</h1>
            <p className="mt-2 text-sm leading-7 text-violet-950">ایجاد یا به‌روزرسانی هم‌زمان اطلاعات محصولات و تنوع‌های آن‌ها از طریق فایل CSV یا Excel</p>
          </header>

          {error && <div role="alert" className="mt-5 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
          {result && (
            <section role="status" className="mt-5 rounded-2xl border border-emerald-300 bg-gradient-to-br from-emerald-100 to-teal-100 p-5">
              <h2 className="font-bold text-emerald-950">ورود فایل با موفقیت انجام شد</h2>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                <Metric label="ردیف پردازش‌شده" value={result.rows_processed} />
                <Metric label="محصول جدید" value={result.products_created} />
                <Metric label="محصول به‌روزشده" value={result.products_updated} />
                <Metric label="تنوع جدید" value={result.variants_created} />
                <Metric label="تنوع به‌روزشده" value={result.variants_updated} />
                <Metric label="ثبت سابقه قیمت" value={result.price_history_entries} />
              </div>
            </section>
          )}

          <form onSubmit={submit} className="mt-5 space-y-5 rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-100 via-fuchsia-100 to-pink-100 p-5 shadow-sm sm:p-6">
            <div>
              <h2 className="text-xl font-bold text-violet-950">۱. انتخاب فایل و ثبت اطلاعات</h2>
              <details className="mt-2 rounded-xl border border-violet-200 bg-white/70 p-3"><summary className="cursor-pointer text-sm font-semibold text-violet-900">راهنمای این مرحله</summary><p className="pt-2 text-sm leading-7 text-violet-900">ابتدا فایل آماده‌شده بر اساس ساختار زیر را انتخاب کنید. تمام ردیف‌ها قبل از ذخیره بررسی می‌شوند؛ در صورت وجود حتی یک ردیف نامعتبر، کل عملیات لغو می‌شود و هیچ بخشی از فایل ثبت نخواهد شد.</p></details>
            </div>
            <div className="space-y-2">
              <span className="block text-sm font-bold text-violet-950">فایل کاتالوگ (CSV یا XLSX)</span>
              <input id="catalog-import-file" required type="file" accept=".csv,.xlsx" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
              <label htmlFor="catalog-import-file" className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-violet-300 bg-gradient-to-l from-violet-100 via-fuchsia-100 to-pink-100 px-4 py-2.5 text-sm font-bold text-violet-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-400 hover:from-violet-200 hover:via-fuchsia-200 hover:to-pink-200 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-within:outline-none focus-within:ring-2 focus-within:ring-violet-400 focus-within:ring-offset-2">
                <span aria-hidden="true">↑</span>
                انتخاب فایل کاتالوگ
              </label>
              <p className="text-xs text-violet-800">{file ? `فایل انتخاب‌شده: ${file.name}` : 'فایلی انتخاب نشده است؛ حداکثر حجم مجاز ۲ مگابایت است.'}</p>
            </div>
            <button type="submit" disabled={busy || !file} className="w-full rounded-xl border border-violet-400 bg-gradient-to-l from-violet-700 via-purple-700 to-fuchsia-700 px-4 py-2 font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-fuchsia-500 hover:from-violet-800 hover:via-purple-800 hover:to-fuchsia-800 hover:shadow-lg active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border-violet-300 disabled:from-violet-200 disabled:via-fuchsia-200 disabled:to-pink-200 disabled:text-violet-700 disabled:shadow-none">{busy ? 'در حال اعتبارسنجی و ورود...' : 'اعتبارسنجی و ورود کاتالوگ'}</button>
          </form>

          <section className="mt-5 space-y-4 rounded-3xl border border-violet-300 bg-gradient-to-br from-violet-200 via-fuchsia-200 to-pink-200 p-4 shadow-sm md:p-5">
            <details className="rounded-2xl border border-violet-200 bg-gradient-to-l from-violet-100 via-fuchsia-100 to-pink-100 p-5"><summary className="cursor-pointer text-lg font-bold text-violet-950">۲. ساختار ستون‌های فایل</summary><div className="pt-4">
              <p className="mt-1 text-sm leading-7 text-violet-900">هر ردیف نمایانگر یک تنوع محصول است. نام ستون‌ها باید دقیقاً با حروف انگلیسی و مطابق نمونه باشند. ترتیب ستون‌ها مهم نیست، اما نام آن‌ها و یکتا بودنشان اهمیت دارد.</p>
              <h3 className="mt-4 font-bold text-violet-950">سربرگ‌های الزامی</h3>
              <div className="mt-2 flex flex-wrap gap-2">{requiredColumns.map(name => <ColumnTag key={name} name={name} required />)}</div>
              <ul className="mt-3 list-disc space-y-1 pr-5 text-sm leading-7 text-violet-950">
                <li><b>product_slug:</b> شناسه متنی و یکتای محصول؛ برای تمام تنوع‌های یک محصول باید یکسان باشد.</li>
                <li><b>name_fa:</b> نام فارسی محصول.</li>
                <li><b>brand_slug:</b> شناسه (Slug) یک برند فعال که قبلاً در کاتالوگ ساخته شده است.</li>
                <li><b>category_slug:</b> شناسه (Slug) یک دسته‌بندی فعال که قبلاً در کاتالوگ ساخته شده است.</li>
                <li><b>description:</b> توضیحات اصلی محصول.</li>
                <li><b>price:</b> قیمت تنوع به تومان؛ عدد صحیح مثبت و بدون اعشار.</li>
              </ul>
            </div></details>

            <details className="rounded-2xl border border-fuchsia-200 bg-gradient-to-br from-fuchsia-100 via-pink-100 to-violet-100 p-5"><summary className="cursor-pointer font-bold text-fuchsia-950">۳. ستون‌های اختیاری محصول و تنوع</summary><div className="pt-4">
              <p className="mt-1 text-xs leading-6 text-fuchsia-900">این ستون‌ها را فقط در صورت داشتن اطلاعات اضافه کنید. خالی بودن مقدار ستون اختیاری باعث پاک شدن مقدار قبلی نمی‌شود؛ در به‌روزرسانی، مقدار قبلی حفظ خواهد شد.</p>
              <div className="mt-3 flex flex-wrap gap-2">{optionalColumns.map(name => <ColumnTag key={name} name={name} />)}</div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-violet-200 bg-violet-50/90 p-4">
                  <h4 className="font-bold text-violet-950">اطلاعات اختیاری محصول</h4>
                  <ul className="mt-2 list-disc space-y-1 pr-5 text-sm leading-7 text-violet-950">
                    <li><b>name_en:</b> نام انگلیسی.</li>
                    <li><b>ingredients، usage:</b> ترکیبات و روش مصرف.</li>
                    <li><b>warnings، contraindications:</b> هشدارها و موارد منع مصرف.</li>
                    <li><b>medical_advice:</b> توصیه پزشکی.</li>
                    <li><b>license_id، authenticity_code، license_details:</b> شناسه و جزئیات مجوز یا اصالت.</li>
                    <li><b>minimum_age:</b> حداقل سن؛ عدد صحیح غیرمنفی.</li>
                    <li><b>requires_cold_shipping:</b> نیاز به ارسال سرد؛ مقدار true یا false.</li>
                    <li><b>consumption_goals:</b> فهرست هدف‌های مصرف محصول را به شکل «آرایه JSON» وارد کنید؛ هر هدف یک متن جداگانه داخل کوتیشن است:<div className="mt-2 rounded-lg border border-violet-200 bg-white p-3"><p className="mb-1 text-xs font-semibold text-violet-800">نمونه مقدار معتبر برای ستون consumption_goals</p><code dir="ltr" className="block overflow-x-auto whitespace-pre rounded-md bg-violet-100 p-2 text-left text-xs text-violet-950">{'["افزایش قدرت","ریکاوری"]'}</code><p className="mt-2 text-xs leading-6 text-violet-900">در این مثال، محصول دو هدف مصرف دارد: «افزایش قدرت» و «ریکاوری». این مقدار آرایه است و با شیء JSON ستون <b>attributes</b> تفاوت دارد.</p></div></li>
                    <li><b>is_active:</b> فعال بودن محصول؛ true یا false.</li>
                  </ul>
                </div>
                <div className="rounded-xl border border-pink-200 bg-pink-50/90 p-4">
                  <h4 className="font-bold text-pink-950">اطلاعات اختیاری تنوع</h4>
                  <ul className="mt-2 list-disc space-y-1 pr-5 text-sm leading-7 text-pink-950">
                    <li><b>sku:</b> شناسه تنوع؛ برای به‌روزرسانی دقیق تنوع موجود توصیه می‌شود و در فایل نباید تکراری باشد. در صورت خالی بودن، سیستم شناسه می‌سازد یا تنوع را با ترکیب ویژگی‌ها پیدا می‌کند.</li>
                    <li><b>flavor، weight، size، color:</b> طعم، وزن، اندازه و رنگ.</li>
                    <li><b>servings:</b> تعداد سروینگ؛ عدد صحیح غیرمنفی.</li>
                    <li><b>attributes:</b> ویژگی‌های اختصاصی همین تنوع را به شکل «شیء JSON» وارد کنید؛ یعنی کلید و مقدار داخل آکولاد قرار می‌گیرند. نمونه زیر دو ویژگی بسته‌بندی و جنس را ثبت می‌کند:<div className="mt-2 rounded-lg border border-violet-200 bg-white p-3"><p className="mb-1 text-xs font-semibold text-violet-800">نمونه مقدار معتبر برای ستون attributes</p><code dir="ltr" className="block overflow-x-auto whitespace-pre rounded-md bg-violet-100 p-2 text-left text-xs text-violet-950">{'{"pack":"2 عدد","material":"نخی"}'}</code><p className="mt-2 text-xs leading-6 text-violet-900">در این مثال، <b>pack</b> نام ویژگی و <b>2 عدد</b> مقدار آن است؛ <b>material</b> نام ویژگی دوم و <b>نخی</b> مقدار آن است. این مقدار یک شیء است، نه آرایه.</p></div></li>
                    <li><b>requires_special_packaging:</b> نیاز به بسته‌بندی ویژه؛ true یا false.</li>
                    <li><b>shipping_weight_grams:</b> وزن ارسال به گرم؛ عدد غیرمنفی.</li>
                    <li><b>shipping_length_cm، shipping_width_cm، shipping_height_cm:</b> ابعاد ارسال به سانتی‌متر.</li>
                    <li><b>special_packaging_cost:</b> هزینه بسته‌بندی ویژه به تومان.</li>
                    <li><b>is_active:</b> فعال بودن تنوع؛ true یا false.</li>
                  </ul>
                </div>
              </div>
            </div></details>

            <details className="rounded-2xl border border-pink-300 bg-gradient-to-br from-pink-100 via-rose-100 to-fuchsia-100 p-5"><summary className="cursor-pointer font-bold text-pink-950">۴. نکات مهم و قواعد ورود اطلاعات</summary><div className="pt-4">
              <ul className="mt-2 list-disc space-y-1.5 pr-5 text-sm leading-7 text-pink-950">
                <li>حداکثر حجم فایل ۲ مگابایت و حداکثر تعداد ردیف داده ۵۰۰۰ است؛ ردیف سربرگ جزو این تعداد نیست.</li>
                <li>در فایل XLSX فقط برگه فعال (Active Sheet) خوانده می‌شود. فایل CSV باید با کدگذاری UTF-8 ذخیره شده باشد. فایل قدیمی XLS پشتیبانی نمی‌شود.</li>
                <li>برای چند تنوع از یک محصول، مقدار <code dir="ltr">product_slug</code>، نام، برند، دسته و توضیحات محصول را در هر ردیف تکرار کنید و ویژگی‌های تنوع را تغییر دهید. ترکیب ویژگی‌های هر تنوع باید یکتا باشد.</li>
                <li>برای به‌روزرسانی یک تنوع مشخص، SKU فعلی آن را وارد کنید. SKU متعلق به محصول دیگری قابل استفاده نیست. اگر SKU خالی باشد، سیستم از روی ویژگی‌های تنوع آن را شناسایی می‌کند یا SKU جدید می‌سازد.</li>
                <li>برند و دسته‌بندی باید از قبل ایجاد و فعال باشند؛ مقدار ستون‌ها باید Slug باشد، نه نام نمایشی آن‌ها.</li>
                <li>مقادیر بولی را به شکل <code dir="ltr">true/false</code>، <code dir="ltr">1/0</code> یا «بله/خیر» وارد کنید. مقادیر عددی نباید منفی باشند.</li>
                <li>مقدار <code dir="ltr">attributes</code> باید یک شیء JSON و مقدار <code dir="ltr">consumption_goals</code> باید یک آرایه JSON معتبر باشد. در CSV، مقدار JSON را داخل کوتیشن قرار دهید.</li>
                <li>ستون <code dir="ltr">stock</code> پشتیبانی نمی‌شود. موجودی، بچ و تاریخ انقضا فقط از طریق اسناد انبار مدیریت می‌شوند.</li>
                <li>تصاویر محصول از این فایل وارد نمی‌شوند و باید از بخش مدیریت تصاویر و تنوع محصولات بارگذاری شوند.</li>
                <li>قیمت جدید یا تغییرکرده در سابقه تغییر قیمت ثبت می‌شود. تمام ردیف‌ها در یک تراکنش پردازش می‌شوند؛ خطای هر ردیف مانع ثبت کل فایل خواهد شد.</li>
              </ul>
            </div></details>

            <details className="rounded-2xl border border-violet-300 bg-gradient-to-br from-violet-100 via-purple-100 to-fuchsia-100 p-5"><summary className="cursor-pointer font-bold text-violet-950">۵. نمونه ساختار سربرگ فایل</summary><div className="pt-4">
              <p className="mt-1 text-xs leading-6 text-violet-900">سربرگ کامل زیر شامل تمام ستون‌های پشتیبانی‌شده است. می‌توانید ستون‌های اختیاری را که به آن‌ها نیاز ندارید حذف کنید.</p>
              <div className="mt-3 overflow-x-auto rounded-xl border border-violet-300 bg-violet-200/80 p-3 shadow-inner">
                <code dir="ltr" className="block min-w-max whitespace-nowrap text-xs font-bold leading-7 text-violet-950">product_slug,name_fa,brand_slug,category_slug,description,price,sku,name_en,flavor,weight,size,color,servings,attributes,consumption_goals,minimum_age,requires_cold_shipping,is_active,ingredients,usage,warnings,contraindications,medical_advice,license_id,authenticity_code,license_details,requires_special_packaging,shipping_weight_grams,shipping_length_cm,shipping_width_cm,shipping_height_cm,special_packaging_cost</code>
              </div>
            </div></details>
          </section>
        </div>
      </div>
    </main>
  );
}


function extractApiError(value: unknown): string {
  const messages: string[] = [];
  const visit = (item: unknown) => {
    if (typeof item === 'string') {
      const message = item.trim();
      if (message) messages.push(message);
      return;
    }
    if (typeof item === 'number' || typeof item === 'boolean') return;
    if (Array.isArray(item)) {
      item.forEach(visit);
      return;
    }
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const preferredKeys = ['detail', 'file', 'non_field_errors', 'message', 'error'];
      const keys = [...preferredKeys.filter(key => key in record), ...Object.keys(record).filter(key => !preferredKeys.includes(key))];
      keys.forEach(key => visit(record[key]));
    }
  };
  visit(value);
  return [...new Set(messages)].join('، ');
}

function ColumnTag({ name, required = false }: { name: string; required?: boolean }) {
  return <code dir="ltr" className={`rounded-lg border px-3 py-1.5 text-xs font-bold shadow-sm ${required ? 'border-violet-400 bg-violet-200 text-violet-950' : 'border-fuchsia-200 bg-white/90 text-fuchsia-950'}`}>{name}{required ? ' *' : ''}</code>;
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl border border-emerald-200 bg-white/80 p-3"><p className="text-xs text-gray-600">{label}</p><p className="mt-1 text-xl font-bold text-emerald-950">{value.toLocaleString('fa-IR')}</p></div>;
}
