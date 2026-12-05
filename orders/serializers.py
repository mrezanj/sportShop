
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core import signing
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from catalog.models import ProductVariant
from catalog.discounts import calculate_discounts, record_discount_redemptions
from inventory.services import (
    allocate_stock_reservation,
    get_variants_inventory,
)
from locations.models import City
from .models import (
    CheckoutPriceQuote,
    Order,
    OrderItem,
    ShippingMethod,
    ShippingRate,
    StockReservation,
    OrderStatusHistory,
)
from .shipping import (
    ShippingCalculationError,
    calculate_shipping,
)


class ShippingMethodSerializer(serializers.ModelSerializer):
    cost = serializers.SerializerMethodField()

    class Meta:
        model = ShippingMethod
        fields = ["id", "name", "slug", "description", "cost"]

    def get_cost(self, obj):
        province = self.context.get("province")
        city = self.context.get("city")

        if not province or not city:
            return None

        city_rate = obj.rates.filter(
            province=province,
            city=city,
        ).first()

        if city_rate:
            return int(city_rate.cost) if city_rate.is_active else None

        province_rate = obj.rates.filter(
            province=province,
            city__isnull=True,
        ).first()

        if province_rate and province_rate.is_active:
            return int(province_rate.cost)

        return None


class OrderItemSerializer(serializers.ModelSerializer):
    final_subtotal = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            "id",
            "product_name",
            "product_slug",
            "brand_name",
            "variant_label",
            "image_url",
            "price",
            "quantity",
            "subtotal",
            "discount_amount",
            "final_subtotal",
        ]

    def get_final_subtotal(self, obj):
        return obj.subtotal - obj.discount_amount


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    created_at = serializers.SerializerMethodField()

    def get_created_at(self, obj):
        value = obj.created_at
        if value is None:
            return None
        to_gregorian = getattr(value, "togregorian", None)
        if callable(to_gregorian):
            value = to_gregorian()
        return value.isoformat()
    province_display = serializers.CharField(
        source="get_province_display",
        read_only=True,
    )
    status_display = serializers.CharField(
        source="get_status_display",
        read_only=True,
    )
    payment_status = serializers.SerializerMethodField()
    payment_status_display = serializers.SerializerMethodField()
    status_history = serializers.SerializerMethodField()

    def get_status_history(self, obj):
        labels = dict(Order.STATUS_CHOICES)
        customer_messages = {
            "paid": "پرداخت سفارش با موفقیت تأیید شد.",
            "processing": "سفارش برای آماده‌سازی به انبار ارجاع شده است.",
            "shipped": "بسته به شرکت حمل‌ونقل تحویل داده شده است؛ برای پیگیری از کد رهگیری استفاده کنید.",
            "delivered": "وضعیت تحویل در سوابق قدیمی سفارش ثبت شده است.",
            "cancelled": "سفارش لغو شده است.",
            "discrepancy": "سفارش دارای مغایرت است و موضوع در حال بررسی است.",
        }
        rows = obj.status_history.all()
        result = []
        for row in rows:
            actor = row.changed_by
            if actor is None:
                actor_display = "سیستم"
                actor_role = "سیستم"
            else:
                actor_display = actor.get_full_name().strip() or "کارشناس مادوان"
                official_roles = {
                    "مدیرعامل",
                    "رئیس هیئت‌مدیره",
                    "مدیر داخلی",
                    "حسابدار",
                    "انباردار",
                    "مشاور",
                }
                roles = [
                    group.name
                    for group in actor.groups.all()
                    if group.name in official_roles
                ][:2]
                actor_role = " / ".join(roles) or ("مدیر سیستم" if actor.is_superuser else "کاربر")
            created_at = row.created_at
            to_gregorian = getattr(created_at, "togregorian", None)
            if callable(to_gregorian):
                created_at = to_gregorian()
            result.append({
                "id": row.pk,
                "old_status": row.old_status,
                "old_status_display": labels.get(row.old_status, "—"),
                "new_status": row.new_status,
                "new_status_display": labels.get(row.new_status, row.new_status),
                "actor_display": actor_display,
                "actor_role": actor_role,
                "message": customer_messages.get(row.new_status, labels.get(row.new_status, row.new_status)),
                "created_at": created_at.isoformat(),
            })
        return result

    def _latest_payment_status(self, obj):
        payments = list(obj.payments.all())
        if not payments:
            return "unpaid"
        return payments[0].status

    def get_payment_status(self, obj):
        return self._latest_payment_status(obj)

    def get_payment_status_display(self, obj):
        labels = {
            "unpaid": "پرداخت‌نشده",
            "initiating": "در حال شروع پرداخت",
            "verifying": "در حال تأیید پرداخت",
            "unknown": "نیازمند بررسی وضعیت پرداخت",
            "pending": "در انتظار پرداخت",
            "success": "پرداخت‌شده",
            "failed": "پرداخت ناموفق",
            "cancelled": "پرداخت لغوشده",
        }
        return labels.get(self._latest_payment_status(obj), "نامشخص")

    class Meta:
        model = Order
        fields = [
            "id",
            "order_number",
            "status",
            "status_display",
            "status_history",
            "payment_status",
            "payment_status_display",
            "first_name",
            "last_name",
            "mobile",
            "province",
            "province_display",
            "city",
            "address",
            "postal_code",
            "shipping_method_name",
            "shipping_cost",
            "packaging_cost",
            "shipping_actual_weight_grams",
            "shipping_volumetric_weight_grams",
            "shipping_billable_weight_grams",
            "shipping_is_free",
            "packaging_is_free",
            "subtotal",
            "vat_amount",
            "discount_amount",
            "total_amount",
            "tracking_code",
            "carrier_name",
            "handed_to_carrier_at",
            "notes",
            "items",
            "created_at",
        ]


class StaffOrderQueueSerializer(OrderSerializer):
    inventory_document_status = serializers.SerializerMethodField()
    inventory_document_status_display = serializers.SerializerMethodField()

    class Meta(OrderSerializer.Meta):
        fields = OrderSerializer.Meta.fields + [
            "inventory_document_status",
            "inventory_document_status_display",
        ]

    def get_inventory_document_status(self, obj):
        document = getattr(obj, "inventory_sale_document", None)
        return document.status if document else None

    def get_inventory_document_status_display(self, obj):
        document = getattr(obj, "inventory_sale_document", None)
        return document.get_status_display() if document else "سند خروج ایجاد نشده"


class CreateOrderSerializer(serializers.Serializer):
    items = serializers.ListField(
        child=serializers.DictField(),
    )
    shipping_method_slug = serializers.SlugField()
    province = serializers.CharField(max_length=30)
    city_code = serializers.CharField(max_length=10)
    address = serializers.CharField(min_length=10)
    postal_code = serializers.CharField(
        max_length=10,
        allow_blank=True,
        required=False,
        default="",
    )
    first_name = serializers.CharField(max_length=100)
    last_name = serializers.CharField(max_length=100)
    mobile = serializers.RegexField(r"^09\d{9}$")
    notes = serializers.CharField(
        allow_blank=True,
        required=False,
        default="",
    )
    quote_token = serializers.CharField(write_only=True, max_length=10000)

    def validate(self, data):
        if not data["items"]:
            raise serializers.ValidationError(
                {"items": "سبد خرید خالی است."}
            )

        try:
            price_quote = signing.loads(
                data["quote_token"],
                salt="orders.checkout-price-quote",
                max_age=600,
            )
        except signing.BadSignature:
            raise serializers.ValidationError({
                "quote_token": "پیش‌نمایش قیمت منقضی یا نامعتبر است؛ دوباره محاسبه کنید."
            })

        request = self.context.get("request")
        if (
            not request
            or price_quote.get("user_id") != request.user.pk
            or not price_quote.get("quote_id")
        ):
            raise serializers.ValidationError({
                "quote_token": "پیش‌نمایش قیمت متعلق به این کاربر نیست."
            })

        quantities = {}

        for item in data["items"]:
            try:
                variant_id = int(item["variant_id"])
                quantity = int(item["quantity"])
            except (KeyError, ValueError, TypeError):
                raise serializers.ValidationError(
                    {"items": "داده ارسالی نامعتبر است."}
                )

            if variant_id <= 0 or quantity <= 0:
                raise serializers.ValidationError(
                    {"items": "شناسه و تعداد باید بزرگ‌تر از صفر باشند."}
                )

            quantities[variant_id] = (
                quantities.get(variant_id, 0) + quantity
            )

        variants = ProductVariant.objects.select_related(
            "product__brand"
        ).filter(id__in=quantities)

        if variants.count() != len(quantities):
            raise serializers.ValidationError(
                {"items": "محصولی در سبد شما یافت نشد."}
            )

        for variant in variants:
            if not variant.is_active or not variant.product.is_active:
                raise serializers.ValidationError(
                    {
                        "items": (
                            f"{variant.product.name_fa} دیگر موجود نیست."
                        )
                    }
                )

        restricted_variants = [
            variant
            for variant in variants
            if variant.product.minimum_age is not None
        ]

        if restricted_variants:
            request = self.context.get("request")
            user = getattr(request, "user", None)
            user_profile = getattr(user, "profile", None)
            birth_date = getattr(user_profile, "birth_date", None)

            if not birth_date:
                raise serializers.ValidationError(
                    {
                        "items": (
                            "برای خرید این محصول، ابتدا تاریخ تولد "
                            "خود را در پروفایل ثبت کنید."
                        )
                    }
                )

            today = timezone.localdate()
            age = (
                today.year
                - birth_date.year
                - (
                    (today.month, today.day)
                    < (birth_date.month, birth_date.day)
                )
            )

            for variant in restricted_variants:
                minimum_age = variant.product.minimum_age

                if age < minimum_age:
                    raise serializers.ValidationError(
                        {
                            "items": (
                                f"سن شما برای خرید "
                                f"{variant.product.name_fa} کافی نیست. "
                                f"حداقل سن مجاز: {minimum_age} سال."
                            )
                        }
                    )

        city = (
            City.objects.select_related("province")
            .filter(
                code=data["city_code"],
                province__slug=data["province"],
                province__is_active=True,
                is_active=True,
            )
            .first()
        )

        if not city:
            raise serializers.ValidationError(
                {
                    "city_code": (
                        "شهر انتخاب‌شده معتبر نیست یا به استان "
                        "انتخاب‌شده تعلق ندارد."
                    )
                }
            )

        try:
            method = ShippingMethod.objects.get(
                slug=data["shipping_method_slug"],
                is_active=True,
            )
        except ShippingMethod.DoesNotExist:
            raise serializers.ValidationError(
                {
                    "shipping_method_slug": "روش ارسال نامعتبر است."
                }
            )

        quoted_items = {
            int(item["variant_id"]): int(item["quantity"])
            for item in price_quote.get("items", [])
        }
        if quoted_items != quantities:
            raise serializers.ValidationError({
                "quote_token": "سبد خرید پس از محاسبه قیمت تغییر کرده است؛ دوباره محاسبه کنید."
            })
        if (
            price_quote.get("province") != data["province"]
            or price_quote.get("city_code") != city.code
            or price_quote.get("shipping_method_slug") != method.slug
        ):
            raise serializers.ValidationError({
                "quote_token": "اطلاعات ارسال پس از محاسبه قیمت تغییر کرده است؛ دوباره محاسبه کنید."
            })

        data["_price_quote"] = price_quote
        data["_quantities"] = quantities
        data["_method"] = method
        data["_city"] = city

        return data

    def create(self, validated_data):
        request = self.context["request"]
        user = request.user
        quantities = validated_data["_quantities"]
        method = validated_data["_method"]
        city = validated_data["_city"]
        price_quote = validated_data["_price_quote"]
        now = timezone.now()

        reservation_minutes = getattr(
            settings,
            "STOCK_RESERVATION_MINUTES",
            30,
        )
        expires_at = now + timedelta(minutes=reservation_minutes)

        with transaction.atomic():
            quote_record = (
                CheckoutPriceQuote.objects.select_for_update()
                .filter(pk=price_quote.get("quote_id"), user=user)
                .first()
            )
            signed_payload = {
                key: value
                for key, value in price_quote.items()
                if key != "quote_id"
            }
            if (
                quote_record is None
                or quote_record.consumed_at is not None
                or quote_record.expires_at <= now
                or quote_record.payload != signed_payload
            ):
                raise serializers.ValidationError({
                    "quote_token": "این پیش‌نمایش قبلاً استفاده شده یا منقضی است؛ دوباره محاسبه کنید."
                })

            # Lock variants in a consistent order to prevent overselling.
            variants = list(
                ProductVariant.objects.select_for_update()
                .select_related("product__brand")
                .filter(id__in=quantities)
                .order_by("id")
            )

            if len(variants) != len(quantities):
                raise serializers.ValidationError(
                    {"items": "یکی از محصولات دیگر در دسترس نیست."}
                )

            variants_by_id = {
                variant.id: variant
                for variant in variants
            }

            # Recheck quoted SKU and price while variant rows are locked.
            quoted_by_id = {
                int(item["variant_id"]): item
                for item in price_quote["items"]
            }
            for variant_id, quantity in quantities.items():
                variant = variants_by_id[variant_id]
                quoted = quoted_by_id.get(variant_id)
                if (
                    not quoted
                    or int(quoted["quantity"]) != quantity
                    or quoted["sku"] != variant.sku
                    or Decimal(quoted["unit_price"]) != variant.price
                ):
                    raise serializers.ValidationError({
                        "price_changed": (
                            f"قیمت یا مشخصات {variant.product.name_fa} تغییر کرده است؛ "
                            "پیش‌نمایش جدید را بررسی و تأیید کنید."
                        )
                    })

            # Recheck product availability after acquiring locks.
            for variant_id in quantities:
                variant = variants_by_id[variant_id]

                if not variant.is_active or not variant.product.is_active:
                    raise serializers.ValidationError(
                        {
                            "items": (
                                f"{variant.product.name_fa} دیگر موجود نیست."
                            )
                        }
                    )

            variant_ids = list(quantities.keys())

            # Mark old active reservations as expired.
            StockReservation.objects.filter(
                variant_id__in=variant_ids,
                status="active",
                expires_at__lte=now,
            ).update(
                status="expired",
                released_at=now,
            )

            # Validate availability using one grouped inventory snapshot.
            inventory_by_variant = get_variants_inventory(
                variants,
                now=now,
            )

            for variant_id, quantity in quantities.items():
                variant = variants_by_id[variant_id]
                available = inventory_by_variant[variant_id]["available"]

                if available < quantity:
                    raise serializers.ValidationError(
                        {
                            "items": (
                                "موجودی قابل سفارش "
                                f"{variant.product.name_fa} کافی نیست. "
                                f"موجودی قابل خرید: {available}"
                            )
                        }
                    )

            # Recalculate discounts while campaign rows are locked. The quote
            # is accepted only if its complete discount allocation is unchanged.
            discount_result = calculate_discounts(
                user=user,
                variants=variants,
                quantities=quantities,
                discount_code=price_quote.get("discount_code", ""),
                now=now,
                lock=True,
            )
            discount_amount = Decimal(discount_result["discount_amount"])
            discounted_subtotal = Decimal(discount_result["discounted_subtotal"])
            if (
                price_quote.get("discount_amount") != int(discount_amount)
                or price_quote.get("discounted_subtotal") != int(discounted_subtotal)
                or price_quote.get("discounts") != discount_result["discounts"]
                or price_quote.get("discount_lines") != discount_result["lines"]
            ):
                raise serializers.ValidationError({
                    "price_changed": (
                        "شرایط یا ظرفیت تخفیف تغییر کرده است؛ پیش‌نمایش جدید را "
                        "بررسی و دوباره تأیید کنید."
                    )
                })
            discount_lines_by_id = {
                item["variant_id"]: item
                for item in discount_result["lines"]
            }

            # Build order items using trusted database data.
            subtotal = Decimal("0")
            items_data = []
            shipping_items = []

            for variant_id, quantity in quantities.items():
                variant = variants_by_id[variant_id]
                item_subtotal = variant.price * quantity
                subtotal += item_subtotal

                primary = variant.product.images.filter(
                    is_primary=True
                ).first()

                image_url = (
                    primary.image.url
                    if primary and primary.image
                    else ""
                )

                label_parts = [
                    variant.flavor,
                    variant.weight,
                    f"{variant.servings} سروینگ" if variant.servings is not None else "",
                    variant.size,
                    variant.color,
                ]
                label_parts.extend(
                    f"{key}: {value}"
                    for key, value in sorted((variant.attributes or {}).items())
                )
                label = " - ".join(part for part in label_parts if part)

                items_data.append(
                    {
                        "variant": variant,
                        "product_name": variant.product.name_fa,
                        "product_slug": variant.product.slug,
                        "brand_name": variant.product.brand.name,
                        "variant_label": label,
                        "image_url": image_url,
                        "price": variant.price,
                        "quantity": quantity,
                        "subtotal": item_subtotal,
                    }
                )

                shipping_items.append(
                    {
                        "variant": variant,
                        "quantity": quantity,
                    }
                )

            # Calculate shipping and packaging from trusted product data.
            try:
                shipping_result = calculate_shipping(
                    method=method,
                    province=validated_data["province"],
                    city=city,
                    subtotal=discounted_subtotal,
                    items=shipping_items,
                )
            except ShippingCalculationError as exc:
                raise serializers.ValidationError(
                    {"shipping_method_slug": str(exc)}
                ) from exc

            shipping_snapshot = shipping_result["snapshot"]

            item_snapshots_by_variant = {
                snapshot["variant"].id: snapshot
                for snapshot in shipping_result["item_snapshots"]
            }

            # VAT calculation remains based on the products subtotal.
            vat_rate = getattr(settings, "VAT_RATE", 0.10)
            vat_amount = (
                discounted_subtotal * Decimal(str(vat_rate))
            ).quantize(Decimal("1"))

            shipping_cost = shipping_result["shipping_cost"]
            packaging_cost = shipping_result["packaging_cost"]

            quoted_totals = {
                "subtotal": int(subtotal),
                "discount_amount": int(discount_amount),
                "discounted_subtotal": int(discounted_subtotal),
                "vat_amount": int(vat_amount),
                "shipping_cost": int(shipping_cost),
                "packaging_cost": int(packaging_cost),
                "total_amount": int(
                    discounted_subtotal + shipping_cost + packaging_cost + vat_amount
                ),
            }
            if (
                price_quote.get("vat_rate") != str(vat_rate)
                or price_quote.get("shipping_snapshot") != shipping_snapshot
            ):
                raise serializers.ValidationError({
                    "price_changed": (
                        "مالیات یا شرایط ارسال تغییر کرده است؛ پیش‌نمایش جدید را "
                        "بررسی و دوباره تأیید کنید."
                    )
                })

            for field, current_value in quoted_totals.items():
                if price_quote.get(field) != current_value:
                    raise serializers.ValidationError({
                        "price_changed": (
                            "مبلغ نهایی سفارش تغییر کرده است؛ پیش‌نمایش جدید را "
                            "بررسی و دوباره تأیید کنید."
                        )
                    })

            total = (
                discounted_subtotal
                + shipping_cost
                + packaging_cost
                + vat_amount
            )

            order = Order.objects.create(
                user=user,
                first_name=validated_data["first_name"],
                last_name=validated_data["last_name"],
                mobile=validated_data["mobile"],
                province=validated_data["province"],
                city=city.name,
                address=validated_data["address"],
                postal_code=validated_data.get("postal_code", ""),
                shipping_method=method,
                shipping_method_name=method.name,
                shipping_cost=shipping_cost,
                packaging_cost=packaging_cost,
                shipping_actual_weight_grams=(
                    shipping_result["shipping_actual_weight_grams"]
                ),
                shipping_volumetric_weight_grams=(
                    shipping_result["shipping_volumetric_weight_grams"]
                ),
                shipping_billable_weight_grams=(
                    shipping_result["shipping_billable_weight_grams"]
                ),
                shipping_is_free=shipping_result["shipping_is_free"],
                packaging_is_free=shipping_result["packaging_is_free"],
                shipping_calculation_snapshot=shipping_snapshot,
                subtotal=subtotal,
                vat_amount=vat_amount,
                discount_amount=discount_amount,
                pricing_snapshot={
                    "version": 1,
                    "quoted_at": price_quote.get("issued_at"),
                    "items": [
                        {
                            "variant_id": item["variant_id"],
                            "sku": item["sku"],
                            "product_name": variants_by_id[int(item["variant_id"])].product.name_fa,
                            "variant_label": " - ".join(filter(None, [
                                variants_by_id[int(item["variant_id"])].flavor,
                                variants_by_id[int(item["variant_id"])].weight,
                                variants_by_id[int(item["variant_id"])].size,
                                variants_by_id[int(item["variant_id"])].color,
                                *[
                                    f"{key}: {value}"
                                    for key, value in variants_by_id[int(item["variant_id"])].attributes.items()
                                ],
                            ])),
                            "quantity": item["quantity"],
                            "unit_price": item["unit_price"],
                            "gross_line_subtotal": str(
                                variants_by_id[int(item["variant_id"])].price
                                * int(item["quantity"])
                            ),
                            "discount_amount": str(
                                discount_lines_by_id[int(item["variant_id"])]["discount_amount"]
                            ),
                            "line_subtotal": str(
                                discount_lines_by_id[int(item["variant_id"])]["line_subtotal"]
                            ),
                        }
                        for item in price_quote["items"]
                    ],
                    "subtotal": str(subtotal),
                    "discounts": price_quote.get("discounts", []),
                    "discounted_subtotal": str(discounted_subtotal),
                    "vat_rate": str(vat_rate),
                    "vat_amount": str(vat_amount),
                    "shipping_cost": str(shipping_cost),
                    "packaging_cost": str(packaging_cost),
                    "discount_amount": str(discount_amount),
                    "total_amount": str(total),
                },
                total_amount=total,
                notes=validated_data.get("notes", ""),
                reservation_expires_at=expires_at,
            )

            if discount_result.get("_campaigns"):
                record_discount_redemptions(
                    result=discount_result,
                    order=order,
                    user=user,
                )

            OrderStatusHistory.objects.create(
                order=order,
                old_status="",
                new_status="pending",
                changed_by=user,
                note="ایجاد سفارش توسط مشتری.",
            )

            for item in items_data:
                variant = item.pop("variant")
                quantity = item["quantity"]

                shipping_item = item_snapshots_by_variant[variant.id]

                OrderItem.objects.create(
                    order=order,
                    variant=variant,
                    discount_amount=Decimal(
                        discount_lines_by_id[variant.id]["discount_amount"]
                    ),
                    **item,
                    shipping_weight_grams=(
                        shipping_item["shipping_weight_grams"]
                    ),
                    shipping_length_cm=(
                        shipping_item["shipping_length_cm"]
                    ),
                    shipping_width_cm=(
                        shipping_item["shipping_width_cm"]
                    ),
                    shipping_height_cm=(
                        shipping_item["shipping_height_cm"]
                    ),
                    requires_cold_shipping=(
                        shipping_item["requires_cold_shipping"]
                    ),
                    requires_special_packaging=(
                        shipping_item["requires_special_packaging"]
                    ),
                    special_packaging_cost=(
                        shipping_item["special_packaging_cost"]
                    ),
                )

                reservation = StockReservation.objects.create(
                    order=order,
                    variant=variant,
                    quantity=quantity,
                    expires_at=expires_at,
                )

                try:
                    allocate_stock_reservation(
                        reservation,
                        now=now,
                    )
                except DjangoValidationError as exc:
                    raise serializers.ValidationError(
                        {"items": str(exc)}
                    ) from exc

            quote_record.consumed_at = now
            quote_record.save(update_fields=["consumed_at"])

            return order
