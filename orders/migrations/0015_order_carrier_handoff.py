from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("orders", "0014_optional_shipping_weight_tiers"),
    ]

    operations = [
        migrations.AddField(
            model_name="order",
            name="carrier_name",
            field=models.CharField(
                blank=True,
                max_length=100,
                verbose_name="شرکت حمل‌ونقل",
            ),
        ),
        migrations.AddField(
            model_name="order",
            name="handed_to_carrier_at",
            field=models.DateTimeField(
                blank=True,
                null=True,
                verbose_name="زمان تحویل به شرکت حمل‌ونقل",
            ),
        ),
    ]
