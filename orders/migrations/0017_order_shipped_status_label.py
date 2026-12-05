from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("orders", "0016_order_can_handoff_orders_permission"),
    ]

    operations = [
        migrations.AlterField(
            model_name="order",
            name="status",
            field=models.CharField(
                choices=[
                    ("pending", "در انتظار پرداخت"),
                    ("paid", "پرداخت شده"),
                    ("processing", "در حال آماده‌سازی سفارش"),
                    ("shipped", "تحویل داده شده به شرکت حمل‌ونقل"),
                    ("delivered", "تحویل شده"),
                    ("cancelled", "لغو شده"),
                    ("discrepancy", "دارای مغایرت"),
                ],
                default="pending",
                max_length=20,
                verbose_name="وضعیت",
            ),
        ),
    ]
