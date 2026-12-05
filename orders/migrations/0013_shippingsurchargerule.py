import django.core.validators
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("orders", "0012_returnrequesthistory"),
    ]

    operations = [
        migrations.CreateModel(
            name="ShippingSurchargeRule",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("dimension", models.CharField(choices=[("length", "طول"), ("width", "عرض"), ("height", "ارتفاع")], max_length=10, verbose_name="بُعد بسته")),
                ("threshold_cm", models.DecimalField(decimal_places=2, max_digits=8, validators=[django.core.validators.MinValueValidator(0)], verbose_name="حد آستانه (سانتی‌متر)", help_text="اگر بُعد انتخاب‌شده از این مقدار بیشتر باشد، هزینه اضافه اعمال می‌شود.")),
                ("surcharge_cost", models.DecimalField(decimal_places=0, max_digits=12, validators=[django.core.validators.MinValueValidator(0)], verbose_name="هزینه اضافه هر واحد (تومان)", help_text="این مبلغ برای هر واحد محصولی که از حد بُعد تعیین‌شده عبور کند، اضافه می‌شود.")),
                ("is_active", models.BooleanField(default=True, verbose_name="فعال")),
                ("rate", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="dimension_surcharge_rules", to="orders.shippingrate", verbose_name="تعرفه ارسال")),
            ],
            options={
                "verbose_name": "قانون هزینه اضافه ابعاد",
                "verbose_name_plural": "قوانین هزینه اضافه ابعاد",
                "ordering": ["dimension", "threshold_cm", "id"],
            },
        ),
        migrations.AddConstraint(
            model_name="shippingsurchargerule",
            constraint=models.CheckConstraint(condition=models.Q(("threshold_cm__gte", 0)), name="shipping_dimension_threshold_nonnegative"),
        ),
        migrations.AddConstraint(
            model_name="shippingsurchargerule",
            constraint=models.CheckConstraint(condition=models.Q(("surcharge_cost__gte", 0)), name="shipping_dimension_surcharge_nonnegative"),
        ),
    ]
