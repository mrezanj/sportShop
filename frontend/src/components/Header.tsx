'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { fetchBrands, fetchProfile, type Brand, type Category } from '@/lib/api';

type OpenMenu = 'categories' | 'brands' | 'services' | 'management' | null;

type CategoryNode = Category & { children: CategoryNode[] };

function buildCategoryTree(categories: Category[]): CategoryNode[] {
  const nodes = new Map<number, CategoryNode>(
    categories.map((category) => [category.id, { ...category, children: [] }]),
  );
  const roots: CategoryNode[] = [];

  categories.forEach((category) => {
    const node = nodes.get(category.id);
    if (!node) return;
    const parent = category.parent ? nodes.get(category.parent) : undefined;

    if (parent && parent.id !== node.id) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  });

  return roots;
}

const futureServices = [
  { title: 'مشاوره رایگان ورزشی', description: 'ارتباط با کارشناسان تغذیه و ورزش' },
  { title: 'محاسبه‌گر کالری', description: 'محاسبه نیاز روزانه انرژی و کالری' },
  { title: 'باشگاه مشتریان', description: 'امتیاز خرید و مزایای اعضا' },
];

export default function Header({ categories }: { categories: Category[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isAllProductsActive = pathname === '/products' && !searchParams.has('category');
  const { totalItems } = useCart();
  const { user, token, loading, isAuthenticated, logout } = useAuth();
  const [profileName, setProfileName] = useState('');
  const [authHydrated, setAuthHydrated] = useState(false);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [openMobileSection, setOpenMobileSection] = useState<'brands' | 'categories' | 'services' | 'management' | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const headerRef = useRef<HTMLElement>(null);

  const categoryGroups = useMemo(() => buildCategoryTree(categories), [categories]);

  useEffect(() => {
    setAuthHydrated(true);
  }, []);

  useEffect(() => {
    let active = true;
    fetchBrands().then((items) => {
      if (active) setBrands(items);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!token) {
      setProfileName('');
      return;
    }

    let active = true;
    const loadProfileName = () => {
      fetchProfile(token)
        .then((profile) => {
          if (active) {
            setProfileName([profile.first_name, profile.last_name].filter(Boolean).join(' '));
          }
        })
        .catch(() => {
          if (active) setProfileName('');
        });
    };

    loadProfileName();
    window.addEventListener('profile-updated', loadProfileName);

    return () => {
      active = false;
      window.removeEventListener('profile-updated', loadProfileName);
    };
  }, [token]);

  useEffect(() => {
    setMenuOpen(false);
    setOpenMenu(null);
    setOpenMobileSection(null);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!openMenu) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  const toggleMenu = (menu: Exclude<OpenMenu, null>) => {
    setOpenMenu((current) => (current === menu ? null : menu));
  };

  const closeMenus = () => setOpenMenu(null);

  return (
    <>
      <header
        ref={headerRef}
        style={{ backgroundImage: "linear-gradient(118deg, rgba(235,112,157,0.32) 0%, transparent 42%, rgba(239,151,173,0.30) 72%, transparent 100%), linear-gradient(28deg, #B83270 0%, #D44785 42%, #E477A0 76%, #E9A995 100%)" }} className="site-header sticky top-0 z-40 shadow-[var(--shadow-header)] backdrop-blur-md"
      >
        {/* Main row: brand, working product search, and customer actions */}
        <div dir="ltr" className="container relative mx-auto flex min-h-[76px] items-center gap-3 px-3 py-2 pr-[220px] sm:px-4 sm:pr-[220px] lg:gap-4 2xl:gap-5 xl:pr-4">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="order-6 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-slate-800 transition-all duration-200 hover:bg-[#E88FB2] hover:text-pink-950 active:scale-95 max-xl:absolute max-xl:right-3 max-xl:top-1/2 max-xl:-translate-y-1/2 xl:hidden"
            aria-label="باز کردن منو"
            aria-expanded={menuOpen}
          >
            <MenuIcon />
          </button>

          <div dir="rtl" className="order-1 flex flex-shrink-0 items-center gap-1.5 sm:gap-2">
            {!authHydrated || loading ? (
              <span className="px-2 text-xs text-gray-400">...</span>
            ) : isAuthenticated && user ? (
              <div className="hidden items-center gap-1 rounded-xl border border-[#E8A6BF]/70 bg-[#FCE8EF]/85 p-1 shadow-sm sm:flex">
                <Link
                  href="/account"
                  className="inline-flex max-w-[150px] items-center gap-2 truncate rounded-lg px-2 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-[#EFA3C1] hover:text-pink-950"
                >
                  <span className="relative flex h-3 w-3 flex-shrink-0 items-center justify-center" aria-label="وضعیت آنلاین"><span className="absolute h-3 w-3 animate-ping rounded-full bg-emerald-400 opacity-50" /><span className="relative h-2.5 w-2.5 rounded-full border border-white bg-emerald-500 shadow-[0_0_0_2px_rgba(16,185,129,0.16)]" /></span>
                  <span className="truncate">{profileName || 'حساب کاربری'}</span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-lg px-2 py-2 text-xs text-gray-500 transition-colors hover:bg-red-50 hover:text-red-700"
                >
                  خروج
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={(event) => {
                  if (pathname === '/login') event.preventDefault();
                }}
                className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-[#F0AFC8] sm:inline-flex"
              >
                ورود / ثبت‌نام
              </Link>
            )}

            <Link
              href="/cart"
              className="relative inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-br from-pink-800 to-pink-900 px-3 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:h-11 sm:px-4"
              aria-label={'سبد خرید، ' + totalItems + ' کالا'}
            >
              <CartIcon />
              <span className="hidden text-sm font-bold sm:inline">سبد خرید</span>
              {totalItems > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#fffafc] bg-emerald-500 px-1 text-[10px] font-extrabold text-white shadow-md">
                  {totalItems.toLocaleString('fa-IR')}
                </span>
              )}
            </Link>
          </div>

          <form
            action="/products"
            method="get"
            role="search"
            dir="rtl" className="order-2 mx-auto hidden min-w-[220px] max-w-[360px] flex-1 md:block"
          >
            <label className="relative block">
              <span className="sr-only">جستجوی محصول، برند یا دسته‌بندی</span>
              <input
                type="text"
                name="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="جستجوی محصول، برند یا دسته‌بندی..."
                className="h-11 w-full rounded-xl border border-[#E9A5BE] bg-[#FFF0F3]/95 py-2 pr-11 pl-11 text-sm text-slate-800 outline-none transition placeholder:text-[#9F7182] focus:border-[#D85B8D] focus:bg-[#FFF7F2] focus:ring-2 focus:ring-[#EFA6C0]/45"
              />
              <button
                type="submit"
                aria-label="جستجو"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-pink-800 transition-colors hover:text-pink-950"
              >
                <SearchIcon />
              </button>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="پاک کردن عبارت جستجو"
                  className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-pink-600 transition-colors hover:bg-pink-100 hover:text-pink-900"
                >
                  <CloseIcon />
                </button>
              )}
            </label>
          </form>

          <nav dir="rtl" className="order-4 hidden flex-shrink-0 items-center gap-3 whitespace-nowrap text-[13px] font-medium xl:flex 2xl:gap-4">
            <NavLink href="/products" active={isAllProductsActive} compact>همه محصولات</NavLink>
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('brands')}
                aria-expanded={openMenu === 'brands'}
                aria-haspopup="true"
                className={
                  'nav-underline inline-flex h-10 items-center gap-1 rounded-lg px-2 transition-all duration-200 ' +
                  (openMenu === 'brands' || pathname.startsWith('/brands')
                    ? 'bg-gradient-to-br from-[#D95B91] to-[#E989A8] font-bold text-white shadow-[0_3px_10px_rgba(190,55,112,0.22)]'
                    : 'text-[#71364F] hover:bg-gradient-to-r hover:from-[#E9A0BA] hover:to-[#F3C1B9] hover:text-[#682442] hover:shadow-[0_3px_10px_rgba(190,55,112,0.14)]')
                }
              >
                برندها
                <ChevronIcon rotated={openMenu === 'brands'} />
              </button>
              {openMenu === 'brands' && (
                <div className="absolute right-0 top-full z-50 mt-2 max-h-[min(70vh,520px)] w-[min(320px,85vw)] overflow-y-auto rounded-2xl border border-pink-200 bg-gradient-to-br from-[#FFF5F8] via-[#FCE4EC] to-[#FAD1DF] p-3 text-right shadow-[0_18px_45px_rgba(131,24,67,0.16)] ring-1 ring-pink-100/70">
                  <div className="mb-2 flex items-center justify-between border-b border-pink-100 px-2 pb-3">
                    <p className="text-sm font-bold text-pink-950">برندهای فروشگاه</p>
                    <Link href="/products" onClick={closeMenus} className="text-xs font-semibold text-slate-700 hover:text-pink-950">همه محصولات</Link>
                  </div>
                  {brands.length > 0 ? (
                    <div className="grid grid-cols-2 gap-1">
                      {brands.map((brand) => (
                        <Link
                          key={brand.id}
                          href={'/brands/' + brand.slug}
                          onClick={closeMenus}
                          className="rounded-lg px-3 py-2 text-sm text-slate-700 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#EFA3C1] hover:text-pink-950 hover:shadow-sm"
                        >
                          {brand.name}
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="px-3 py-5 text-center text-xs text-gray-500">در حال حاضر برندی برای نمایش موجود نیست.</p>
                  )}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('categories')}
                aria-expanded={openMenu === 'categories'}
                aria-haspopup="true"
                className={
                  'nav-underline inline-flex h-10 items-center gap-1 rounded-lg px-2 transition-all duration-200 ' +
                  (openMenu === 'categories' || (pathname === '/products' && searchParams.has('category'))
                    ? 'bg-gradient-to-br from-[#D95B91] to-[#E989A8] font-bold text-white shadow-[0_3px_10px_rgba(190,55,112,0.22)]'
                    : 'text-[#71364F] hover:bg-gradient-to-r hover:from-[#E9A0BA] hover:to-[#F3C1B9] hover:text-[#682442] hover:shadow-[0_3px_10px_rgba(190,55,112,0.14)]')
                }
              >
                دسته‌بندی کالاها
                <ChevronIcon rotated={openMenu === 'categories'} />
              </button>

              {openMenu === 'categories' && (
                <div className="absolute right-0 top-full z-50 mt-2 w-[min(760px,85vw)] rounded-2xl border border-pink-200 bg-gradient-to-br from-[#FFF5F8] via-[#FCE4EC] to-[#FAD1DF] p-5 text-right shadow-[0_18px_45px_rgba(131,24,67,0.16)] ring-1 ring-pink-100/70">
                  <div className="mb-4 flex items-center justify-between border-b border-pink-100 pb-3">
                    <div>
                      <p className="font-bold text-pink-950">دسته‌بندی محصولات</p>
                      <p className="mt-1 text-xs text-gray-500">دسته موردنظر را انتخاب کنید</p>
                    </div>
                    <Link href="/products" onClick={closeMenus} className="text-xs font-bold text-slate-700 hover:text-pink-950">
                      مشاهده همه محصولات
                    </Link>
                  </div>
                  {categoryGroups.length > 0 ? (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-5 xl:grid-cols-3">
                      {categoryGroups.map((group) => (
                        <div key={group.id} className="min-w-0">
                          <DesktopCategoryBranch category={group} depth={0} onNavigate={closeMenus} />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="py-6 text-center text-sm text-gray-500">دسته‌بندی فعالی ثبت نشده است.</p>
                  )}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('services')}
                aria-expanded={openMenu === 'services'}
                aria-haspopup="true"
                className={
                  'nav-underline inline-flex h-10 items-center gap-1 rounded-lg px-2 transition-all duration-200 ' +
                  (openMenu === 'services'
                    ? 'bg-gradient-to-br from-[#D95B91] to-[#E989A8] font-bold text-white shadow-[0_3px_10px_rgba(190,55,112,0.22)]'
                    : 'text-[#71364F] hover:bg-gradient-to-r hover:from-[#E9A0BA] hover:to-[#F3C1B9] hover:text-[#682442] hover:shadow-[0_3px_10px_rgba(190,55,112,0.14)]')
                }
              >
                خدمات مادوان
                <ChevronIcon rotated={openMenu === 'services'} />
              </button>
              {openMenu === 'services' && (
                <div className="absolute right-0 top-full z-50 mt-2 w-[340px] rounded-2xl border border-pink-200 bg-gradient-to-br from-[#FFF5F8] via-[#FCE4EC] to-[#FAD1DF] p-3 text-right shadow-[0_18px_45px_rgba(131,24,67,0.16)] ring-1 ring-pink-100/70">
                  <p className="px-3 pb-2 pt-1 text-xs font-bold text-slate-800">امکانات در حال توسعه</p>
                  {futureServices.map((service) => (
                    <div key={service.title} className="group flex items-start justify-between gap-3 rounded-xl px-3 py-3 transition-all duration-200 hover:bg-[#EFA3C1] hover:shadow-sm">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{service.title}</p>
                        <p className="mt-1 text-xs text-gray-500">{service.description}</p>
                      </div>
                      <span className="mt-0.5 flex-shrink-0 rounded-full bg-pink-50 px-2 py-1 text-[10px] font-semibold text-pink-700">به‌زودی</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {authHydrated && !loading && (user?.can_manage_staff || user?.is_superuser || user?.is_employee) && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => toggleMenu('management')}
                  aria-expanded={openMenu === 'management'}
                  aria-haspopup="true"
                  className={"nav-underline inline-flex h-10 items-center gap-1 rounded-lg px-2 transition-all duration-200 " + (openMenu === 'management' || pathname.startsWith('/admin') ? "bg-gradient-to-br from-[#D95B91] to-[#E989A8] font-bold text-white shadow-[0_3px_10px_rgba(190,55,112,0.22)]" : "text-[#71364F] hover:bg-gradient-to-r hover:from-[#E9A0BA] hover:to-[#F3C1B9] hover:text-[#682442] hover:shadow-[0_3px_10px_rgba(190,55,112,0.14)]")}
                >
                  مدیریت
                  <ChevronIcon rotated={openMenu === 'management'} />
                </button>
                {openMenu === 'management' && (
                  <div className="absolute right-0 top-full z-50 mt-2 min-w-[210px] rounded-xl border border-pink-200 bg-[#FFF1F5] p-2 text-right shadow-xl">
                    {user?.can_manage_staff && (
                      <Link href="/admin/staff" onClick={closeMenus} className="block rounded-lg px-3 py-2 text-sm text-slate-700 transition-all duration-200 hover:translate-x-0.5 hover:bg-[#EFA3C1] hover:text-pink-950">مدیریت کارکنان</Link>
                    )}
                    {(user?.is_superuser || user?.permissions?.some((permission) => ['catalog.can_manage_catalog', 'catalog.can_manage_product_prices', 'catalog.can_manage_discounts'].includes(permission))) && (
                      <Link href="/admin/products" onClick={closeMenus} className="block rounded-lg px-3 py-2 text-sm text-slate-700 transition-all duration-200 hover:translate-x-0.5 hover:bg-[#EFA3C1] hover:text-pink-950">مدیریت محصولات</Link>
                    )}
                    {(user?.is_superuser || user?.is_employee) && (
                      <Link href="/admin/inventory" onClick={closeMenus} className="block rounded-lg px-3 py-2 text-sm text-slate-700 transition-all duration-200 hover:translate-x-0.5 hover:bg-[#EFA3C1] hover:text-pink-950">مدیریت انبار</Link>
                    )}
                  </div>
                )}
              </div>
            )}
          </nav>

          <Link href="/" className="order-5 group flex flex-shrink-0 items-center rounded-xl transition-transform duration-200 hover:scale-[1.04] hover:drop-shadow-[0_5px_8px_rgba(157,23,77,0.18)] active:scale-[0.98] max-xl:absolute max-xl:right-16 max-xl:left-auto max-xl:translate-x-0" aria-label="صفحه اصلی مادوان">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="مادوان | Madone"
              className="h-12 w-auto max-w-[150px] object-contain transition-transform duration-200 sm:h-14 sm:max-w-[178px]"
            />
          </Link>


        </div>


      </header>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 xl:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => setMenuOpen(false)}
            aria-label="بستن منو"
          />
          <aside className="absolute inset-y-0 right-0 flex w-[min(360px,88vw)] max-w-[88vw] flex-col bg-gradient-to-br from-[#F8DDE8] via-[#F0B6CC] to-[#D96B96] shadow-2xl">
            <div className="flex flex-shrink-0 items-center justify-between border-b border-[#D98BA9]/45 p-4">
              <Link href="/" onClick={() => setMenuOpen(false)} className="flex items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo.png" alt="مادوان" className="h-10 w-auto max-w-[130px] object-contain" />
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#71364F] transition-colors hover:bg-[#E9A0BA] hover:text-[#682442]"
                aria-label="بستن منو"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="border-b border-[#D98BA9]/45 p-3">
              <form action="/products" method="get" role="search" className="relative">
                <label className="sr-only" htmlFor="mobile-product-search">جستجوی محصولات</label>
                <input
                  id="mobile-product-search"
                  type="text"
                  name="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="جستجوی محصول..."
                  className="h-11 w-full rounded-xl border border-[#E9A5BE] bg-[#FFF0F3]/95 py-2 pr-11 pl-11 text-sm text-slate-800 outline-none focus:border-[#D85B8D] focus:bg-[#FFF7F2] focus:ring-2 focus:ring-[#EFA6C0]/45"
                />
                <button
                  type="submit"
                  aria-label="جستجو"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-pink-800 transition-colors hover:text-pink-950"
                >
                  <SearchIcon />
                </button>
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="پاک کردن عبارت جستجو"
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-pink-600 transition-colors hover:bg-pink-100 hover:text-pink-900"
                  >
                    <CloseIcon />
                  </button>
                )}
              </form>
            </div>

            <nav className="flex-1 space-y-2 overflow-y-auto p-3" aria-label="منوی اصلی موبایل">
              <MobileLink href="/" active={pathname === '/'} onClick={() => setMenuOpen(false)}>خانه</MobileLink>
              <MobileLink href="/products" active={pathname === '/products'} onClick={() => setMenuOpen(false)}>همه محصولات</MobileLink>

              <MobileAccordion title="برندها" open={openMobileSection === 'brands'} onToggle={() => setOpenMobileSection((current) => current === 'brands' ? null : 'brands')}>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100/80 p-2">
                  {brands.map((brand) => (
                    <MobileLink key={brand.id} href={'/brands/' + brand.slug} active={pathname === '/brands/' + brand.slug} onClick={() => setMenuOpen(false)} compact>{brand.name}</MobileLink>
                  ))}
                  {brands.length === 0 && <p className="col-span-2 px-3 py-3 text-xs text-gray-500">برندی برای نمایش موجود نیست.</p>}
                </div>
              </MobileAccordion>

              <MobileAccordion title="دسته‌بندی کالاها" open={openMobileSection === 'categories'} onToggle={() => setOpenMobileSection((current) => current === 'categories' ? null : 'categories')}>
                <div className="space-y-1 rounded-xl bg-slate-100/80 p-2">
                  {categoryGroups.map((group) => (
                    <MobileCategoryBranch key={group.id} category={group} depth={0} onNavigate={() => setMenuOpen(false)} />
                  ))}
                  {categoryGroups.length === 0 && <p className="px-3 py-3 text-xs text-gray-500">دسته‌بندی فعالی ثبت نشده است.</p>}
                </div>
              </MobileAccordion>

              <MobileAccordion title="خدمات مادوان" open={openMobileSection === 'services'} onToggle={() => setOpenMobileSection((current) => current === 'services' ? null : 'services')} badge="به‌زودی">
                <div className="space-y-1 rounded-xl bg-slate-100/80 p-2">
                  {futureServices.map((service) => (
                    <div key={service.title} className="flex items-start justify-between gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-[#EFA3C1]">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{service.title}</p>
                        <p className="mt-1 text-xs text-gray-500">{service.description}</p>
                      </div>
                      <span className="mt-0.5 flex-shrink-0 rounded-full bg-[#F8BBD0] px-2 py-1 text-[10px] font-semibold text-pink-900">به‌زودی</span>
                    </div>
                  ))}
                </div>
              </MobileAccordion>

              {authHydrated && !loading && (user?.can_manage_staff || user?.is_superuser || user?.is_employee) && (
                <MobileAccordion title="مدیریت" open={openMobileSection === 'management'} onToggle={() => setOpenMobileSection((current) => current === 'management' ? null : 'management')}>
                  <div className="space-y-1 rounded-xl bg-slate-100/80 p-2">
                    {user?.can_manage_staff && <MobileLink href="/admin/staff" active={pathname.startsWith('/admin/staff')} onClick={() => setMenuOpen(false)}>مدیریت کارکنان</MobileLink>}
                    {(user?.is_superuser || user?.permissions?.some((permission) => ['catalog.can_manage_catalog', 'catalog.can_manage_product_prices', 'catalog.can_manage_discounts'].includes(permission))) && <MobileLink href="/admin/products" active={pathname.startsWith('/admin/products') || pathname.startsWith('/admin/catalog') || pathname.startsWith('/admin/pricing') || pathname.startsWith('/admin/discounts')} onClick={() => setMenuOpen(false)}>مدیریت محصولات</MobileLink>}
                    {(user?.is_superuser || user?.is_employee) && <MobileLink href="/admin/inventory" active={pathname.startsWith('/admin/inventory')} onClick={() => setMenuOpen(false)}>مدیریت انبار</MobileLink>}
                  </div>
                </MobileAccordion>
              )}
            </nav>

            <div className="flex-shrink-0 border-t border-[#D98BA9]/45 p-4">
              {authHydrated && !loading && isAuthenticated && user ? (
                <div className="space-y-3">
                  <Link href="/account" onClick={() => setMenuOpen(false)} className="flex justify-center rounded-xl border border-[#E8A6BF]/70 bg-[#FCE8EF]/90 px-3 py-3 text-center text-sm font-bold text-[#71364F] shadow-sm transition-all hover:border-[#A92F68] hover:bg-gradient-to-r hover:from-[#B83270] hover:to-[#D85B91] hover:text-white hover:shadow-md">
                    {profileName || user.mobile}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      setMenuOpen(false);
                    }}
                    className="w-full rounded-xl border border-red-200 bg-white py-2.5 text-sm font-semibold text-red-600 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-red-300 hover:bg-red-600 hover:text-white hover:shadow-md active:translate-y-0"
                  >
                    خروج از حساب
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={(event) => {
                    setMenuOpen(false);
                    if (pathname === '/login') event.preventDefault();
                  }}
                  className="block rounded-lg bg-slate-800 py-3 text-center text-sm font-bold text-white transition-colors hover:bg-slate-700"
                >
                  ورود / ثبت‌نام
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

function DesktopCategoryBranch({
  category,
  depth,
  onNavigate,
}: {
  category: CategoryNode;
  depth: number;
  onNavigate: () => void;
}) {
  return (
    <div className={depth === 0 ? 'mb-2' : 'mr-2 border-r border-pink-100 pr-2'}>
      <Link
        href={'/products?category=' + category.slug}
        onClick={onNavigate}
        className={
          'block rounded-lg px-2 py-1.5 transition-colors ' +
          (depth === 0 ? 'hover:bg-[#EFA3C1] text-sm font-bold text-slate-800' : 'hover:bg-[#E88FB2] text-xs text-gray-600') + ' hover:text-pink-950'
        }
      >
        {category.name}
      </Link>
      {category.children.length > 0 && (
        <div className={depth === 0 ? 'mt-1 space-y-1' : 'mt-1 space-y-1'}>
          {category.children.map((child) => (
            <DesktopCategoryBranch
              key={child.id}
              category={child}
              depth={depth + 1}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function MobileCategoryBranch({
  category,
  depth,
  onNavigate,
}: {
  category: CategoryNode;
  depth: number;
  onNavigate: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasChildren = category.children.length > 0;

  return (
    <div className={depth > 0 ? 'mr-3 border-r border-slate-300 pr-2' : ''}>
      <div className="flex items-center gap-1">
        <Link
          href={'/products?category=' + category.slug}
          onClick={onNavigate}
          className={'min-w-0 flex-1 rounded-lg px-3 py-2.5 text-sm transition-all duration-200 ' + (depth === 0 ? 'hover:bg-[#EFA3C1] font-bold text-slate-800' : 'hover:bg-[#E88FB2] text-slate-700') + ' hover:text-pink-950'}
        >
          {category.name}
        </Link>
        {hasChildren && (
          <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded} aria-label={'نمایش زیرمجموعه‌های ' + category.name} className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-slate-700 transition-all hover:bg-[#E88FB2] hover:text-pink-950">
            <ChevronIcon rotated={expanded} />
          </button>
        )}
      </div>
      {hasChildren && expanded && (
        <div className="mt-1 space-y-1">
          {category.children.map((child) => (
            <MobileCategoryBranch key={child.id} category={child} depth={depth + 1} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </div>
  );
}

function NavLink({
  href,
  active,
  children,
  compact = false,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      className={
        'nav-underline inline-flex h-10 items-center rounded-lg transition-all duration-200 ' + (compact ? 'px-2' : 'px-3') + ' ' +
        (active ? 'bg-gradient-to-br from-[#D95B91] to-[#E989A8] font-bold text-white shadow-[0_3px_10px_rgba(190,55,112,0.22)]' : 'text-[#71364F] hover:bg-gradient-to-r hover:from-[#E9A0BA] hover:to-[#F3C1B9] hover:text-[#682442] hover:shadow-[0_3px_10px_rgba(190,55,112,0.14)]')
      }
    >
      {children}
    </Link>
  );
}

function MobileLink({
  href,
  active,
  children,
  onClick,
  strong = false,
  compact = false,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
  strong?: boolean;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={
        'block rounded-xl border px-3 transition-all duration-200 ' +
        (compact ? 'py-2 text-xs' : 'py-3 text-sm') +
        (strong ? ' font-bold' : ' font-medium') +
        (active
          ? ' border-[#f06292] bg-[#F8BBD0] text-pink-950 shadow-sm'
          : ' border-transparent text-slate-700 hover:-translate-y-0.5 hover:border-pink-100 hover:bg-[#EFA3C1] hover:text-pink-950 hover:shadow-sm')
      }
    >
      {children}
    </Link>
  );
}

function MobileAccordion({
  title,
  open,
  onToggle,
  children,
  badge,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  badge?: string;
}) {
  return (
    <section className={'overflow-hidden rounded-xl border transition-all duration-200 ' + (open ? 'border-[#f06292] bg-[#F8BBD0] shadow-sm' : 'border-slate-200 bg-white hover:border-[#f06292] hover:shadow-sm')}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-3 py-3 text-right transition-colors hover:bg-[#EFA3C1]">
        <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
          {title}
          {badge && <span className="rounded-full bg-pink-100 px-2 py-0.5 text-[10px] font-semibold text-pink-700">{badge}</span>}
        </span>
        <ChevronIcon rotated={open} />
      </button>
      {open && <div className="border-t border-slate-200 p-2.5">{children}</div>}
    </section>
  );
}

function ChevronIcon({ rotated }: { rotated: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={'transition-transform ' + (rotated ? 'rotate-180' : '')}
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M3 6h18M3 12h18M3 18h18" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="21" r="1" />
      <circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </svg>
  );
}
