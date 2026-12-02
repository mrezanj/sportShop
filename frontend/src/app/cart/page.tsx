'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';

const VAT_RATE = 0.10;
const FREE_SHIPPING_THRESHOLD = 4_000_000;

export default function CartPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { items, totalItems, totalPrice, totalDiscount, updateQuantity, removeItem, clearCart, loading, refreshCart } =
    useCart();

  const [actionError, setActionError] = useState<string | null>(null);

  // Re-fetch server cart and live available stock whenever the cart page opens.
  useEffect(() => {
    void refreshCart().catch((error) => {
      setActionError(error instanceof Error ? error.message : 'به‌روزرسانی سبد خرید انجام نشد.');
    });
  }, [refreshCart]);
  const runCartAction = async (action: () => Promise<void>) => {
    setActionError(null);
    try { await action(); }
    catch (error) { setActionError(error instanceof Error ? error.message : 'به‌روزرسانی سبد خرید انجام نشد.'); }
  };

  const vat = Math.round(totalPrice * VAT_RATE);
  const initialTotal = totalPrice + vat;

  const handleCheckout = () => {
    if (!isAuthenticated) {
      router.push('/login?returnTo=/checkout');
      return;
    }
    router.push('/checkout');
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-gray-500" dir="rtl">در حال دریافت سبد خرید...</div>;
  }

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-page" dir="rtl">
        <div className="container mx-auto px-4 py-16 text-center">
          <div className="text-6xl mb-4">🛒</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            سبد خرید شما خالی است
          </h1>
          <p className="text-gray-600 mb-6">
            هنوز محصولی به سبد اضافه نکرده‌اید.
          </p>
          <Link
            href="/products"
            className="inline-block bg-pink-800 hover:bg-pink-900 text-white px-6 py-3 rounded-lg transition-colors"
          >
            مشاهده محصولات
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-page" dir="rtl">
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-pink-900">
            سبد خرید ({totalItems.toLocaleString('fa-IR')} کالا)
          </h1>
          <button
            onClick={() => void runCartAction(clearCart)}
            className="text-sm text-red-600 hover:text-red-800"
          >
            خالی کردن سبد
          </button>
        </div>

        {actionError && <p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</p>}

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-3">
            {items.map((item) => (
              <div
                key={item.variantId}
                className="border border-[#d8c9eb] rounded-2xl p-4 flex gap-4 bg-[#f0eafa] shadow-[0_6px_20px_rgba(88,62,125,0.10)] transition-all hover:bg-[#e9def6] hover:border-[#bca5dc]"
              >
                <div className="w-24 h-24 bg-white border border-rose-100 rounded-xl overflow-hidden flex-shrink-0">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-pink-300 text-xs">
                      بدون عکس
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <Link
                    href={`/products/${item.productSlug}`}
                    className="font-semibold text-gray-900 hover:text-pink-800 line-clamp-2"
                  >
                    {item.productName}
                  </Link>
                  <p className="text-xs text-pink-600 mt-1">
                    {item.brandName}
                  </p>
                  {item.variantLabel && item.variantLabel !== 'پیش فرض' && (
                    <p className="text-xs text-gray-600 mt-1">
                      {item.variantLabel}
                    </p>
                  )}

                  <p className={`text-xs mt-1 ${item.quantity > item.stock ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                    {item.stock === 0
                      ? 'موجودی قابل سفارش این کالا کافی نیست. موجودی قابل خرید: ۰ عدد. لطفاً کالا را از سبد خرید حذف کنید یا پس از تأمین موجودی دوباره اقدام کنید.'
                      : item.quantity > item.stock
                        ? `موجودی قابل سفارش این کالا کافی نیست. موجودی قابل خرید: ${item.stock.toLocaleString('fa-IR')} عدد؛ لطفاً تعداد را کاهش دهید.`
                        : `موجودی قابل خرید: ${item.stock.toLocaleString('fa-IR')} عدد`}
                  </p>

                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center border border-gray-200 rounded-lg bg-white">
                      <button
                        onClick={() =>
                          void runCartAction(() => updateQuantity(item.variantId, item.quantity - 1))
                        }
                        className="w-8 h-8 hover:bg-gray-50 text-lg text-gray-800"
                      >
                        −
                      </button>
                      <span className="w-10 text-center text-sm font-medium text-gray-900">
                        {item.quantity.toLocaleString('fa-IR')}
                      </span>
                      <button
                        onClick={() =>
                          void runCartAction(() => updateQuantity(item.variantId, item.quantity + 1))
                        }
                        disabled={item.quantity >= item.stock}
                        className="w-8 h-8 hover:bg-gray-50 text-lg text-gray-800 disabled:text-gray-300"
                      >
                        +
                      </button>
                    </div>

                    <div className="text-left">
                      {item.discountAmount > 0 && (
                        <>
                          <p className="text-xs text-gray-500 line-through">
                            {(item.price * item.quantity).toLocaleString('fa-IR')} تومان
                          </p>
                          <p className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold text-white ${
                            item.discountKind === 'percent'
                              ? 'bg-rose-600'
                              : item.discountKind === 'fixed'
                                ? 'bg-blue-700'
                                : 'bg-amber-600'
                          }`}>
                            تخفیف {item.discountAmount.toLocaleString('fa-IR')} تومان
                          </p>
                        </>
                      )}
                      <p className="font-bold text-pink-900">
                        {item.discountedSubtotal.toLocaleString('fa-IR')} تومان
                      </p>
                      <button
                        onClick={() => void runCartAction(() => removeItem(item.variantId))}
                        className="text-xs text-red-500 hover:text-red-700 mt-1"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="bg-[#fff0f6] border border-pink-200 rounded-2xl p-6 h-fit sticky top-24 shadow-[0_6px_20px_rgba(131,24,67,0.06)]">
            <h2 className="font-bold text-pink-900 mb-4">خلاصه سفارش</h2>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-gray-700">جمع کالاها</span>
                <span className="font-semibold text-gray-900">
                  {totalPrice.toLocaleString('fa-IR')} تومان
                </span>
              </div>

              {totalDiscount > 0 && (
                <div className="flex justify-between items-center text-rose-700">
                  <span>مجموع تخفیف‌ها</span>
                  <span className="font-semibold">− {totalDiscount.toLocaleString('fa-IR')} تومان</span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span className="text-gray-700">مالیات (۱۰٪)</span>
                <span className="font-semibold text-gray-900">
                  {vat.toLocaleString('fa-IR')} تومان
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-gray-700">هزینه ارسال</span>
                <span className="font-semibold text-gray-500 text-xs">
                  در مرحله پرداخت
                </span>
              </div>

              <div className="border-t-2 border-rose-200 pt-3 flex justify-between items-center">
                <span className="font-bold text-gray-900">
                  مبلغ نهایی (بدون ارسال)
                </span>
                <span className="font-bold text-pink-900 text-lg">
                  {initialTotal.toLocaleString('fa-IR')} تومان
                </span>
              </div>

              {!isAuthenticated && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
                  مبلغ تخفیف‌های اختصاصی و خودکار پس از ورود به حساب و بررسی سبد خرید محاسبه می‌شود.
                </p>
              )}

              <p className="text-xs text-gray-700 bg-white border border-pink-200 rounded-lg p-2 mt-2">
                💡 هزینه ارسال در مرحله پرداخت بر اساس استان و روش انتخابی شما
                محاسبه و به مبلغ بالا اضافه می‌شود.
              </p>

              {totalPrice >= FREE_SHIPPING_THRESHOLD && (
                <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg p-2">
                  🎉 خرید شما مشمول ارسال رایگان است.
                </p>
              )}
            </div>

            <button
              onClick={handleCheckout}
              className="w-full mt-6 bg-pink-800 hover:bg-pink-900 text-white font-semibold py-3 rounded-lg transition-colors"
            >
              ادامه فرآیند خرید
            </button>

            {!isAuthenticated && (
              <p className="text-xs text-gray-600 text-center mt-3">
                برای تکمیل خرید باید وارد شوید.
              </p>
            )}

            <Link
              href="/products"
              className="block text-center text-sm text-pink-800 hover:text-pink-900 mt-3 font-medium"
            >
              ادامه خرید
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}