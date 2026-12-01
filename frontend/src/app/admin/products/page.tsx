'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';

const tools = [
  { href: '/admin/catalog', title: 'مدیریت کاتالوگ', description: 'ایجاد و ویرایش محصولات، دسته‌بندی‌ها و برندها', permission: 'catalog.can_manage_catalog', icon: '▦' },
  { href: '/admin/catalog-import', title: 'ورود گروهی کاتالوگ', description: 'ایجاد و به‌روزرسانی محصولات و تنوع‌ها از فایل', permission: ['catalog.can_manage_catalog', 'catalog.can_manage_product_prices'], icon: '⇧' },
  { href: '/admin/pricing', title: 'مدیریت قیمت‌ها', description: 'تعیین قیمت محصولات و مشاهده سوابق تغییر قیمت', permission: 'catalog.can_manage_product_prices', icon: '$' },
  { href: '/admin/discounts', title: 'مدیریت تخفیف‌ها', description: 'تعریف کمپین‌ها، کدها و قوانین تخفیف', permission: 'catalog.can_manage_discounts', icon: '%' },
];

export default function ProductManagementPage() {
  const { user, loading } = useAuth();

  if (loading) return <main className="grid min-h-[60vh] place-items-center">در حال بررسی دسترسی...</main>;
  if (!user) return <main className="container mx-auto px-4 py-16 text-center">برای ورود به مدیریت محصولات ابتدا وارد حساب کاربری شوید.</main>;

  const available = tools.filter((item) => user.is_superuser || (Array.isArray(item.permission) ? item.permission.every((permission) => user.permissions.includes(permission)) : user.permissions.includes(item.permission)));
  if (!available.length) return <main className="container mx-auto px-4 py-16 text-center text-amber-800">برای مدیریت محصولات مجوز لازم را ندارید.</main>;

  return (
    <main className="min-h-screen bg-gradient-to-br from-rose-100 via-fuchsia-50 to-violet-100 py-8" dir="rtl">
      <div className="container mx-auto max-w-7xl space-y-6 rounded-3xl border border-violet-200 bg-gradient-to-br from-violet-100 via-fuchsia-100 to-rose-100 p-4 shadow-sm sm:p-6">
        <header className="rounded-3xl border border-rose-200 bg-gradient-to-l from-rose-200 via-pink-100 to-violet-100 p-6 shadow-sm">
          <p className="section-label">مدیریت فروشگاه</p>
          <h1 className="text-3xl font-bold text-pink-950">مدیریت محصولات</h1>
          <p className="mt-2 text-sm text-gray-600">مدیریت کاتالوگ، اطلاعات و تصاویر محصولات، قیمت‌گذاری و تخفیف‌ها</p>
        </header>
        <section className="mx-auto grid max-w-5xl grid-cols-1 gap-5 rounded-2xl border border-pink-200 bg-gradient-to-br from-pink-100/80 via-rose-100/80 to-violet-100/80 p-4 sm:grid-cols-2">
          {available.map((item, index) => (
            <Link key={item.href} href={item.href} className={`group rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-100 via-pink-100 to-fuchsia-100 p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-pink-400 hover:from-rose-200 hover:to-fuchsia-200 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2 ${available.length % 2 === 1 && index === available.length - 1 ? "sm:col-span-2 sm:mx-auto sm:w-1/2" : ""}`}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-pink-950">{item.title}</h2>
                <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-white/70 text-xl font-bold text-fuchsia-800 transition-colors group-hover:bg-pink-200">{item.icon}</span>
              </div>
              <p className="mt-3 text-sm leading-7 text-gray-600">{item.description}</p>
              <span className="mt-4 inline-flex text-sm font-bold text-pink-800">ورود به بخش <span className="mr-2 transition-transform group-hover:-translate-x-1">←</span></span>
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}
 },
  { href: '/admin/discounts', title: 'مدیریت تخفیف‌ها', description: 'تعریف کمپین‌ها، کدها و قوانین تخفیف', permission: 'catalog.can_manage_discounts', icon: '◇' },
];

export default function ProductManagementPage() {
  const { user, loading } = useAuth();

  if (loading) return <main className="grid min-h-[60vh] place-items-center">در حال بررسی دسترسی...</main>;
  if (!user) return <main className="container mx-auto px-4 py-16 text-center">برای ورود به مدیریت محصولات ابتدا وارد حساب کاربری شوید.</main>;

  const available = tools.filter((item) => user.is_superuser || (Array.isArray(item.permission) ? item.permission.every((permission) => user.permissions.includes(permission)) : user.permissions.includes(item.permission)));
  if (!available.length) return <main className="container mx-auto px-4 py-16 text-center text-amber-800">برای مدیریت محصولات مجوز لازم را ندارید.</main>;

  return (
    <main className="min-h-screen bg-gradient-to-br from-rose-100 via-fuchsia-50 to-violet-100 py-8" dir="rtl">
      <div className="container mx-auto max-w-7xl space-y-6 rounded-3xl border border-violet-200 bg-gradient-to-br from-violet-100 via-fuchsia-100 to-rose-100 p-4 shadow-sm sm:p-6">
        <header className="rounded-3xl border border-rose-200 bg-gradient-to-l from-rose-200 via-pink-100 to-violet-100 p-6 shadow-sm">
          <p className="section-label">مدیریت فروشگاه</p>
          <h1 className="text-3xl font-bold text-pink-950">مدیریت محصولات</h1>
          <p className="mt-2 text-sm text-gray-600">مدیریت کاتالوگ، اطلاعات و تصاویر محصولات، قیمت‌گذاری و تخفیف‌ها</p>
        </header>
        <section className="grid gap-4 rounded-2xl border border-pink-200 bg-gradient-to-br from-pink-100/80 via-rose-100/80 to-violet-100/80 p-4 sm:grid-cols-2 xl:grid-cols-3">
          {available.map((item) => (
            <Link key={item.href} href={item.href} className="group rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-100 via-pink-100 to-fuchsia-100 p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-pink-400 hover:bg-gradient-to-br hover:from-rose-200 hover:to-fuchsia-200 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-pink-950">{item.title}</h2>
                <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-white/70 text-xl font-bold text-fuchsia-800 transition-colors group-hover:bg-pink-200">{item.icon}</span>
              </div>
              <p className="mt-3 text-sm leading-7 text-gray-600">{item.description}</p>
              <span className="mt-4 inline-flex text-sm font-bold text-pink-800">ورود به بخش <span className="mr-2 transition-transform group-hover:-translate-x-1">←</span></span>
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}
 },
  { href: '/admin/discounts', title: 'مدیریت تخفیف‌ها', description: 'تعریف کمپین‌ها، کدها و قوانین تخفیف', permission: 'catalog.can_manage_discounts', icon: '%' },
];

export default function ProductManagementPage() {
  const { user, loading } = useAuth();

  if (loading) return <main className="grid min-h-[60vh] place-items-center">در حال بررسی دسترسی...</main>;
  if (!user) return <main className="container mx-auto px-4 py-16 text-center">برای ورود به مدیریت محصولات ابتدا وارد حساب کاربری شوید.</main>;

  const available = tools.filter((item) => user.is_superuser || (Array.isArray(item.permission) ? item.permission.every((permission) => user.permissions.includes(permission)) : user.permissions.includes(item.permission)));
  if (!available.length) return <main className="container mx-auto px-4 py-16 text-center text-amber-800">برای مدیریت محصولات مجوز لازم را ندارید.</main>;

  return (
    <main className="min-h-screen bg-gradient-to-br from-rose-100 via-fuchsia-50 to-violet-100 py-8" dir="rtl">
      <div className="container mx-auto max-w-7xl space-y-6 rounded-3xl border border-violet-200 bg-gradient-to-br from-violet-100 via-fuchsia-100 to-rose-100 p-4 shadow-sm sm:p-6">
        <header className="rounded-3xl border border-rose-200 bg-gradient-to-l from-rose-200 via-pink-100 to-violet-100 p-6 shadow-sm">
          <p className="section-label">مدیریت فروشگاه</p>
          <h1 className="text-3xl font-bold text-pink-950">مدیریت محصولات</h1>
          <p className="mt-2 text-sm text-gray-600">مدیریت کاتالوگ، اطلاعات و تصاویر محصولات، قیمت‌گذاری و تخفیف‌ها</p>
        </header>
        <section className="mx-auto grid max-w-5xl grid-cols-1 gap-5 rounded-2xl border border-pink-200 bg-gradient-to-br from-pink-100/80 via-rose-100/80 to-violet-100/80 p-4 sm:grid-cols-2">
          {available.map((item, index) => (
            <Link key={item.href} href={item.href} className={`group rounded-2xl ${available.length % 2 === 1 && index === available.length - 1 ? "sm:col-span-2 sm:mx-auto sm:w-1/2" : ""}` } border border-rose-200 bg-gradient-to-br from-rose-100 via-pink-100 to-fuchsia-100 p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-pink-400 hover:bg-gradient-to-br hover:from-rose-200 hover:to-fuchsia-200 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-pink-950">{item.title}</h2>
                <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-white/70 text-xl font-bold text-fuchsia-800 transition-colors group-hover:bg-pink-200">{item.icon}</span>
              </div>
              <p className="mt-3 text-sm leading-7 text-gray-600">{item.description}</p>
              <span className="mt-4 inline-flex text-sm font-bold text-pink-800">ورود به بخش <span className="mr-2 transition-transform group-hover:-translate-x-1">←</span></span>
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}
 },
  { href: '/admin/discounts', title: 'مدیریت تخفیف‌ها', description: 'تعریف کمپین‌ها، کدها و قوانین تخفیف', permission: 'catalog.can_manage_discounts', icon: '◇' },
];

export default function ProductManagementPage() {
  const { user, loading } = useAuth();

  if (loading) return <main className="grid min-h-[60vh] place-items-center">در حال بررسی دسترسی...</main>;
  if (!user) return <main className="container mx-auto px-4 py-16 text-center">برای ورود به مدیریت محصولات ابتدا وارد حساب کاربری شوید.</main>;

  const available = tools.filter((item) => user.is_superuser || (Array.isArray(item.permission) ? item.permission.every((permission) => user.permissions.includes(permission)) : user.permissions.includes(item.permission)));
  if (!available.length) return <main className="container mx-auto px-4 py-16 text-center text-amber-800">برای مدیریت محصولات مجوز لازم را ندارید.</main>;

  return (
    <main className="min-h-screen bg-gradient-to-br from-rose-100 via-fuchsia-50 to-violet-100 py-8" dir="rtl">
      <div className="container mx-auto max-w-7xl space-y-6 rounded-3xl border border-violet-200 bg-gradient-to-br from-violet-100 via-fuchsia-100 to-rose-100 p-4 shadow-sm sm:p-6">
        <header className="rounded-3xl border border-rose-200 bg-gradient-to-l from-rose-200 via-pink-100 to-violet-100 p-6 shadow-sm">
          <p className="section-label">مدیریت فروشگاه</p>
          <h1 className="text-3xl font-bold text-pink-950">مدیریت محصولات</h1>
          <p className="mt-2 text-sm text-gray-600">مدیریت کاتالوگ، اطلاعات و تصاویر محصولات، قیمت‌گذاری و تخفیف‌ها</p>
        </header>
        <section className="grid gap-4 rounded-2xl border border-pink-200 bg-gradient-to-br from-pink-100/80 via-rose-100/80 to-violet-100/80 p-4 sm:grid-cols-2 xl:grid-cols-3">
          {available.map((item) => (
            <Link key={item.href} href={item.href} className="group rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-100 via-pink-100 to-fuchsia-100 p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-pink-400 hover:bg-gradient-to-br hover:from-rose-200 hover:to-fuchsia-200 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-pink-950">{item.title}</h2>
                <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-white/70 text-xl font-bold text-fuchsia-800 transition-colors group-hover:bg-pink-200">{item.icon}</span>
              </div>
              <p className="mt-3 text-sm leading-7 text-gray-600">{item.description}</p>
              <span className="mt-4 inline-flex text-sm font-bold text-pink-800">ورود به بخش <span className="mr-2 transition-transform group-hover:-translate-x-1">←</span></span>
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}
