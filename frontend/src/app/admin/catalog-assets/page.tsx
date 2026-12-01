'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const input = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition-all duration-200 placeholder:text-slate-400 hover:border-violet-300 focus:border-violet-500 focus:ring-2 focus:ring-violet-200';

type Product = { id:number; name_fa:string; slug:string };
type Variant = {
  id:number; flavor:string; weight:string; servings:number|null; size:string; color:string;
  attributes:Record<string,string|number|boolean>; sku:string; price:string; is_active:boolean;
  shipping_weight_grams:number|null; shipping_length_cm:string|null; shipping_width_cm:string|null;
  shipping_height_cm:string|null; requires_special_packaging:boolean; special_packaging_cost:string;
};
type ImageRow = {id:number;image_url:string;alt_text:string;is_primary:boolean;order:number};
type VariantForm = {
  flavor:string;weight:string;servings:string;size:string;color:string;attributes:Array<{key:string;value:string;originalValue?:string|number|boolean}>;
  sku:string;initial_price:string;shipping_weight_grams:string;shipping_length_cm:string;
  shipping_width_cm:string;shipping_height_cm:string;requires_special_packaging:boolean;
  special_packaging_cost:string;is_active:boolean;
};
const formatShippingWeight = (grams:number) =>
  (grams / 1000).toLocaleString('fa-IR', {maximumFractionDigits:2});

const formatShippingDimension = (centimeters:number) =>
  (centimeters / 100).toLocaleString('fa-IR', {maximumFractionDigits:2});

const blankVariant:VariantForm = {
  flavor:'',weight:'',servings:'',size:'',color:'',attributes:[{key:'',value:''}],sku:'',initial_price:'',
  shipping_weight_grams:'',shipping_length_cm:'',shipping_width_cm:'',shipping_height_cm:'',
  requires_special_packaging:false,special_packaging_cost:'0',is_active:true,
};

export default function CatalogAssetsPage() {
  const {token,user,loading} = useAuth();
  const [products,setProducts] = useState<Product[]>([]);
  const [productId,setProductId] = useState('');
  const [variants,setVariants] = useState<Variant[]>([]);
  const [showAllVariants,setShowAllVariants] = useState(false);
  const [images,setImages] = useState<ImageRow[]>([]);
  const [variantForm,setVariantForm] = useState<VariantForm>(blankVariant);
  const [editingVariant,setEditingVariant] = useState<number|null>(null);
  const [imageFile,setImageFile] = useState<File|null>(null);
  const [altText,setAltText] = useState('');
  const [imageOrder,setImageOrder] = useState('0');
  const [primary,setPrimary] = useState(false);
  const [editingImage,setEditingImage] = useState<number|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');

  const api = async (path:string,method='GET',body?:BodyInit, multipart=false) => {
    const response = await fetch(`${API_URL}/${path}`,{
      method,
      headers:{Authorization:`Token ${token}`,...(body&&!multipart?{'Content-Type':'application/json'}:{})},
      body,
    });
    const data = await response.json().catch(()=>null);
    if(!response.ok) throw new Error(data?.detail || Object.values(data||{}).flat().join(' ') || 'عملیات ناموفق بود');
    return data;
  };

  const loadProducts = async () => {
    if(!token) return;
    try {
      const rows = await api('management/products/');
      setProducts(rows);
      if(!productId && rows.length) setProductId(String(rows[0].id));
    } catch(e) { setError(e instanceof Error?e.message:'دریافت محصولات ناموفق بود'); }
  };
  const loadAssets = async (id=productId) => {
    if(!token || !id) {setVariants([]);setImages([]);return;}
    try {
      const [v,i] = await Promise.all([
        api(`management/products/${id}/variants/`),
        api(`management/products/${id}/images/`),
      ]);
      setVariants(v);setImages(i);
    } catch(e) {setError(e instanceof Error?e.message:'دریافت اطلاعات ناموفق بود');}
  };
  useEffect(()=>{void loadProducts();},[token]);
  useEffect(()=>{if(productId) void loadAssets(productId);},[token,productId]);

  const resetVariant = () => {setEditingVariant(null);setVariantForm(blankVariant);};
  const editVariant = (v:Variant) => {
    setEditingVariant(v.id);
    setVariantForm({
      flavor:v.flavor||'',weight:v.weight||'',servings:v.servings===null?'':String(v.servings),
      size:v.size||'',color:v.color||'',attributes:Object.entries(v.attributes||{}).map(([key,value])=>({key,value:String(value),originalValue:value})),
      sku:v.sku,initial_price:'',shipping_weight_grams:v.shipping_weight_grams===null?'':String(v.shipping_weight_grams),
      shipping_length_cm:v.shipping_length_cm||'',shipping_width_cm:v.shipping_width_cm||'',
      shipping_height_cm:v.shipping_height_cm||'',requires_special_packaging:v.requires_special_packaging,
      special_packaging_cost:v.special_packaging_cost||'0',is_active:v.is_active,
    });
  };
  const saveVariant = async(e:FormEvent) => {
    e.preventDefault();if(!productId)return;
    const attributeRows = variantForm.attributes.filter(row=>row.key.trim()||row.value.trim());
    if(attributeRows.some(row=>!row.key.trim()||!row.value.trim())) {setError('برای هر ویژگی، هر دو فیلد کلید و مقدار را تکمیل کنید.');return;}
    const keys = attributeRows.map(row=>row.key.trim());
    if(new Set(keys).size!==keys.length) {setError('کلید ویژگی‌های سفارشی نباید تکراری باشد.');return;}
    const attributes = Object.fromEntries(attributeRows.map(row=>[row.key.trim(),row.originalValue!==undefined&&String(row.originalValue)===row.value.trim()?row.originalValue:row.value.trim()]));
    const payload = {
      flavor:variantForm.flavor,weight:variantForm.weight,
      servings:variantForm.servings?Number(variantForm.servings):null,
      size:variantForm.size,color:variantForm.color,attributes,
      ...(editingVariant?{}:{sku:variantForm.sku,initial_price:variantForm.initial_price}),
      shipping_weight_grams:variantForm.shipping_weight_grams?Number(variantForm.shipping_weight_grams):null,
      shipping_length_cm:variantForm.shipping_length_cm||null,
      shipping_width_cm:variantForm.shipping_width_cm||null,
      shipping_height_cm:variantForm.shipping_height_cm||null,
      requires_special_packaging:variantForm.requires_special_packaging,
      special_packaging_cost:variantForm.special_packaging_cost||'0',is_active:variantForm.is_active,
    };
    setBusy(true);setError('');setNotice('');
    try {
      await api(editingVariant? `management/variants/${editingVariant}/`:`management/products/${productId}/variants/`,
        editingVariant?'PATCH':'POST',JSON.stringify(payload));
      setNotice(editingVariant?'تنوع به‌روزرسانی شد.':'تنوع و SKU ایجاد شد؛ قیمت اولیه در تاریخچه ثبت شد.');
      resetVariant();await loadAssets();
    } catch(e) {setError(e instanceof Error?e.message:'ذخیره تنوع ناموفق بود');}
    finally {setBusy(false);}
  };

  const resetImage = () => {setEditingImage(null);setImageFile(null);setAltText('');setImageOrder('0');setPrimary(false);};
  const editImage = (image:ImageRow) => {setEditingImage(image.id);setImageFile(null);setAltText(image.alt_text);setImageOrder(String(image.order));setPrimary(image.is_primary);};
  const saveImage = async(e:FormEvent) => {
    e.preventDefault();if(!productId)return;
    if(!editingImage&&!imageFile){setError('یک تصویر انتخاب کنید.');return;}
    const data=new FormData();
    if(imageFile)data.append('image',imageFile);
    data.append('alt_text',altText);data.append('order',imageOrder);data.append('is_primary',String(primary));
    setBusy(true);setError('');setNotice('');
    try {
      await api(editingImage?`management/images/${editingImage}/`:`management/products/${productId}/images/`,
        editingImage?'PATCH':'POST',data,true);
      setNotice(editingImage?'اطلاعات تصویر ذخیره شد.':'تصویر به گالری اضافه شد.');
      resetImage();await loadAssets();
    } catch(e) {setError(e instanceof Error?e.message:'ذخیره تصویر ناموفق بود');}
    finally {setBusy(false);}
  };
  const deleteImage = async(id:number) => {
    if(!window.confirm('تصویر حذف شود؟ در صورت حذف تصویر اصلی، تصویر بعدی به‌عنوان اصلی انتخاب می‌شود.'))return;
    setError('');
    try {await api(`management/images/${id}/`,'DELETE');setNotice('تصویر حذف شد.');await loadAssets();}
    catch(e){setError(e instanceof Error?e.message:'حذف تصویر ناموفق بود');}
  };

  if(loading)return <main className="p-12 text-center">در حال بررسی دسترسی...</main>;
  if(!user||!token)return <main className="p-12 text-center">برای دسترسی وارد حساب شوید.</main>;
  if(!user.is_superuser && !user.permissions.includes('catalog.can_manage_catalog'))return <main className="p-12 text-center text-amber-700">برای مدیریت تصاویر و تنوع‌ها مجوز لازم را ندارید.</main>;

  return <main dir="rtl" className="min-h-screen bg-white py-8"><div className="mx-auto max-w-7xl space-y-6 rounded-3xl border border-violet-200 bg-gradient-to-br from-violet-100 via-fuchsia-100 to-rose-100 p-4 shadow-sm sm:p-6">
    <div className="flex justify-end"><a href="/admin/catalog" className="inline-flex rounded-xl border border-violet-300 bg-violet-100 px-4 py-2 text-sm font-bold text-violet-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-400 hover:bg-violet-200 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2">بازگشت به مدیریت کاتالوگ</a></div>
    <header className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-100 via-indigo-100 to-sky-100 p-5"><p className="section-label">مدیریت فروشگاه</p><h1 className="text-3xl font-bold text-pink-950">تنوع‌ها و گالری تصاویر</h1>
      <p className="mt-2 text-sm text-gray-600">قیمت فقط هنگام ایجاد SKU و از مسیر مجاز قیمت‌گذاری ثبت می‌شود؛ موجودی در این صفحه قابل تغییر نیست.</p>
    </header>
    {error&&<div role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</div>}
    {notice&&<div role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-800">{notice}</div>}
    <section className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-100 via-sky-100 to-teal-100 p-4">
      <label className="block space-y-2 text-sm font-bold">انتخاب محصول
        <select className={input} value={productId} onChange={e=>{setProductId(e.target.value);resetVariant();resetImage();}}><option value="">انتخاب کنید</option>{products.map(p=><option key={p.id} value={p.id}>{p.name_fa} — {p.slug}</option>)}</select>
      </label>
    </section>
    {productId&&<>
      <section className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={saveVariant} className="space-y-3 rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-100 via-indigo-100 to-sky-100 p-5">
          <h2 className="text-xl font-bold">{editingVariant?'ویرایش مشخصات تنوع':'ایجاد تنوع و SKU جدید'}</h2>
          {!editingVariant&&<><label className="block space-y-1 text-sm">قیمت اولیه (تومان)<input required min="1" type="number" className={input} value={variantForm.initial_price} onChange={e=>setVariantForm({...variantForm,initial_price:e.target.value})}/></label>
          <label className="block space-y-1 text-sm">SKU (اختیاری؛ خالی = تولید خودکار)<input dir="ltr" className={input} value={variantForm.sku} onChange={e=>setVariantForm({...variantForm,sku:e.target.value})}/></label></>}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-sm">طعم (اختیاری)<input className={input} value={variantForm.flavor} onChange={e=>setVariantForm({...variantForm,flavor:e.target.value})}/></label>
            <label className="space-y-1 text-sm">وزن نمایشی (اختیاری)<input className={input} value={variantForm.weight} onChange={e=>setVariantForm({...variantForm,weight:e.target.value})}/></label>
            <label className="space-y-1 text-sm">تعداد سروینگ (اختیاری)<input type="number" min="1" className={input} value={variantForm.servings} onChange={e=>setVariantForm({...variantForm,servings:e.target.value})}/></label>
            <label className="space-y-1 text-sm">سایز (اختیاری)<input className={input} value={variantForm.size} onChange={e=>setVariantForm({...variantForm,size:e.target.value})}/></label>
            <label className="space-y-1 text-sm">رنگ (اختیاری)<input className={input} value={variantForm.color} onChange={e=>setVariantForm({...variantForm,color:e.target.value})}/></label>
            <label className="space-y-1 text-sm">وزن ارسال (گرم) (اختیاری)<input type="number" min="1" step="1" className={input} value={variantForm.shipping_weight_grams} onChange={e=>setVariantForm({...variantForm,shipping_weight_grams:e.target.value})}/>{variantForm.shipping_weight_grams.trim() && Number.isFinite(Number(variantForm.shipping_weight_grams)) && Number(variantForm.shipping_weight_grams)>0 && <span className="block text-xs text-emerald-700">معادل {formatShippingWeight(Number(variantForm.shipping_weight_grams))} کیلوگرم</span>}</label>
          </div>
          <section className="space-y-2 rounded-xl border border-blue-200 bg-gradient-to-br from-blue-100 via-indigo-100 to-violet-100 p-3">
            <div className="flex items-center justify-between"><h3 className="text-sm font-bold">ویژگی‌های سفارشی (اختیاری)</h3><button type="button" onClick={()=>setVariantForm({...variantForm,attributes:[...variantForm.attributes,{key:'',value:''}]})} className="rounded-lg border border-indigo-300 bg-indigo-200 px-3 py-1.5 text-sm font-bold text-indigo-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-300 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2">+ افزودن ویژگی</button></div>
            {variantForm.attributes.map((row,index)=><div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
              <input className={input} placeholder="کلید (مثلاً جنس)" value={row.key} onChange={e=>setVariantForm({...variantForm,attributes:variantForm.attributes.map((item,i)=>i===index?{...item,key:e.target.value,originalValue:undefined}:item)})}/>
              <input className={input} placeholder="مقدار (مثلاً پلی‌استر)" value={row.value} onChange={e=>setVariantForm({...variantForm,attributes:variantForm.attributes.map((item,i)=>i===index?{...item,value:e.target.value,originalValue:undefined}:item)})}/>
              <button type="button" onClick={()=>setVariantForm({...variantForm,attributes:variantForm.attributes.filter((_,i)=>i!==index)})} className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 font-bold text-red-700 transition-all duration-200 hover:-translate-y-0.5 hover:bg-red-100 hover:shadow-sm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:ring-offset-2" aria-label="حذف ویژگی">حذف</button>
            </div>)}
            {!variantForm.attributes.length&&<p className="text-xs text-gray-500">ویژگی سفارشی ثبت نشده است.</p>}
          </section>
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1 text-xs">طول (سانتی‌متر) (اختیاری)<input type="number" step="0.01" min="0.01" className={input} value={variantForm.shipping_length_cm} onChange={e=>setVariantForm({...variantForm,shipping_length_cm:e.target.value})}/>{variantForm.shipping_length_cm.trim() && Number.isFinite(Number(variantForm.shipping_length_cm)) && Number(variantForm.shipping_length_cm)>0 && <span className="block text-[11px] text-emerald-700">معادل {formatShippingDimension(Number(variantForm.shipping_length_cm))} متر</span>}</label>
            <label className="space-y-1 text-xs">عرض (سانتی‌متر) (اختیاری)<input type="number" step="0.01" min="0.01" className={input} value={variantForm.shipping_width_cm} onChange={e=>setVariantForm({...variantForm,shipping_width_cm:e.target.value})}/>{variantForm.shipping_width_cm.trim() && Number.isFinite(Number(variantForm.shipping_width_cm)) && Number(variantForm.shipping_width_cm)>0 && <span className="block text-[11px] text-emerald-700">معادل {formatShippingDimension(Number(variantForm.shipping_width_cm))} متر</span>}</label>
            <label className="space-y-1 text-xs">ارتفاع (سانتی‌متر) (اختیاری)<input type="number" step="0.01" min="0.01" className={input} value={variantForm.shipping_height_cm} onChange={e=>setVariantForm({...variantForm,shipping_height_cm:e.target.value})}/>{variantForm.shipping_height_cm.trim() && Number.isFinite(Number(variantForm.shipping_height_cm)) && Number(variantForm.shipping_height_cm)>0 && <span className="block text-[11px] text-emerald-700">معادل {formatShippingDimension(Number(variantForm.shipping_height_cm))} متر</span>}</label>
          </div>
          <label className="block space-y-1 text-sm">هزینه بسته‌بندی ویژه (تومان) (اختیاری)<input type="number" min="0" className={input} value={variantForm.special_packaging_cost} onChange={e=>setVariantForm({...variantForm,special_packaging_cost:e.target.value})}/></label>
          <label className="group flex cursor-pointer items-center gap-2.5 text-sm font-medium text-violet-950"><input type="checkbox" className="peer sr-only" checked={variantForm.requires_special_packaging} onChange={e=>setVariantForm({...variantForm,requires_special_packaging:e.target.checked})}/><span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-md border-2 border-blue-300 bg-white text-white shadow-sm transition-all duration-200 group-hover:border-blue-500 peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400 peer-focus-visible:ring-offset-2"><svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m3 8 3.2 3.2L13 4.5"/></svg></span>نیازمند بسته‌بندی ویژه</label>
          <label className="group flex cursor-pointer items-center gap-2.5 text-sm font-medium text-violet-950"><input type="checkbox" className="peer sr-only" checked={variantForm.is_active} onChange={e=>setVariantForm({...variantForm,is_active:e.target.checked})}/><span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-md border-2 border-blue-300 bg-white text-white shadow-sm transition-all duration-200 group-hover:border-blue-500 peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400 peer-focus-visible:ring-offset-2"><svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m3 8 3.2 3.2L13 4.5"/></svg></span>فعال بودن این تنوع</label>
          <div className="flex gap-2"><button disabled={busy} className="rounded-xl border border-violet-300 bg-gradient-to-br from-violet-200 via-indigo-200 to-sky-200 px-4 py-2 font-bold text-violet-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:from-violet-300 hover:via-indigo-300 hover:to-sky-300 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">ذخیره</button><button type="button" onClick={resetVariant} className="rounded-xl border border-sky-300 bg-sky-100 px-4 py-2 font-bold text-sky-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-400 hover:bg-sky-200 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2">پاک کردن</button></div>
        </form>
        <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-100 via-violet-100 to-blue-100 p-4">
          <h2 className="mb-3 text-xl font-bold text-indigo-950">تنوع‌های ثبت‌شده</h2><div className="overflow-x-auto"><table className="w-full min-w-[520px] border-separate border-spacing-y-1.5 text-center text-sm"><thead><tr className="bg-gradient-to-l from-indigo-200 via-violet-200 to-blue-200 text-indigo-950"><th className="rounded-r-lg p-3 text-center">SKU</th><th className="p-3 text-center">ویژگی‌ها</th><th className="p-3 text-center">قیمت</th><th className="p-3 text-center">وضعیت</th><th className="rounded-l-lg p-3 text-center">ویرایش</th></tr></thead><tbody>{(showAllVariants?variants:variants.slice(0,5)).map(v=><tr key={v.id} className="bg-indigo-50 text-slate-800 transition-colors duration-200 hover:bg-violet-100"><td className="border-y border-indigo-100 p-3 text-center" dir="ltr">{v.sku}</td><td className="border-y border-indigo-100 p-3 text-center">{[v.flavor,v.weight,v.servings?String(v.servings)+' سروینگ':'',v.size,v.color].filter(Boolean).join(' / ')}</td><td className="border-y border-sky-100 p-3 text-center">{Number(v.price).toLocaleString('fa-IR')}</td><td className="border-y border-sky-100 p-3 text-center">{v.is_active?'فعال':'غیرفعال'}</td><td className="border-y border-sky-100 p-3 text-center"><button onClick={()=>editVariant(v)} className="rounded-lg border border-indigo-300 bg-indigo-100 px-3 py-1.5 font-bold text-indigo-900 transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-200 hover:shadow-sm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2">ویرایش</button></td></tr>)}</tbody></table>{!variants.length&&<p className="py-5 text-center text-gray-500">هنوز تنوعی ثبت نشده است.</p>}</div>
          {variants.length>5&&<button type="button" onClick={()=>setShowAllVariants(value=>!value)} className="mt-3 rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-bold text-indigo-950 transition hover:bg-indigo-100">{showAllVariants?'نمایش کمتر':`نمایش همه ${variants.length.toLocaleString('fa-IR')} تنوع`}</button>}
          <p className="mt-3 text-xs leading-6 text-gray-500">قیمت در این فرم فقط هنگام ایجاد SKU به‌عنوان قیمت اولیه ثبت می‌شود. برای تغییر قیمت از پنل قیمت‌گذاری استفاده کنید. موجودی فقط از اسناد انبار تغییر می‌کند.</p>
        </section>
      </section>
      <section className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={saveImage} className="space-y-3 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-100 via-sky-100 to-indigo-100 p-5">
          <h2 className="text-xl font-bold text-blue-950">{editingImage?'ویرایش تصویر':'افزودن تصویر به گالری'}</h2>
          <label className="block space-y-2 text-sm font-medium">فایل تصویر{editingImage&&<span className="mr-1 text-xs text-slate-500">(اختیاری)</span>}<span className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-white/80 p-3"><span className="rounded-lg border border-blue-300 bg-blue-100 px-3 py-2 font-bold text-blue-950 transition-colors hover:bg-blue-200">انتخاب فایل</span><span className="text-xs text-slate-600">{imageFile?imageFile.name:(editingImage?'برای حفظ تصویر فعلی، فایلی انتخاب نکنید.':'فایلی انتخاب نشده است.')}</span><input type="file" accept="image/*" className="sr-only" onChange={e=>setImageFile(e.target.files?.[0]||null)} required={!editingImage}/></span></label>
          <label className="block space-y-1 text-sm">متن جایگزین (اختیاری)<input className={input} maxLength={200} value={altText} onChange={e=>setAltText(e.target.value)}/></label>
          <label className="block space-y-1 text-sm">ترتیب نمایش (اختیاری)<input type="number" min="0" className={input} value={imageOrder} onChange={e=>setImageOrder(e.target.value)}/></label>
          <label className="group flex cursor-pointer items-center gap-2.5 text-sm font-medium text-blue-950"><input type="checkbox" className="peer sr-only" checked={primary} onChange={e=>setPrimary(e.target.checked)}/><span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-md border-2 border-blue-300 bg-white text-white shadow-sm transition-all duration-200 group-hover:border-blue-500 peer-checked:border-blue-600 peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400 peer-focus-visible:ring-offset-2"><svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m3 8 3.2 3.2L13 4.5"/></svg></span>تصویر اصلی محصول</label>
          <div className="flex gap-2"><button disabled={busy} className="rounded-xl border border-blue-300 bg-gradient-to-br from-blue-200 via-sky-200 to-indigo-200 px-4 py-2 font-bold text-blue-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-400 hover:from-blue-300 hover:via-sky-300 hover:to-indigo-300 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">ذخیره تصویر</button><button type="button" onClick={resetImage} className="rounded-xl border border-indigo-300 bg-indigo-100 px-4 py-2 font-bold text-indigo-950 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-200 hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2">پاک کردن</button></div>
          <p className="text-xs text-gray-500">حداکثر حجم هر تصویر ۵ مگابایت است. انتخاب تصویر اصلی، تصویر اصلی قبلی را جایگزین می‌کند.</p>
        </form>
        <section className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-100 via-cyan-100 to-blue-100 p-4"><h2 className="mb-3 text-xl font-bold text-sky-950">گالری تصاویر</h2>
          <div className="grid grid-cols-2 gap-3">{images.map(image=><article key={image.id} className="space-y-2 rounded-xl border border-sky-200 bg-white/85 p-2 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}<img src={image.image_url} alt={image.alt_text||'تصویر محصول'} className="h-36 w-full rounded-lg object-contain bg-white"/>
            <p className="text-sm font-bold">{image.alt_text||'بدون متن جایگزین'}</p><p className="text-xs text-gray-500">ترتیب: {image.order} {image.is_primary?' • تصویر اصلی':''}</p>
            <div className="flex gap-3 text-sm"><button onClick={()=>editImage(image)} className="rounded-lg border border-sky-300 bg-sky-100 px-3 py-1.5 font-bold text-sky-900 transition-all duration-200 hover:-translate-y-0.5 hover:bg-sky-200 hover:shadow-sm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2">ویرایش</button><button onClick={()=>void deleteImage(image.id)} className="rounded-lg border border-red-300 bg-red-100 px-3 py-1.5 font-bold text-red-900 transition-all duration-200 hover:-translate-y-0.5 hover:bg-red-200 hover:shadow-sm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2">حذف</button></div>
          </article>)}</div>{!images.length&&<p className="py-5 text-center text-gray-500">هنوز تصویری ثبت نشده است.</p>}
        </section>
      </section>
    </>}
  </div></main>;
}
