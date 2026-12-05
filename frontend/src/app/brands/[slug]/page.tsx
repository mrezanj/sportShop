export const instant = false;

import { formatMoney } from '@/lib/format';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchBrandBySlug, fetchProducts } from '@/lib/api';

export default async function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let brand;
  try { brand = await fetchBrandBySlug(slug); } catch { notFound(); }
  const products = await fetchProducts({ brand: slug });
  return (
    <main className="min-h-screen bg-page" dir="rtl">
      <header className="relative isolate overflow-hidden border-b border-[#B94F85] bg-gradient-to-bl from-[#A83E78] via-[#D65F91] to-[#F3A17F]">
        <div className="pointer-events-none absolute -right-24 -top-36 h-80 w-80 rounded-full bg-[#FFC0CB]/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-80 w-80 rounded-full bg-[#F9C784]/30 blur-3xl" />
        <div className="relative container mx-auto px-4 py-12">
          <h1 className="text-3xl font-extrabold text-white drop-shadow-sm">{brand.name}</h1>
          {brand.description && <p className="mt-3 max-w-3xl leading-8 text-white/90 whitespace-pre-line">{brand.description}</p>}
          <p className="mt-4 text-sm font-medium text-white/85">{products.count.toLocaleString('fa-IR')} محصول</p>
        </div>
      </header>
      <section className="container mx-auto px-4 py-10">
        {products.results.length === 0 ? <p className="rounded-xl border border-pink-100 bg-white p-8 text-center text-gray-600">در حال حاضر محصول فعالی برای این برند ثبت نشده است.</p> : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {products.results.map((product) => (
              <Link key={product.id} href={`/products/${product.slug}`} className="overflow-hidden rounded-xl border border-pink-200 bg-white shadow-[0_3px_12px_rgba(157,23,77,0.09)] ring-1 ring-pink-100/80 transition-all duration-200 hover:-translate-y-1 hover:border-pink-300 hover:shadow-[0_10px_24px_rgba(157,23,77,0.16)]">
                <div className="relative aspect-square bg-pink-50">
                  {product.min_discount_amount > 0 && (
                    <span className={`absolute right-2 top-2 z-10 rounded-full px-2.5 py-1 text-[10px] font-bold text-white shadow ${product.min_discount_kind === 'percent' ? 'bg-rose-600' : product.min_discount_kind === 'fixed' ? 'bg-blue-700' : 'bg-amber-600'}`}>
                      {product.min_discount_kind === 'percent'
                        ? `${product.min_discount_percent.toLocaleString('fa-IR')}٪ تخفیف`
                        : `${formatMoney(product.min_discount_amount)} تومان تخفیف`}
                    </span>
                  )}
                  {product.primary_image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.primary_image} alt={product.name_fa} className="h-full w-full object-cover" />
                  ) : <div className="flex h-full items-center justify-center text-sm text-pink-300">بدون عکس</div>}
                </div>
                <div className="p-3"><h2 className="line-clamp-2 text-sm font-semibold text-gray-900">{product.name_fa}</h2>
                  {product.min_price !== null ? (
                    <div className="mt-2">
                      {product.min_discount_amount > 0 && product.min_original_price !== null && (
                        <p className="text-xs text-gray-500 line-through">{formatMoney(product.min_original_price)} تومان</p>
                      )}
                      <p className="font-bold text-pink-900">{formatMoney(product.min_price)} تومان</p>
                    </div>
                  ) : <p className="mt-2 text-sm text-gray-400">به زودی</p>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
