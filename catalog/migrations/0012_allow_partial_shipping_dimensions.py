from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0011_discount_campaign_management_permission"),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name="productvariant",
            name="variant_shipping_dimensions_all_or_none",
        ),
    ]
