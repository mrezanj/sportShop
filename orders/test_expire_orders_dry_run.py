from datetime import timedelta
from decimal import Decimal
from io import StringIO

from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from catalog.models import Brand, Category, Product, ProductVariant
from orders.models import Order, OrderStatusHistory, StockReservation
from payments.models import Payment


class ExpireOrdersDryRunTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="expire-dry-run-user",
            password="test-password",
        )
        brand = Brand.objects.create(
            name="Dry Run Brand",
            slug="dry-run-brand",
        )
        category = Category.objects.create(
            name="Dry Run Category",
            slug="dry-run-category",
        )
        product = Product.objects.create(
            name_fa="محصول آزمایشی اجرای خشک",
            slug="dry-run-product",
            brand=brand,
            category=category,
            description="Dry-run test product",
        )
        self.variant = ProductVariant.objects.create(
            product=product,
            price=Decimal("100000"),
            stock=5,
        )

    def create_expired_order(self, order_suffix, payment_status=None):
        expires_at = timezone.now() - timedelta(minutes=5)
        order = Order.objects.create(
            user=self.user,
            first_name="Test",
            last_name="User",
            mobile="09123456789",
            province="tehran",
            city="تهران",
            address="آدرس آزمایشی معتبر",
            subtotal=Decimal("200000"),
            vat_amount=Decimal("20000"),
            total_amount=Decimal("220000"),
            status="pending",
            reservation_expires_at=expires_at,
        )
        order.order_number = f"DRY-RUN-{order_suffix}"
        order.save(update_fields=["order_number"])

        reservation = StockReservation.objects.create(
            order=order,
            variant=self.variant,
            quantity=2,
            status="active",
            expires_at=expires_at,
        )

        payment = None
        if payment_status:
            payment = Payment.objects.create(
                order=order,
                gateway="mock",
                amount=order.total_amount,
                status=payment_status,
            )

        return order, reservation, payment

    def run_dry_run(self):
        output = StringIO()
        call_command("expire_orders", "--dry-run", stdout=output)
        return output.getvalue()

    def test_dry_run_reports_eligible_order_without_changing_data(self):
        order, reservation, _ = self.create_expired_order("ELIGIBLE")

        output = self.run_dry_run()

        order.refresh_from_db()
        reservation.refresh_from_db()
        self.variant.refresh_from_db()

        self.assertIn("WOULD EXPIRE", output)
        self.assertIn(order.order_number, output)
        self.assertIn("active reservations=1", output)
        self.assertIn("reserved units=2", output)
        self.assertIn("Would expire orders: 1", output)
        self.assertIn("no database changes were made", output)

        self.assertEqual(order.status, "pending")
        self.assertEqual(reservation.status, "active")
        self.assertIsNone(reservation.released_at)
        self.assertEqual(self.variant.stock, 5)
        self.assertFalse(OrderStatusHistory.objects.filter(order=order).exists())

    def test_dry_run_skips_orders_with_unresolved_payments(self):
        order, reservation, payment = self.create_expired_order(
            "UNRESOLVED",
            payment_status="pending",
        )

        output = self.run_dry_run()

        order.refresh_from_db()
        reservation.refresh_from_db()
        payment.refresh_from_db()

        self.assertIn("SKIP", output)
        self.assertIn(order.order_number, output)
        self.assertIn("unresolved payment statuses=['pending']", output)
        self.assertIn("Would expire orders: 0", output)
        self.assertIn("Skipped orders with unresolved payments: 1", output)

        self.assertEqual(order.status, "pending")
        self.assertEqual(reservation.status, "active")
        self.assertIsNone(reservation.released_at)
        self.assertEqual(payment.status, "pending")
        self.assertFalse(OrderStatusHistory.objects.filter(order=order).exists())
