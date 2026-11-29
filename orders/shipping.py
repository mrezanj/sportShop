
from decimal import Decimal, ROUND_CEILING

from locations.models import City
from .models import ShippingConfiguration, ShippingRate


class ShippingCalculationError(Exception):
    """Raised when shipping cannot be calculated safely."""


DEFAULT_VOLUMETRIC_DIVISOR = 5000
DEFAULT_FREE_SHIPPING_THRESHOLD = Decimal("4000000")
DEFAULT_FREE_PACKAGING_THRESHOLD = Decimal("5000000")


def _decimal(value):
    return Decimal(str(value or 0))


def _get_shipping_rate(method, province, city):
    city_rate = (
        ShippingRate.objects.filter(
            method=method,
            province=province,
            city=city,
        )
        .first()
    )

    if city_rate:
        if not city_rate.is_active:
            raise ShippingCalculationError(
                "ارسال با این روش برای شهر انتخاب‌شده فعال نیست."
            )
        return city_rate

    province_rate = (
        ShippingRate.objects.filter(
            method=method,
            province=province,
            city__isnull=True,
        )
        .first()
    )

    if not province_rate or not province_rate.is_active:
        raise ShippingCalculationError(
            "برای این روش ارسال و مقصد انتخاب‌شده تعرفه فعالی ثبت نشده است."
        )

    return province_rate


def _get_configuration():
    configuration, _ = ShippingConfiguration.objects.get_or_create(
        singleton_key=1,
    )

    if not configuration.is_active:
        return {
            "volumetric_divisor": DEFAULT_VOLUMETRIC_DIVISOR,
            "free_shipping_threshold": DEFAULT_FREE_SHIPPING_THRESHOLD,
            "free_packaging_threshold": DEFAULT_FREE_PACKAGING_THRESHOLD,
        }

    return {
        "volumetric_divisor": configuration.volumetric_divisor,
        "free_shipping_threshold": _decimal(
            configuration.free_shipping_threshold
        ),
        "free_packaging_threshold": _decimal(
            configuration.free_packaging_threshold
        ),
    }


def _calculate_volumetric_weight(variant, divisor):
    dimensions = (
        variant.shipping_length_cm,
        variant.shipping_width_cm,
        variant.shipping_height_cm,
    )

    if all(value is None for value in dimensions):
        return 0

    # ابعاد مستقل و اختیاری‌اند؛ وزن حجمی فقط با تکمیل هر سه بُعد معنا دارد.
    if any(value is None for value in dimensions):
        return 0

    volume = (
        _decimal(variant.shipping_length_cm)
        * _decimal(variant.shipping_width_cm)
        * _decimal(variant.shipping_height_cm)
    )

    # The standard cm³ / divisor formula returns kilograms.
    # Convert to grams before rounding so the result matches all shipping
    # weight fields and weight-tier configuration.
    volumetric_weight_grams = (
        volume * Decimal("1000") / Decimal(divisor)
    )
    return int(
        volumetric_weight_grams.to_integral_value(
            rounding=ROUND_CEILING
        )
    )


def calculate_shipping(
    *,
    method,
    province,
    city,
    subtotal,
    items,
):
    """
    Calculate shipping and special packaging from trusted database data.

    Each item must contain:
        {
            "variant": ProductVariant instance,
            "quantity": positive integer,
        }

    city must be an active City instance.

    Returns calculated amounts and immutable item snapshots.
    """

    if not items:
        raise ShippingCalculationError("سبد خرید خالی است.")

    if not isinstance(city, City) or not city.pk:
        raise ShippingCalculationError(
            "شهر مقصد برای محاسبه ارسال معتبر نیست."
        )

    if not city.is_active or not city.province.is_active:
        raise ShippingCalculationError(
            "شهر یا استان انتخاب‌شده فعال نیست."
        )

    if city.province.slug != province:
        raise ShippingCalculationError(
            "شهر انتخاب‌شده متعلق به استان مقصد نیست."
        )

    if not method.is_active:
        raise ShippingCalculationError(
            "روش ارسال انتخاب‌شده فعال نیست."
        )

    if method.restricted_province and method.restricted_province != province:
        raise ShippingCalculationError(
            "این روش ارسال برای استان انتخاب‌شده قابل استفاده نیست."
        )

    if (
        method.restricted_city_id
        and method.restricted_city_id != city.pk
    ):
        raise ShippingCalculationError(
            "این روش ارسال فقط برای شهر مشخص‌شده قابل استفاده است."
        )

    if (
        method.restricted_city_id
        and method.restricted_city.province.slug != province
    ):
        raise ShippingCalculationError(
            "محدودیت شهر این روش ارسال با استان آن سازگار نیست."
        )

    configuration = _get_configuration()

    rate = _get_shipping_rate(
        method,
        province,
        city,
    )

    divisor = configuration["volumetric_divisor"]

    if divisor <= 0:
        raise ShippingCalculationError(
            "ضریب محاسبه وزن حجمی معتبر نیست."
        )

    actual_weight = 0
    volumetric_weight = 0
    packaging_cost = Decimal("0")
    requires_cold_shipping = False
    item_snapshots = []

    for item in items:
        variant = item["variant"]
        quantity = int(item["quantity"])

        if quantity <= 0:
            raise ShippingCalculationError(
                "تعداد محصولات برای محاسبه ارسال نامعتبر است."
            )

        # وزن خالی برای محصولاتی که محاسبه وزن ارسال در آن‌ها کاربرد ندارد،
        # معادل صفر در نظر گرفته می‌شود و مانع ثبت سفارش نیست.
        unit_weight = variant.shipping_weight_grams or 0

        unit_volumetric_weight = _calculate_volumetric_weight(
            variant,
            divisor,
        )

        actual_weight += unit_weight * quantity
        volumetric_weight += unit_volumetric_weight * quantity

        item_requires_cold = variant.product.requires_cold_shipping
        item_requires_packaging = variant.requires_special_packaging

        unit_packaging_cost = (
            _decimal(variant.special_packaging_cost)
            if item_requires_packaging
            else Decimal("0")
        )

        packaging_cost += unit_packaging_cost * quantity
        requires_cold_shipping = (
            requires_cold_shipping or item_requires_cold
        )

        item_snapshots.append(
            {
                "variant": variant,
                "quantity": quantity,
                "shipping_weight_grams": unit_weight,
                "shipping_length_cm": variant.shipping_length_cm,
                "shipping_width_cm": variant.shipping_width_cm,
                "shipping_height_cm": variant.shipping_height_cm,
                "requires_cold_shipping": item_requires_cold,
                "requires_special_packaging": item_requires_packaging,
                "special_packaging_cost": unit_packaging_cost,
            }
        )

    billable_weight = max(actual_weight, volumetric_weight)

    included_weight = rate.included_weight_grams
    additional_weight_step = rate.additional_weight_step_grams
    configured_additional_weight_cost = _decimal(
        rate.additional_weight_cost or 0
    )

    additional_steps = 0
    additional_weight_cost = Decimal("0")

    # Extra-weight tiers are optional. They are enabled only when a
    # positive per-step cost is configured; then both thresholds are required.
    if configured_additional_weight_cost > 0:
        if (
            included_weight is None
            or included_weight <= 0
            or additional_weight_step is None
            or additional_weight_step <= 0
        ):
            raise ShippingCalculationError(
                "برای هزینه اضافه‌وزن، وزن پایه و اندازه هر پله باید معتبر باشند."
            )

        if billable_weight > included_weight:
            extra_weight = billable_weight - included_weight

            additional_steps = int(
                (
                    Decimal(extra_weight)
                    / Decimal(additional_weight_step)
                ).to_integral_value(rounding=ROUND_CEILING)
            )

        additional_weight_cost = (
            Decimal(additional_steps) * configured_additional_weight_cost
        )

    base_shipping_cost = _decimal(rate.cost)

    # هزینه هر قانون ابعاد به تعداد واحدهای واجد شرط اعمال می‌شود؛
    # قوانین ابعاد و هزینه اضافه وزن با یکدیگر جمع می‌شوند.
    dimension_surcharges = []
    for rule in rate.dimension_surcharge_rules.filter(is_active=True):
        field_name = f"shipping_{rule.dimension}_cm"
        qualifying_quantity = sum(
            int(item["quantity"])
            for item in items
            if getattr(item["variant"], field_name) is not None
            and getattr(item["variant"], field_name) > rule.threshold_cm
        )
        if qualifying_quantity:
            dimension_surcharges.append({
                "rule_id": rule.id,
                "dimension": rule.dimension,
                "threshold_cm": str(rule.threshold_cm),
                "quantity": qualifying_quantity,
                "surcharge_cost": (
                    _decimal(rule.surcharge_cost) * qualifying_quantity
                ),
            })

    dimension_surcharge_cost = sum(
        (entry["surcharge_cost"] for entry in dimension_surcharges),
        Decimal("0"),
    )

    cold_shipping_cost = (
        _decimal(rate.cold_shipping_cost)
        if requires_cold_shipping
        else Decimal("0")
    )

    raw_shipping_cost = (
        base_shipping_cost
        + additional_weight_cost
        + dimension_surcharge_cost
        + cold_shipping_cost
    )

    subtotal = _decimal(subtotal)

    shipping_is_free = (
        subtotal >= configuration["free_shipping_threshold"]
    )

    packaging_is_free = (
        subtotal >= configuration["free_packaging_threshold"]
    )

    final_shipping_cost = (
        Decimal("0")
        if shipping_is_free
        else raw_shipping_cost
    )

    final_packaging_cost = (
        Decimal("0")
        if packaging_is_free
        else packaging_cost
    )

    snapshot = {
        "method_id": method.id,
        "method_name": method.name,
        "rate_id": rate.id,
        "province": province,
        "province_name": city.province.name,
        "city_id": city.id,
        "city_code": city.code,
        "city": city.name,
        "city_name": city.name,
        "county_name": city.county_name,
        "district_name": city.district_name,
        "volumetric_divisor": divisor,
        "actual_weight_grams": actual_weight,
        "volumetric_weight_grams": volumetric_weight,
        "billable_weight_grams": billable_weight,
        "included_weight_grams": included_weight,
        "additional_weight_step_grams": additional_weight_step,
        "additional_weight_steps": additional_steps,
        "base_shipping_cost": str(base_shipping_cost),
        "additional_weight_cost": str(additional_weight_cost),
        "dimension_surcharge_cost": str(dimension_surcharge_cost),
        "dimension_surcharges": [
            {
                **entry,
                "surcharge_cost": str(entry["surcharge_cost"]),
            }
            for entry in dimension_surcharges
        ],
        "cold_shipping_cost": str(cold_shipping_cost),
        "raw_shipping_cost": str(raw_shipping_cost),
        "shipping_is_free": shipping_is_free,
        "final_shipping_cost": str(final_shipping_cost),
        "raw_packaging_cost": str(packaging_cost),
        "packaging_is_free": packaging_is_free,
        "final_packaging_cost": str(final_packaging_cost),
        "free_shipping_threshold": str(
            configuration["free_shipping_threshold"]
        ),
        "free_packaging_threshold": str(
            configuration["free_packaging_threshold"]
        ),
        "requires_cold_shipping": requires_cold_shipping,
    }

    return {
        "rate": rate,
        "shipping_cost": final_shipping_cost,
        "packaging_cost": final_packaging_cost,
        "shipping_actual_weight_grams": actual_weight,
        "shipping_volumetric_weight_grams": volumetric_weight,
        "shipping_billable_weight_grams": billable_weight,
        "shipping_is_free": shipping_is_free,
        "packaging_is_free": packaging_is_free,
        "snapshot": snapshot,
        "item_snapshots": item_snapshots,
    }
