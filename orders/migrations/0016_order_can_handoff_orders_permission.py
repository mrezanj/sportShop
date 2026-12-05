from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("orders", "0015_order_carrier_handoff"),
    ]

    operations = [
        migrations.AlterModelOptions(
            name="order",
            options={
                "ordering": ["-created_at"],
                "permissions": [
                    ("can_manage_order_status", "Can manage order status"),
                    ("can_manage_order_shipping_cost", "Can manage order shipping cost"),
                    ("can_handoff_orders", "Can hand off prepared orders to carriers"),
                ],
                "verbose_name": "سفارش",
                "verbose_name_plural": "سفارش‌ها",
            },
        ),
    ]
