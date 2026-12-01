'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { cancelOrder } from '@/lib/api';

function FailedContent() {
  const searchParams = useSearchParams();
  const orderNumber = searchParams.get('order') || '';
  const router = useRouter();
  const { token } = useAuth();
  const { refreshCart } = useCart();
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCancelOrder = async () => {
    if (!token || !orderNumber) return;
    if (!window.confirm('با لغو سفارش، رزرو موجودی آزاد می‌شود. آیا مطمئن هستید؟')) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelOrder(orderNumber, token);
      await refreshCart();
      router.replace('/cart');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'لغو سفارش انجام نشد.');
      setCancelling(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4 py-12" dir="rtl">
      <div className="w-full max-w-lg text-center">
        <div className="text-7xl mb-6">❌</div>
        <h1 className="text-2xl font-bold text-red-700 mb-3">
          پرداخت انجام نشد
        </h1>
        <p className="text-gray-600 mb-6">
          پرداخت شما لغو شد یا ناموفق بود. سفارش شما همچنان در وضعیت
          «در انتظار پرداخت» باقی مانده است. می‌توانید دوباره تلاش کنید یا سفارش را لغو کنید.
        </p>

        {orderNumber && (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6">
            <p className="text-sm text-gray-700 mb-1">شماره سفارش</p>
            <p className="text-lg font-bold text-gray-900" dir="ltr">
              {orderNumber}
            </p>
          </div>
        )}

        {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

        <div className="space-y-3">
          {orderNumber && (
            <Link
              href={`/checkout/payment?order=${orderNumber}`}
              className="block bg-pink-800 hover:bg-pink-900 text-white font-semibold py-3 rounded-lg transition-colors"
            >
              تلاش مجدد برای پرداخت
            </Link>
          )}
          {orderNumber && (
            <button
              type="button"
              onClick={handleCancelOrder}
              disabled={cancelling}
              className="block w-full border border-pink-300 text-pink-800 hover:bg-pink-50 disabled:opacity-50 font-medium py-3 rounded-lg transition-colors"
            >
              {cancelling ? 'در حال لغو سفارش...' : 'لغو سفارش و بازگشت به سبد خرید'}
            </button>
          )}
          <Link
            href="/account"
            className="block text-sm text-pink-800 hover:text-pink-900 font-medium"
          >
            مشاهده سفارش‌های من
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function FailedPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-gray-500">
          در حال بارگذاری...
        </div>
      }
    >
      <FailedContent />
    </Suspense>
  );
}