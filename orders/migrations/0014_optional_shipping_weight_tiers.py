import django.core.validators
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("orders", "0013_shippingsurchargerule"),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name="shippingrate",
            name="shipping_rate_included_weight_positive",
        ),
        migrations.RemoveConstraint(
            model_name="shippingrate",
            name="shipping_rate_weight_step_positive",
        ),
        migrations.AlterField(
            model_name="shippingrate",
            name="included_weight_grams",
            field=models.PositiveIntegerField(
                blank=True,
                default=None,
                help_text="فقط زمانی لازم است که هزینه اضافه‌وزن فعال باشد؛ برای غیرفعال‌کردن اضافه‌وزن خالی بگذارید.",
                null=True,
                validators=[django.core.validators.MinValueValidator(1)],
                verbose_name="وزن مشمول هزینه پایه (گرم)",
            ),
        ),
        migrations.AlterField(
            model_name="shippingrate",
            name="additional_weight_step_grams",
            field=models.PositiveIntegerField(
                blank=True,
                default=None,
                help_text="فقط زمانی لازم است که هزینه اضافه‌وزن فعال باشد؛ برای غیرفعال‌کردن اضافه‌وزن خالی بگذارید.",
                null=True,
                validators=[django.core.validators.MinValueValidator(1)],
                verbose_name="هر پله وزن اضافه (گرم)",
            ),
        ),
        migrations.AlterField(
            model_name="shippingrate",
            name="additional_weight_cost",
            field=models.DecimalField(
                blank=True,
                decimal_places=0,
                default=None,
                help_text="برای غیرفعال‌کردن محاسبه پله‌ای وزن، این فیلد و دو فیلد وزن را خالی بگذارید یا هزینه را صفر کنید.",
                max_digits=12,
                null=True,
                validators=[django.core.validators.MinValueValidator(0)],
                verbose_name="هزینه هر پله وزن اضافه (تومان)",
            ),
        ),
        migrations.AddConstraint(
            model_name="shippingrate",
            constraint=models.CheckConstraint(
                condition=(
                    models.Q(("additional_weight_cost__isnull", True))
                    | models.Q(("additional_weight_cost", 0))
                    | (
                        models.Q(("included_weight_grams__isnull", False))
                        & models.Q(("included_weight_grams__gt", 0))
                        & models.Q(("additional_weight_step_grams__isnull", False))
                        & models.Q(("additional_weight_step_grams__gt", 0))
                    )
                ),
                name="shipping_rate_weight_tiers_valid_when_costed",
            ),
        ),
    ]
