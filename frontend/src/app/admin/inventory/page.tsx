'use client';

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { formatNumber, formatMoney } from '@/lib/format';
import {
  addInventoryDocumentItem,
  approveInventoryDocument,
  createInventoryDocument,
  fetchInventoryDocumentDetail,
  fetchInventoryDocumentHistory,
  fetchInventoryDocumentProducts,
  fetchInventoryDocuments,
  fetchInventoryLowStock,
  fetchInventorySummary,
  fetchInventoryThresholds,
  rejectInventoryDocument,
  removeInventoryDocumentItem,
  reviewInventoryDocument,
  submitInventoryDocument,
  updateInventoryThreshold,
  type InventoryDocumentDetail,
  type InventoryDocumentLog,
  type InventoryDocumentProductOption,
  type InventoryDocumentRow,
  type InventoryStockRow,
  type InventorySummary,
} from '@/lib/api';

const STATUS_LABELS: Record<string, string> = {
  draft: 'پیش‌نویس',
  pending_review: 'در انتظار بررسی حسابدار',
  pending_approval: 'در انتظار تأیید مدیریتی',
  approved: 'تأییدشده',
  rejected: 'ردشده؛ نیازمند اصلاح و ارسال مجدد',
  cancelled: 'لغوشده',
};
const TYPE_DESCRIPTIONS: Record<string, string> = {
  inbound: 'ثبت موجودی کالایی که از قبل در کاتالوگ سایت تعریف شده و اکنون در انبار وجود دارد؛ این اقدام محصول جدیدی ایجاد نمی‌کند.',
  outbound: 'ثبت خروج فیزیکی کالا یا فروش خارج از سفارش‌های آنلاین. سند فروش سفارش آنلاین پس از پرداخت به‌صورت خودکار ایجاد می‌شود؛ انباردار آن را ارسال می‌کند و موجودی فقط پس از تأیید نهایی مدیریتی کاهش می‌یابد. حسابدار به سند دسترسی مشاهده و تطبیق مالی دارد، اما تأیید او پیش‌شرط خروج فروش آنلاین نیست.',
  purchase: 'ثبت خرید کالا از تأمین‌کننده؛ موجودی پس از تأیید افزایش می‌یابد و بهای خرید هر واحد برای هر ردیف الزامی است.',
  return: 'ثبت کالایی که مشتری خریداری کرده و بازگردانده است؛ کالای برگشتی طبق روال مرجوعی در وضعیت قرنطینه نگهداری می‌شود.',
  waste: 'خارج‌کردن کالای آسیب‌دیده، منقضی یا غیرقابل‌فروش از موجودی قابل فروش؛ سابقه ضایعات در گردش انبار حفظ می‌شود.',
  adjustment: 'اصلاح اختلاف موجودی واقعی شمارش‌شده با موجودی سیستم، بدون ثبت خرید یا فروش. هر ردیف می‌تواند افزایشی یا کاهشی باشد.',
};

const TYPE_LABELS: Record<string, string> = {
  inbound: 'ورود کالا', outbound: 'خروج کالا', purchase: 'خرید',
  return: 'مرجوعی', waste: 'ضایعات', adjustment: 'اصلاح موجودی',
};
const ACTION_LABELS: Record<string, string> = {
  created: 'ایجاد سند', submitted: 'ارسال به مرحله بعد', reviewed: 'بررسی حسابدار',
  approved: 'تأیید نهایی', rejected: 'رد سند', cancelled: 'لغو سند',
};
const INVENTORY_TEXT_LABELS: Record<string, string> = {
  'Online order sale': 'فروش آنلاین سفارش',
  'Automatically generated after successful payment.': 'ایجاد خودکار پس از پرداخت موفق سفارش.',
  'Online sale document created automatically.': 'سند فروش آنلاین به‌صورت خودکار ایجاد شد.',
  'Online sale document approved automatically.': 'سند فروش آنلاین به‌صورت خودکار تأیید شد.',
};
const displayInventoryText = (value: string | null | undefined) => {
  const text = value?.trim() ?? '';
  return INVENTORY_TEXT_LABELS[text] ?? text;
};
const displayActorType = (value: string) => value === 'system' ? 'سیستم' : value === 'user' ? 'کاربر' : value;

const number = formatNumber;
const date = (value: string) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(value));
const dateOnly = (value: string | null | undefined) => {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const parsed = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
    : new Date(value);
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(parsed);
};

const normalizeDigits = (value: string) => value
  .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

const jalaliDateToIso = (value: string): string | null => {
  const normalized = normalizeDigits(value.trim()).replace(/-/g, '/');
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (!match) return null;

  const [year, month, day] = match.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;

  const formatter = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC',
  });
  const getJalaliParts = (date: Date) => {
    const parts = Object.fromEntries(
      formatter.formatToParts(date).map(part => [part.type, part.value]),
    );
    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
    };
  };
  const findYearStart = (jalaliYear: number): Date | null => {
    const approximate = Date.UTC(jalaliYear + 621, 2, 19);
    for (let offset = -2; offset <= 3; offset += 1) {
      const candidate = new Date(approximate + offset * 86400000);
      const parts = getJalaliParts(candidate);
      if (parts.year === jalaliYear && parts.month === 1 && parts.day === 1) {
        return candidate;
      }
    }
    return null;
  };

  const yearStart = findYearStart(year);
  const nextYearStart = findYearStart(year + 1);
  if (!yearStart || !nextYearStart) return null;

  const yearLength = Math.round((nextYearStart.getTime() - yearStart.getTime()) / 86400000);
  const monthLength = month <= 6 ? 31 : month <= 11 ? 30 : yearLength - 336;
  if (day > monthLength) return null;

  const daysBeforeMonth = month <= 6
    ? (month - 1) * 31
    : 186 + (month - 7) * 30;
  const result = new Date(yearStart.getTime() + (daysBeforeMonth + day - 1) * 86400000);
  const parts = getJalaliParts(result);
  if (parts.year !== year || parts.month !== month || parts.day !== day) return null;

  return result.toISOString().slice(0, 10);
};

const isoToJalaliDate = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}/${values.month}/${values.day}`;
};
const inputClass = 'w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 outline-none focus:border-pink-600 focus:ring-2 focus:ring-pink-100';
type SortDirection = 'asc' | 'desc' | null;
type SortState = { key: string; direction: SortDirection };

function cycleSort<T extends string>(current: { key: T; direction: SortDirection }, key: T) {
  if (current.key !== key) return { key, direction: 'asc' as const };
  if (current.direction === null) return { key, direction: 'asc' as const };
  if (current.direction === 'asc') return { key, direction: 'desc' as const };
  return { key, direction: null };
}

function sortRows<T>(rows: T[], sort: SortState, getValue: (row: T, key: string) => string | number) {
  if (!sort.direction) return rows;
  return rows
    .map((row, index) => ({ row, index, value: getValue(row, sort.key) }))
    .sort((a, b) => {
      const result = typeof a.value === 'string' && typeof b.value === 'string'
        ? a.value.localeCompare(b.value, 'fa')
        : Number(a.value) - Number(b.value);
      return (sort.direction === 'asc' ? result : -result) || a.index - b.index;
    })
    .map(item => item.row);
}

function SortButton({ label, active, direction, onClick }: {
  label: string;
  active: boolean;
  direction: SortDirection;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 rounded-md px-1 py-1 text-inherit transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500" aria-label={`مرتب‌سازی بر اساس ${label}`}>
      <span>{label}</span>
      <span aria-hidden="true" className={`text-xs ${active && direction ? 'font-extrabold opacity-100' : 'opacity-45'}`}>{!active || !direction ? '↕' : direction === 'asc' ? '↑' : '↓'}</span>
    </button>
  );
}


export default function InventoryDashboardPage() {
  const { token, user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [lowStock, setLowStock] = useState<InventoryStockRow[]>([]);
  const [thresholds, setThresholds] = useState<InventoryStockRow[]>([]);
  const [documentProducts, setDocumentProducts] = useState<InventoryDocumentProductOption[]>([]);
  const [documents, setDocuments] = useState<InventoryDocumentRow[]>([]);
  const [docCount, setDocCount] = useState(0);
  const [page, setPage] = useState(1);
  const [documentSort, setDocumentSort] = useState<{ key: 'created_at' | 'item_count'; direction: SortDirection }>({ key: 'created_at', direction: null });
  const [thresholdSort, setThresholdSort] = useState<{ key: 'reserved' | 'available' | 'minimum_quantity'; direction: SortDirection }>({ key: 'reserved', direction: null });
  const [lowStockSort, setLowStockSort] = useState<{ key: 'sku' | 'physical' | 'reserved' | 'available' | 'minimum_quantity'; direction: SortDirection }>({ key: 'available', direction: null });
  const [showAllLowStock, setShowAllLowStock] = useState(false);
  const [showAllThresholds, setShowAllThresholds] = useState(false);
  const [showAllDocuments, setShowAllDocuments] = useState(false);
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<InventoryDocumentDetail | null>(null);
  const [history, setHistory] = useState<InventoryDocumentLog[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [thresholdDrafts, setThresholdDrafts] = useState<Record<number, string>>({});
  const [savingThreshold, setSavingThreshold] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [docForm, setDocForm] = useState({
    document_number: '', document_type: 'inbound', reference: '', reason: '', notes: '',
  });
  const [itemForm, setItemForm] = useState({
    variant: '', quantity: '1', direction: 'inbound', new_batch_number: '',
    new_batch_expiration_date: '', unit_cost: '', reason: '',
  });
  const [itemProductQuery, setItemProductQuery] = useState('');
  const [workflowNote, setWorkflowNote] = useState('');
  const [expirationDateInput, setExpirationDateInput] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const summaryData = await fetchInventorySummary(token);
      const [lowData, thresholdData, productOptions] = await Promise.all([
        summaryData.can_view_reports
          ? fetchInventoryLowStock(token)
          : Promise.resolve({ results: [] as InventoryStockRow[] }),
        summaryData.can_manage_threshold
          ? fetchInventoryThresholds(token)
          : Promise.resolve([] as InventoryStockRow[]),
        summaryData.can_create_document
          ? fetchInventoryDocumentProducts(token)
          : Promise.resolve([] as InventoryDocumentProductOption[]),
      ]);
      const canViewDocuments = summaryData.can_create_document ||
        summaryData.can_review_document || summaryData.can_approve_document ||
        summaryData.can_view_reports;
      const docsData = canViewDocuments
        ? await fetchInventoryDocuments(token, { page, status, type, search })
        : { results: [], count: 0 };
      setSummary(summaryData);
      setLowStock(lowData.results);
      setThresholds(thresholdData);
      setDocumentProducts(productOptions);
      setDocuments(docsData.results);
      setDocCount(docsData.count);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات داشبورد.', 'error');
    } finally {
      setLoading(false);
    }
  }, [token, page, status, type, search, showToast]);

  useEffect(() => {
    if (token) void loadDashboard();
  }, [token, loadDashboard]);

  const openDocument = async (id: number) => {
    if (!token) return;
    setDetailLoading(true);
    setSelected(null);
    setHistory([]);
    setWorkflowNote('');
    try {
      const [detail, events] = await Promise.all([
        fetchInventoryDocumentDetail(token, id),
        fetchInventoryDocumentHistory(token, id),
      ]);
      setSelected(detail);
      setHistory(events);
      setItemForm({
        variant: '', quantity: '1',
        direction: ['outbound', 'waste'].includes(detail.document_type) ? 'outbound' : 'inbound',
        new_batch_number: '', new_batch_expiration_date: '', unit_cost: '', reason: '',
      });
      setItemProductQuery('');
      setExpirationDateInput('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در دریافت جزئیات سند.', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshSelected = async () => {
    if (!selected) return;
    await openDocument(selected.id);
    await loadDashboard();
  };

  const saveAllThresholds = async () => {
    if (!token || savingThreshold !== null) return;
    const changes = thresholds.map(row => {
      const raw = thresholdDrafts[row.variant_id] ?? String(row.minimum_quantity);
      return { row, value: Number(raw), raw };
    }).filter(({ row, raw }) => raw !== String(row.minimum_quantity));
    if (!changes.length) {
      showToast('تغییری برای ذخیره وجود ندارد.', 'info');
      return;
    }
    const invalid = changes.find(({ value, raw }) => !raw.trim() || !Number.isInteger(value) || value < 0);
    if (invalid) {
      showToast(`حداقل موجودی ${invalid.row.sku} باید عدد صحیح و غیرمنفی باشد.`, 'error');
      return;
    }
    setSavingThreshold(-1);
    try {
      const results = await Promise.allSettled(changes.map(({ row, value }) =>
        updateInventoryThreshold(token, row.variant_id, value)
      ));
      const succeeded = results.filter(result => result.status === 'fulfilled').length;
      setThresholdDrafts(prev => {
        const next = { ...prev };
        changes.forEach(({ row, value }, index) => {
          if (results[index].status === 'fulfilled') next[row.variant_id] = String(value);
        });
        return next;
      });
      await loadDashboard();
      const failed = changes.length - succeeded;
      if (failed) showToast(`${number(succeeded)} مورد ذخیره شد؛ ${number(failed)} مورد ناموفق بود. موارد ناموفق را بررسی و دوباره تلاش کنید.`, 'error');
      else showToast(`حداقل موجودی ${number(succeeded)} SKU با موفقیت ذخیره شد.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ذخیره حداقل موجودی انجام نشد.', 'error');
    } finally {
      setSavingThreshold(null);
    }
  };

  const createDocument = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setSaving(true);
    
    try {
      const result = await createInventoryDocument(token, docForm);
      setCreating(false);
      setDocForm({ document_number: '', document_type: 'inbound', reference: '', reason: '', notes: '' });
      await loadDashboard();
      await openDocument(result.id);
      showToast('سند پیش‌نویس ایجاد شد. اکنون اقلام آن را ثبت کنید.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ایجاد سند انجام نشد.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const addItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !selected) return;

    const quantity = Number(itemForm.quantity);
    const variant = Number(itemForm.variant);
    if (!Number.isInteger(quantity) || quantity <= 0 || !variant) {
      showToast('SKU و تعداد معتبر را انتخاب کنید.', 'error');
      return;
    }
    const inbound = itemForm.direction === 'inbound';
    if (isPurchase && (!itemForm.unit_cost.trim() || !Number.isFinite(Number(itemForm.unit_cost)) || Number(itemForm.unit_cost) <= 0)) {
      showToast('برای هر ردیف سند خرید، بهای واحد معتبر و بزرگ‌تر از صفر الزامی است.', 'error');
      return;
    }
    if (inbound && expirationDateInput.trim() && !itemForm.new_batch_expiration_date) {
      showToast('تاریخ انقضا معتبر نیست. لطفاً تاریخ شمسی را به‌صورت سال/ماه/روز وارد کنید و روز ماه را بررسی کنید.', 'error');
      return;
    }
    setSaving(true);
    
    try {
      await addInventoryDocumentItem(token, selected.id, {
        variant,
        quantity,
        direction: itemForm.direction as 'inbound' | 'outbound',
        ...(inbound ? {
          new_batch_number: itemForm.new_batch_number.trim(),
          new_batch_expiration_date: itemForm.new_batch_expiration_date || null,
        } : {}),
        unit_cost: itemForm.unit_cost ? Number(itemForm.unit_cost) : null,
        reason: itemForm.reason,
      });
      setItemForm(prev => ({
        ...prev, variant: '', quantity: '1', new_batch_number: '',
        new_batch_expiration_date: '', unit_cost: '', reason: '',
      }));
      setItemProductQuery('');
      setExpirationDateInput('');
        await refreshSelected();
      showToast('ردیف به پیش‌نویس اضافه شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ثبت ردیف انجام نشد.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeItem = async (itemId: number) => {
    if (!token || !selected) return;
    setSaving(true);
    
    try {
      await removeInventoryDocumentItem(token, selected.id, itemId);
      await refreshSelected();
      showToast('ردیف از پیش‌نویس حذف شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'حذف ردیف انجام نشد.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const runWorkflow = async (action: 'submit' | 'review' | 'approve' | 'reject') => {
    if (!token || !selected) return;
    if (action === 'reject' && !workflowNote.trim()) {
      showToast('برای رد سند، ثبت دلیل الزامی است.', 'error');
      return;
    }
    if (!window.confirm(
      action === 'submit' ? 'سند برای بررسی حسابدار ارسال شود؟' :
      action === 'review' ? 'بررسی حسابدار ثبت و سند به مرحله تأیید مدیریتی ارجاع شود؟' :
      action === 'approve' ? 'تأیید نهایی انجام شود و گردش موجودی ثبت گردد؟' :
      'سند رد شود؟'
    )) return;
    setSaving(true);
    
    try {
      if (action === 'submit') await submitInventoryDocument(token, selected.id);
      if (action === 'review') await reviewInventoryDocument(token, selected.id, workflowNote);
      if (action === 'approve') await approveInventoryDocument(token, selected.id, workflowNote);
      if (action === 'reject') await rejectInventoryDocument(token, selected.id, workflowNote);
      await refreshSelected();
      showToast('اقدام با موفقیت ثبت شد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تغییر وضعیت سند انجام نشد.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const canManageThreshold = summary?.can_manage_threshold ?? false;
  const canEditDraft = !!selected && ['draft', 'rejected'].includes(selected.status) &&
    selected.created_by_id === user?.id && !!summary?.can_create_document;
  const canSubmitSystemSale = !!selected &&
    ['draft', 'rejected'].includes(selected.status) &&
    selected.created_by_type === 'system' &&
    selected.source_order_id !== null &&
    selected.document_type === 'outbound' &&
    !!summary?.can_create_document;
  const canReview = !!selected && selected.status === 'pending_review' &&
    !!summary?.can_review_document &&
    (selected.created_by_id !== user?.id || !!summary?.is_executive);
  const canApprove = !!selected && selected.status === 'pending_approval' &&
    !!summary?.can_approve_document &&
    (selected.created_by_id !== user?.id || !!summary?.is_executive) &&
    (!!summary?.is_executive || selected.reviewed_by_id !== user?.id);
  const canReject = (!!selected && selected.status === 'pending_review' &&
    !!summary?.can_review_document &&
    (selected.created_by_id !== user?.id || !!summary?.is_executive)) ||
    (!!selected && selected.status === 'pending_approval' &&
    !!summary?.can_approve_document &&
    (selected.created_by_id !== user?.id || !!summary?.is_executive) &&
    (!!summary?.is_executive || selected.reviewed_by_id !== user?.id));
  const isPurchase = selected?.document_type === 'purchase';
  const fixedDirection = selected && selected.document_type !== 'adjustment';
  const itemDirection = selected && ['outbound', 'waste'].includes(selected.document_type)
    ? 'outbound' : 'inbound';
  const sortedDocuments = sortRows(documents, documentSort, (doc, key) =>
    key === 'item_count' ? doc.item_count : Date.parse(doc.created_at)
  );
  const sortedThresholds = sortRows(thresholds, thresholdSort, (row, key) =>
    key === 'reserved' ? row.reserved : key === 'available' ? row.available : row.minimum_quantity
  );

  if (authLoading || (loading && !summary)) {
    return <div className="min-h-[60vh] grid place-items-center text-pink-900">در حال بارگذاری داشبورد انبار...</div>;
  }
  if (!user || !token) {
    return <main className="container mx-auto px-4 py-16"><div className="max-w-xl mx-auto rounded-2xl border border-pink-100 bg-white p-8 text-center shadow-sm"><h1 className="text-2xl mb-3">ورود به پنل انبار</h1><p className="text-gray-600">برای مشاهده اطلاعات انبار ابتدا وارد حساب کاربری شوید.</p><a href="/login" className="inline-flex mt-5 rounded-xl bg-pink-800 px-6 py-3 font-bold text-white">ورود به حساب</a></div></main>;
  }
  if (!user.is_superuser && !user.permissions.some((permission) => ['inventory.can_create_inventory_document', 'inventory.can_review_inventory_document', 'inventory.can_approve_inventory_document', 'inventory.can_view_inventory_reports'].includes(permission))) {
    return <main className="container mx-auto px-4 py-16"><div className="max-w-xl mx-auto rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center"><h1 className="text-2xl text-amber-900 mb-3">دسترسی محدود است</h1><p className="text-amber-800">این بخش فقط برای کاربران داخلی فروشگاه در دسترس است.</p></div></main>;
  }

  return (
    <main className="min-h-screen bg-page py-8 sm:py-10">
      <div className="container mx-auto max-w-7xl px-4 space-y-7">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="section-label">مدیریت عملیات فروشگاه</p><h1 className="text-3xl sm:text-4xl">داشبورد انبار</h1><p className="mt-2 text-sm text-gray-500">نمای موجودی، ثبت اسناد و گردش بررسی حسابدار و تأیید مدیریتی</p></div>
          <div className="flex flex-wrap gap-2">
            {user.permissions.some(permission => ["orders.can_handoff_orders", "orders.can_manage_order_status"].includes(permission)) && <a href="/admin/orders" className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-emerald-800 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2">صف آماده‌سازی سفارش‌ها</a>}
            {summary?.can_view_reports && <a href="/admin/inventory/reports" className="inline-flex items-center gap-2 rounded-xl border border-fuchsia-700 bg-fuchsia-800 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-fuchsia-800 hover:bg-fuchsia-900 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400 focus-visible:ring-offset-2">گزارش موجودی و گردش‌ها</a>}
            {summary?.can_create_document && <a href="/admin/inventory-import" className="inline-flex items-center gap-2 rounded-xl border border-indigo-700 bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-800 hover:bg-indigo-700 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2">اقدامات گروهی اسناد</a>}
            {summary?.can_create_document && <button onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-xl border border-pink-500 bg-gradient-to-br from-pink-600 to-rose-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:from-pink-700 hover:to-rose-800 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2">ایجاد سند جدید</button>}
            <button onClick={() => void loadDashboard()} disabled={loading} aria-label="به‌روزرسانی اطلاعات داشبورد انبار" className="inline-flex items-center gap-2 rounded-full border border-sky-300 bg-sky-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-400 hover:bg-sky-700 hover:shadow-md active:translate-y-0 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"><span aria-hidden="true" className={`text-lg leading-none ${loading ? 'animate-spin' : ''}`}>↻</span>{loading ? 'در حال به‌روزرسانی...' : 'به‌روزرسانی اطلاعات'}</button>
          </div>
        </header>


        {summary && (summary.can_view_reports ? (
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric title="تعداد SKU فعال" value={summary.sku_count} detail="تنوع کالای فعال" />
            <Metric title="موجودی فیزیکی" value={summary.physical_quantity} detail="جمع تعداد در انبار" />
            <Metric title="موجودی رزروشده" value={summary.reserved_quantity} detail="اختصاص‌یافته به سفارش‌ها" />
            <Metric title="موجودی قابل فروش" value={summary.available_quantity} detail="پس از کسر رزروها" />
            <Metric title="کالاهای زیر حداقل" value={summary.low_stock_count} detail="نیازمند بررسی تأمین" warning />
            <Metric title="در انتظار بررسی" value={summary.pending_review_count} detail="مرحله حسابدار" />
            <Metric title="در انتظار تأیید" value={summary.pending_approval_count} detail="مرحله تأیید مدیریتی" />
            <Metric title="هشدار کمبود" value={lowStock.length} detail="SKU دارای حداقل تعریف‌شده" warning />
          </section>
        ) : (
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-2">
            <Metric title="اسناد در انتظار بررسی" value={summary.pending_review_count} detail="اسناد قابل مشاهده شما" />
            <Metric title="اسناد در انتظار تأیید" value={summary.pending_approval_count} detail={summary.can_review_document && !summary.can_approve_document ? "شامل فروش آنلاین برای مشاهده و تطبیق مالی" : "اسناد قابل مشاهده شما"} />
          </section>
        ))}

        {summary?.can_view_reports && lowStock.length > 0 && <section className="rounded-2xl border border-orange-300 bg-gradient-to-br from-orange-200 via-rose-100 to-red-100 p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl">هشدار کمبود موجودی</h2><p className="text-xs text-gray-500 mt-1">موجودی قابل فروش کمتر از حداقل تعیین‌شده</p></div><span className="rounded-full bg-orange-200 px-3 py-1 text-xs font-bold text-orange-950">{number(lowStock.length)} کالا</span></div>
          <StockTable rows={showAllLowStock ? lowStock : lowStock.slice(0, 5)} sort={lowStockSort} onSort={key => setLowStockSort(current => cycleSort(current, key))} />
          {lowStock.length > 5 && <button type="button" onClick={() => setShowAllLowStock(value => !value)} className="mt-3 rounded-lg border border-orange-300 bg-orange-50 px-4 py-2 text-sm font-bold text-orange-900 transition hover:bg-orange-100">{showAllLowStock ? 'نمایش کمتر' : `نمایش همه ${number(lowStock.length)} مورد`}</button>}
        </section>}

        {canManageThreshold && <section className="rounded-2xl border border-teal-300 bg-gradient-to-br from-teal-200 via-teal-100 to-emerald-100 p-4 shadow-sm ring-1 ring-teal-200 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl">مدیریت حداقل موجودی SKU</h2><p className="mt-1 text-xs text-gray-600">حداقل موجودی چندین کالا را تغییر دهید و همه را با یک بار ذخیره اعمال کنید.</p></div><button type="button" onClick={() => void saveAllThresholds()} disabled={savingThreshold !== null || !thresholds.some(row => (thresholdDrafts[row.variant_id] ?? String(row.minimum_quantity)) !== String(row.minimum_quantity))} className="rounded-xl bg-teal-800 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-teal-900 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{savingThreshold !== null ? 'در حال ذخیره همه تغییرات...' : 'ذخیره همه تغییرات'}</button></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-separate border-spacing-y-2 text-sm"><thead><tr className="border-b border-teal-300 text-right text-teal-950"><th className="p-3">SKU / محصول</th><th className="p-3"><SortButton label="رزروشده" active={thresholdSort.key === 'reserved'} direction={thresholdSort.key === 'reserved' ? thresholdSort.direction : null} onClick={() => setThresholdSort(current => cycleSort(current, 'reserved'))} /></th><th className="p-3"><SortButton label="قابل فروش" active={thresholdSort.key === 'available'} direction={thresholdSort.key === 'available' ? thresholdSort.direction : null} onClick={() => setThresholdSort(current => cycleSort(current, 'available'))} /></th><th className="p-3"><SortButton label="حداقل فعلی" active={thresholdSort.key === 'minimum_quantity'} direction={thresholdSort.key === 'minimum_quantity' ? thresholdSort.direction : null} onClick={() => setThresholdSort(current => cycleSort(current, 'minimum_quantity'))} /></th><th className="p-3">حداقل جدید</th></tr></thead>
            <tbody>{(showAllThresholds ? sortedThresholds : sortedThresholds.slice(0, 5)).map((row, index) => <tr key={row.variant_id} className={`relative transform-gpu transition-transform duration-150 hover:scale-y-[1.015] hover:drop-shadow-[0_3px_4px_rgba(15,118,110,0.22)] [&>td]:bg-cyan-50/95 [&>td:first-child]:overflow-hidden [&>td:first-child]:rounded-r-xl [&>td:last-child]:overflow-hidden [&>td:last-child]:rounded-l-xl ${index % 2 === 0 ? '' : '[&>td]:bg-emerald-100/90'}`}><td className="p-3"><strong className="block text-gray-800">{row.sku}</strong><span className="text-xs text-gray-500">{row.product_name}</span></td><td className="p-3 tabular-nums font-bold text-red-700"><span className="inline-flex min-w-10 justify-center rounded-lg bg-red-50 px-2.5 py-1 ring-1 ring-red-100">{number(row.reserved)}</span></td><td className="p-3 tabular-nums font-bold text-emerald-700"><span className="inline-flex min-w-10 justify-center rounded-lg bg-emerald-50 px-2.5 py-1 ring-1 ring-emerald-100">{number(row.available)}</span></td><td className="p-3 tabular-nums">{number(row.minimum_quantity)}</td><td className="p-3"><input aria-label={`حداقل موجودی ${row.sku}`} inputMode="numeric" value={thresholdDrafts[row.variant_id] ?? String(row.minimum_quantity)} onChange={e => setThresholdDrafts(prev => ({...prev, [row.variant_id]: e.target.value}))} className="w-24 rounded-lg border-2 border-teal-400 bg-white px-3 py-2 text-center font-bold tabular-nums text-teal-950 shadow-inner outline-none transition focus:border-teal-600 focus:bg-teal-50 focus:ring-2 focus:ring-teal-200" /></td></tr>)}</tbody>
          </table></div>
          {sortedThresholds.length > 5 && <button type="button" onClick={() => setShowAllThresholds(value => !value)} className="mt-3 rounded-lg border border-teal-300 bg-teal-50 px-4 py-2 text-sm font-bold text-teal-900 transition hover:bg-teal-100">{showAllThresholds ? 'نمایش کمتر' : `نمایش همه ${number(sortedThresholds.length)} مورد`}</button>}
          {!canManageThreshold && <p className="mt-3 text-xs text-amber-700">تغییر حداقل موجودی فقط برای مدیر دارای مجوز تأیید نهایی فعال است.</p>}
        </section>}

        {(summary?.can_create_document || summary?.can_review_document || summary?.can_approve_document || summary?.can_view_reports) && (
        <section className="rounded-2xl border border-indigo-300 bg-gradient-to-br from-indigo-300 via-blue-200 to-violet-200 p-4 shadow-sm ring-1 ring-indigo-200 sm:p-6">
          <div className="mb-4"><h2 className="text-xl">اسناد انبار</h2><p className="mt-1 text-xs text-gray-500">ایجاد پیش‌نویس، افزودن اقلام و گردش بررسی و تأیید</p></div>
          <div className="mb-4 grid gap-2 sm:grid-cols-4">
            <input value={search} onChange={e => {setSearch(e.target.value);setPage(1);}} placeholder="جست‌وجوی شماره سند یا توضیحات" className={inputClass + ' sm:col-span-2'} />
            <select value={status} onChange={e => {setStatus(e.target.value);setPage(1);}} className={inputClass}><option value="">همه وضعیت‌ها</option>{Object.entries(STATUS_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
            <select value={type} onChange={e => {setType(e.target.value);setPage(1);}} className={inputClass}><option value="">همه انواع سند</option>{Object.entries(TYPE_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-separate border-spacing-y-3 text-sm"><thead><tr className="border-b border-indigo-300 text-center text-indigo-950"><th className="p-3">شماره سند</th><th className="p-3">نوع</th><th className="p-3">وضعیت</th><th className="p-3">ثبت‌کننده</th><th className="p-3"><SortButton label="تعداد ردیف" active={documentSort.key === 'item_count'} direction={documentSort.key === 'item_count' ? documentSort.direction : null} onClick={() => setDocumentSort(current => cycleSort(current, 'item_count'))} /></th><th className="p-3"><SortButton label="تاریخ" active={documentSort.key === 'created_at'} direction={documentSort.key === 'created_at' ? documentSort.direction : null} onClick={() => setDocumentSort(current => cycleSort(current, 'created_at'))} /></th><th className="p-3">جزئیات</th></tr></thead>
            <tbody>{(showAllDocuments ? sortedDocuments : sortedDocuments.slice(0, 5)).map((doc,index)=><tr key={doc.id} className={`text-center relative transform-gpu transition-transform duration-150 hover:scale-y-[1.015] hover:drop-shadow-[0_3px_4px_rgba(67,56,202,0.22)] [&>td]:bg-indigo-100/95 [&>td:first-child]:overflow-hidden [&>td:first-child]:rounded-r-xl [&>td:last-child]:overflow-hidden [&>td:last-child]:rounded-l-xl ${index % 2 === 0 ? '' : '[&>td]:bg-blue-50/95'}`}><td className="p-3 font-bold text-gray-800">{doc.document_number}</td><td className="p-3">{TYPE_LABELS[doc.document_type] ?? doc.document_type}</td><td className="p-3"><StatusPill status={doc.status} /></td><td className="p-3">{doc.created_by_display ?? doc.created_by_username ?? 'سیستم'}{doc.created_by_role ? ` — ${doc.created_by_role}` : ''}</td><td className="p-3 tabular-nums">{number(doc.item_count)}</td><td className="p-3 whitespace-nowrap">{date(doc.created_at)}</td><td className="p-3"><button onClick={() => void openDocument(doc.id)} className="inline-flex rounded-lg border border-indigo-300 bg-indigo-100 px-3 py-1.5 font-bold text-indigo-900 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-200 hover:text-indigo-950 hover:shadow-md active:translate-y-0 active:scale-[0.98]">مشاهده و عملیات</button></td></tr>)}</tbody>
          </table>{!documents.length && <p className="py-8 text-center text-sm text-gray-500">سندی با این مشخصات پیدا نشد.</p>}</div>
          {documents.length > 5 && <button type="button" onClick={() => setShowAllDocuments(value => !value)} className="mt-3 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-bold text-indigo-900 transition hover:bg-indigo-100">{showAllDocuments ? 'نمایش کمتر' : `نمایش همه ${number(documents.length)} سند این صفحه`}</button>}
          <div className="mt-4 flex items-center justify-between text-sm"><span className="text-gray-500">مجموع {number(docCount)} سند</span><div className="flex gap-2"><button disabled={page<=1} onClick={()=>setPage(p=>p-1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">قبلی</button><span className="px-2 py-2">صفحه {number(page)}</span><button disabled={documents.length===0 || page*20>=docCount} onClick={()=>setPage(p=>p+1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">بعدی</button></div></div>
        </section>
        )}
      </div>

      {creating && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:p-8" onClick={()=>{if(!saving)setCreating(false);}}><div role="dialog" aria-modal="true" aria-label="ایجاد سند انبار" className="my-4 w-full max-w-2xl rounded-2xl border border-pink-200 bg-[#FFF8FB] p-5 shadow-2xl sm:p-7" onClick={e=>e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-xl font-bold text-pink-950">ایجاد سند پیش‌نویس</h2><button type="button" onClick={()=>setCreating(false)} disabled={saving} className="rounded-lg border border-pink-200 bg-pink-50 px-3 py-2 text-sm font-bold text-pink-900 transition-all hover:-translate-y-0.5 hover:border-pink-400 hover:bg-pink-100 hover:shadow-sm active:translate-y-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 disabled:cursor-not-allowed disabled:opacity-50">بستن</button></div>
        <form onSubmit={createDocument} className="grid gap-4 sm:grid-cols-2">
          <Field label="شماره سند *"><input required maxLength={50} value={docForm.document_number} onChange={e=>setDocForm(p=>({...p,document_number:e.target.value}))} className={inputClass} /></Field>
          <Field label="نوع سند *"><select value={docForm.document_type} onChange={e=>setDocForm(p=>({...p,document_type:e.target.value}))} className={inputClass}>{Object.entries(TYPE_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>
          <div className="sm:col-span-2 rounded-xl border border-violet-200 bg-violet-100/80 p-4">
            <h3 className="text-sm font-bold text-violet-950">{TYPE_LABELS[docForm.document_type] ?? 'نوع سند'}</h3>
            <p className="mt-1 text-sm leading-7 text-violet-950">{TYPE_DESCRIPTIONS[docForm.document_type] ?? ''}</p>
            {docForm.document_type === 'purchase' && <p className="mt-2 text-xs font-bold text-rose-800">توجه: بهای واحد در زمان افزودن هر ردیف کالا الزامی خواهد بود.</p>}
            {docForm.document_type === 'adjustment' && <p className="mt-2 text-xs font-bold text-rose-800">توجه: برای اصلاح موجودی، دلیل عملیات الزامی است و جهت هر ردیف جداگانه تعیین می‌شود.</p>}
          </div>
          <Field label="شماره مرجع / فاکتور تأمین‌کننده (اختیاری)"><input value={docForm.reference} onChange={e=>setDocForm(p=>({...p,reference:e.target.value}))} className={inputClass} /></Field>
          <Field label={docForm.document_type === 'adjustment' ? 'دلیل عملیات *' : 'دلیل عملیات (اختیاری)'}><input required={docForm.document_type === 'adjustment'} value={docForm.reason} onChange={e=>setDocForm(p=>({...p,reason:e.target.value}))} placeholder={docForm.document_type === 'inbound' ? 'مثلاً ثبت موجودی اولیه انبار' : docForm.document_type === 'purchase' ? 'مثلاً خرید از تأمین‌کننده' : docForm.document_type === 'return' ? 'مثلاً مرجوعی مشتری' : docForm.document_type === 'outbound' ? 'مثلاً خروج فیزیکی کالا' : docForm.document_type === 'waste' ? 'مثلاً کالای آسیب‌دیده یا منقضی' : 'مثلاً اصلاح پس از شمارش دوره‌ای'} className={inputClass} /></Field>
          <div className="sm:col-span-2"><Field label="توضیحات تکمیلی (اختیاری)"><textarea value={docForm.notes} onChange={e=>setDocForm(p=>({...p,notes:e.target.value}))} className={inputClass} rows={3} /></Field></div>
          <div className="sm:col-span-2 flex justify-start border-t border-pink-100 pt-4"><button type="submit" disabled={saving || !docForm.document_number.trim() || (docForm.document_type === 'adjustment' && !docForm.reason.trim())} className="rounded-xl border border-pink-900 bg-pink-800 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:border-pink-950 hover:bg-pink-900 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{saving?'در حال ثبت...':'ایجاد پیش‌نویس'}</button></div>
        </form>
      </div></div>}

      {(detailLoading || selected) && <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3 sm:p-8" onClick={()=>{setSelected(null);setHistory([]);}}><div role="dialog" aria-modal="true" aria-label="جزئیات و عملیات سند انبار" className="my-4 w-full max-w-5xl rounded-2xl border border-indigo-300 bg-gradient-to-br from-indigo-100 via-blue-100 to-violet-50 p-5 text-slate-900 ring-1 ring-indigo-200 shadow-2xl sm:p-7" onClick={e=>e.stopPropagation()}>
        {detailLoading ? <p className="py-12 text-center">در حال دریافت جزئیات...</p> : selected && <>
          <div className="relative flex min-h-16 items-start justify-between gap-4 text-right">
            <div className="flex-1 text-right">
              <p className="section-label">جزئیات و گردش سند انبار</p>
              <h2 className="text-2xl font-bold">{selected.document_number}</h2>
              <p className="mt-1 text-sm text-gray-500">{TYPE_LABELS[selected.document_type] ?? selected.document_type} · {date(selected.created_at)}</p>
            </div>
            <button type="button" aria-label="بستن پنجره" onClick={()=>{setSelected(null);setHistory([]);}} className="absolute left-0 top-0 rounded-lg border border-indigo-300 bg-indigo-100 px-3 py-2 text-sm font-bold text-indigo-900 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-indigo-200 hover:shadow-md active:translate-y-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">بستن</button>
          </div>
          <div className="mt-5 flex flex-col items-start gap-2 text-right">
            <StatusPill status={selected.status}/>
            <p className="text-sm text-gray-600">ثبت‌کننده: {selected.created_by_display ?? selected.created_by_username ?? 'سیستم'}{selected.created_by_role ? ` — ${selected.created_by_role}` : ''}</p>
            <p className="text-sm text-gray-600">تعداد ردیف: {number(selected.items.length)}</p>
          </div>
          {canEditDraft && <section className="mt-6 rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-100/90 to-blue-50 p-4"><h3 className="font-bold text-pink-950">افزودن یا اصلاح ردیف‌های سند</h3><p className="mt-1 text-xs text-gray-500">شماره بچ و تاریخ انقضا اختیاری هستند؛ در صورت نداشتن شماره بچ، موجودی با عنوان «بدون بچ» ثبت می‌شود. خروج کالا با تخصیص خودکار FEFO انجام می‌شود.</p>

            <form onSubmit={addItem} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="جست‌وجو و انتخاب SKU / محصول *"><input required list="inventory-document-products" autoComplete="off" placeholder="نام محصول یا SKU را تایپ کنید..." value={itemProductQuery} onChange={e=>{const value=e.target.value;setItemProductQuery(value);const match=documentProducts.find(row=>`${row.sku} — ${row.product_name}`.toLocaleLowerCase('fa').trim()===value.toLocaleLowerCase('fa').trim());setItemForm(p=>({...p,variant:match?String(match.variant_id):''}));}} className={inputClass}/><datalist id="inventory-document-products">{documentProducts.map(row=><option key={row.variant_id} value={`${row.sku} — ${row.product_name}`}/>)}</datalist><span className="mt-1 block text-[11px] text-gray-500">با تایپ بخشی از نام محصول یا SKU، گزینه موردنظر را سریع پیدا کنید.</span></Field>
              <Field label="تعداد *"><input required type="number" min="1" step="1" value={itemForm.quantity} onChange={e=>setItemForm(p=>({...p,quantity:e.target.value}))} className={inputClass} /></Field>
              <Field label="جهت عملیات">{fixedDirection ? <input readOnly value={itemDirection==='inbound'?'ورودی':'خروجی'} className={inputClass+' bg-gray-50'} /> : <select value={itemForm.direction} onChange={e=>setItemForm(p=>({...p,direction:e.target.value}))} className={inputClass}><option value="inbound">ورودی</option><option value="outbound">خروجی</option></select>}</Field>
              {itemForm.direction==='inbound' && <><Field label="شماره بچ جدید (اختیاری)"><input value={itemForm.new_batch_number} onChange={e=>setItemForm(p=>({...p,new_batch_number:e.target.value}))} className={inputClass} /></Field><Field label="تاریخ انقضا (شمسی)"><input type="text" inputMode="numeric" dir="ltr" placeholder="۱۴۰۵/۰۹/۰۶" value={expirationDateInput} onChange={e=>{const value=e.target.value;setExpirationDateInput(value);setItemForm(p=>({...p,new_batch_expiration_date:jalaliDateToIso(value) ?? ''}));}} className={inputClass} /><span className="mt-1 block text-[11px] text-gray-500">قالب شمسی: سال/ماه/روز</span></Field><Field label={`بهای واحد (تومان)${isPurchase ? ' *' : ''}`}><input type="number" min={isPurchase ? '1' : '0'} step="1" required={!!isPurchase} value={itemForm.unit_cost} onChange={e=>setItemForm(p=>({...p,unit_cost:e.target.value}))} className={inputClass} /></Field></>}
              <Field label="دلیل ردیف (اختیاری)"><input placeholder="توضیح اختیاری برای این ردیف" value={itemForm.reason} onChange={e=>setItemForm(p=>({...p,reason:e.target.value}))} className={inputClass} /></Field>
              <div className="flex items-end"><button type="submit" disabled={saving} className="w-full rounded-xl bg-pink-800 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-pink-900 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{saving?'در حال ثبت...':'افزودن ردیف'}</button></div>
            </form>
          </section>}
          <div className="mt-5 overflow-x-auto rounded-xl border border-indigo-200 bg-slate-100/90 p-2 shadow-inner"><table className="w-full min-w-[820px] border-separate border-spacing-y-4 text-sm"><thead><tr className="border-b text-right text-gray-500"><th className="p-3 text-center">SKU / کالا</th><th className="p-3 text-center">بچ</th><th className="p-3 text-center">جهت</th><th className="p-3 text-center">تعداد</th><th className="p-3 text-center">بهای واحد</th><th className="p-3 text-center">تاریخ انقضا</th><th className="p-3 text-center">توضیحات ردیف</th>{canEditDraft&&<th className="p-3 text-center">عملیات</th>}</tr></thead>
            <tbody>{selected.items.map((item,index)=><tr key={item.id} className={`relative transform-gpu transition-transform duration-200 hover:scale-y-[1.015] hover:drop-shadow-[0_3px_4px_rgba(67,56,202,0.20)] [&>td]:border-y [&>td]:border-indigo-200 [&>td]:bg-white [&>td:first-child]:border-r [&>td:last-child]:border-l [&>td:first-child]:overflow-hidden [&>td:first-child]:rounded-r-xl [&>td:last-child]:overflow-hidden [&>td:last-child]:rounded-l-xl ${index % 2 === 0 ? '' : '[&>td]:bg-indigo-100/90'}`}><td className="p-3 text-center"><strong>{item.sku}</strong><span className="block text-xs text-gray-500">{item.product_name}</span></td><td className="p-3 text-center">{item.batch_number || item.new_batch_number || 'بدون بچ'}</td><td className="p-3 text-center">{item.direction==='inbound'?'ورودی':'خروجی'}</td><td className="p-3 text-center tabular-nums">{number(item.quantity)}</td><td className="p-3 text-center tabular-nums">{item.unit_cost===null?'—':formatMoney(item.unit_cost)}</td><td className="p-3 text-center">{dateOnly(item.batch_expiration_date ?? item.new_batch_expiration_date)}</td><td className="p-3 text-center whitespace-pre-wrap">{displayInventoryText(item.reason) || '—'}</td>{canEditDraft&&<td className="p-3 text-center"><button type="button" disabled={saving} onClick={()=>void removeItem(item.id)} className="inline-flex items-center justify-center rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 font-bold text-rose-700 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-rose-400 hover:bg-rose-100 hover:shadow-md active:translate-y-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40">حذف</button></td>}</tr>)}</tbody>
          </table>{!selected.items.length&&<p className="py-6 text-center text-sm text-gray-500">هنوز کالایی به سند اضافه نشده است.</p>}</div>
          {(canEditDraft || canSubmitSystemSale || canReview || canApprove || canReject) && <section className="mt-6 rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-100 to-blue-50 p-4"><h3 className="font-bold">اقدام روی سند</h3>
            {(canReview || canApprove || canReject) && <div className="mt-3"><label className="mb-1 block text-xs text-gray-600">یادداشت بررسی / دلیل رد</label><textarea rows={2} value={workflowNote} onChange={e=>setWorkflowNote(e.target.value)} className={inputClass} placeholder="برای رد سند، توضیح الزامی است." /></div>}
            <div className="mt-4 flex flex-wrap gap-2">
              {(canEditDraft || canSubmitSystemSale) && <button disabled={saving || selected.items.length===0} onClick={()=>void runWorkflow('submit')} className="rounded-xl bg-pink-800 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-pink-900 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40">{selected.source_order_id && selected.created_by_type === 'system' ? 'ارسال برای تأیید مدیریتی' : 'ارسال برای بررسی حسابدار'}</button>}
              {canReview && <button disabled={saving} onClick={()=>void runWorkflow('review')} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-800 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40">ثبت بررسی حسابدار</button>}
              {canApprove && <button disabled={saving} onClick={()=>void runWorkflow('approve')} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-emerald-800 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40">تأیید نهایی و ثبت موجودی</button>}
              {canReject && <button disabled={saving} onClick={()=>void runWorkflow('reject')} className="rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-red-800 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40">رد سند</button>}
            </div>
          </section>}
          <div className="mt-7"><h3 className="text-lg font-bold">تاریخچه اقدامات</h3><div className="mt-3 space-y-3">{history.map(event=><div key={event.id} className="flex gap-3 border-r-2 border-pink-200 pr-4"><div className="min-w-0"><p className="font-bold text-gray-800">{ACTION_LABELS[event.action] ?? event.action}</p><p className="text-xs text-gray-500">{event.actor_display ?? event.actor_username ?? displayActorType(event.actor_type)}{event.actor_role ? ` — ${event.actor_role}` : ''} · {date(event.created_at)}</p>{event.note && <p className="mt-1 text-sm text-gray-600">{displayInventoryText(event.note)}</p>}</div></div>)}{!history.length && <p className="text-sm text-gray-500">برای این سند هنوز رویداد تاریخچه‌ای ثبت نشده است.</p>}</div></div>
        </>}
      </div></div>}
    </main>
  );
}

function Field({label,children}:{label:string;children:ReactNode}) {
  return <label className="block text-sm"><span className="mb-1.5 block text-xs font-semibold text-gray-600">{label}</span>{children}</label>;
}
function Metric({title,value,detail}:{title:string;value:number;detail:string;warning?:boolean}) {
  const palette = title === 'تعداد SKU فعال' ? 'border-fuchsia-200 from-fuchsia-100 to-pink-50 text-fuchsia-900' :
    title === 'موجودی فیزیکی' ? 'border-sky-200 from-sky-100 to-cyan-50 text-sky-900' :
    title === 'موجودی رزروشده' ? 'border-red-200 from-red-100 to-rose-50 text-red-900' :
    title === 'موجودی قابل فروش' ? 'border-emerald-200 from-emerald-100 to-green-50 text-emerald-900' :
    title === 'کالاهای زیر حداقل' ? 'border-amber-200 from-amber-100 to-yellow-50 text-amber-900' :
    title === 'در انتظار بررسی' ? 'border-blue-200 from-blue-100 to-indigo-50 text-blue-900' :
    title === 'در انتظار تأیید' ? 'border-violet-200 from-violet-100 to-purple-50 text-violet-900' :
    'border-orange-200 from-orange-100 to-amber-50 text-orange-900';
  return <div className={`group rounded-2xl border bg-gradient-to-br ${palette} p-4 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg sm:p-5`}><p className="text-xs font-bold opacity-75">{title}</p><p className="mt-2 text-3xl font-extrabold tabular-nums transition-transform duration-200 group-hover:scale-[1.03]">{number(value)}</p><p className="mt-1 text-[11px] opacity-65">{detail}</p></div>;
}
function StatusPill({status}:{status:string}) {
  const tone = status==='approved'?'bg-emerald-50 text-emerald-800':status==='rejected'||status==='cancelled'?'bg-red-50 text-red-700':status==='draft'?'bg-gray-100 text-gray-700':'bg-amber-50 text-amber-800';
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{STATUS_LABELS[status]??status}</span>;
}
function StockTable({rows, sort, onSort}:{rows:InventoryStockRow[]; sort:{key:'sku'|'physical'|'reserved'|'available'|'minimum_quantity';direction:SortDirection}; onSort:(key:'sku'|'physical'|'reserved'|'available'|'minimum_quantity')=>void}) {
  const sortedRows = sortRows(rows, sort, (row, key) =>
    key === 'sku' ? row.sku : key === 'physical' ? row.physical : key === 'reserved' ? row.reserved : key === 'available' ? row.available : row.minimum_quantity
  );
  const header = (label:string, key:'sku'|'physical'|'reserved'|'available'|'minimum_quantity') => (
    <SortButton label={label} active={sort.key === key} direction={sort.key === key ? sort.direction : null} onClick={() => onSort(key)} />
  );
  return <div className="overflow-x-auto"><table className="w-full min-w-[650px] border-separate border-spacing-y-2 text-sm"><thead><tr className="border-b border-gray-100 text-right text-gray-500"><th className="p-3">{header('SKU / محصول','sku')}</th><th className="p-3">{header('فیزیکی','physical')}</th><th className="p-3">{header('رزروشده','reserved')}</th><th className="p-3">{header('قابل فروش','available')}</th><th className="p-3">{header('حداقل','minimum_quantity')}</th></tr></thead><tbody>{sortedRows.map((row,index)=><tr key={row.variant_id} className={`relative transform-gpu transition-transform duration-200 hover:scale-y-[1.015] hover:drop-shadow-[0_3px_4px_rgba(194,65,12,0.20)] [&>td]:bg-orange-100/90 ${index % 2 === 0 ? '' : '[&>td]:bg-rose-50/90'} [&>td:first-child]:overflow-hidden [&>td:first-child]:rounded-r-xl [&>td:last-child]:overflow-hidden [&>td:last-child]:rounded-l-xl`}><td className="p-3"><strong className="block">{row.sku}</strong><span className="text-xs text-gray-500">{row.product_name}</span></td><td className="p-3 tabular-nums">{number(row.physical)}</td><td className="p-3 tabular-nums">{number(row.reserved)}</td><td className="p-3 font-bold tabular-nums text-amber-700">{number(row.available)}</td><td className="p-3 tabular-nums">{number(row.minimum_quantity)}</td></tr>)}</tbody></table>{!rows.length&&<p className="py-7 text-center text-sm text-emerald-700">در حال حاضر کالایی زیر حداقل موجودی نیست.</p>}</div>;
}
