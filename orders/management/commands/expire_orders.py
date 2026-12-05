from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from payments.models import Payment
from catalog.models import ProductVariant
from orders.models import Order, StockReservation
from orders.services import cancel_locked_order


UNRESOLVED_PAYMENT_STATUSES = ["pending", "initiating", "verifying", "unknown"]


class Command(BaseCommand):
    help = "Expire unpaid orders and release their stock reservations."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Report eligible expired orders without changing any data.",
        )

    def handle(self, *args, **options):
        now = timezone.now()

        expired_order_ids = list(
            Order.objects.filter(
                status="pending",
                reservation_expires_at__isnull=False,
                reservation_expires_at__lte=now,
            )
            .order_by("id")
            .values_list("id", flat=True)
        )

        if options["dry_run"]:
            self.handle_dry_run(expired_order_ids, now)
            return

        expired_count = 0

        for order_id in expired_order_ids:
            with transaction.atomic():
                order = (
                    Order.objects.select_for_update()
                    .filter(
                        pk=order_id,
                        status="pending",
                        reservation_expires_at__isnull=False,
                        reservation_expires_at__lte=now,
                    )
                    .first()
                )

                # The order may have been paid or cancelled meanwhile.
                if order is None:
                    continue

                unresolved_payment_exists = Payment.objects.filter(
                    order=order,
                    status__in=UNRESOLVED_PAYMENT_STATUSES,
                ).exists()

                if unresolved_payment_exists:
                    continue

                variant_ids = list(
                    StockReservation.objects.filter(order=order)
                    .values_list("variant_id", flat=True)
                    .distinct()
                    .order_by("variant_id")
                )

                # Keep the same lock order as payment and manual cancellation.
                list(
                    ProductVariant.objects.select_for_update()
                    .filter(id__in=variant_ids)
                    .order_by("id")
                )

                reservations = list(
                    StockReservation.objects.select_for_update()
                    .filter(order=order)
                    .order_by("variant_id")
                )

                cancel_locked_order(
                    order,
                    reservations,
                    now,
                    note="لغو خودکار سفارش به علت پایان مهلت رزرو موجودی.",
                )

                expired_count += 1

        self.stdout.write(self.style.SUCCESS(f"Expired orders: {expired_count}"))
        self.stdout.write(self.style.SUCCESS("Cancelled active payments: 0"))

    def handle_dry_run(self, expired_order_ids, now):
        eligible_count = 0
        skipped_payment_count = 0

        self.stdout.write(
            self.style.WARNING(
                f"DRY RUN - checked at {now.isoformat()}"
            )
        )

        for order_id in expired_order_ids:
            order = (
                Order.objects.filter(
                    pk=order_id,
                    status="pending",
                    reservation_expires_at__isnull=False,
                    reservation_expires_at__lte=now,
                )
                .first()
            )

            # The order may have changed after the initial candidate query.
            if order is None:
                continue

            unresolved_statuses = list(
                Payment.objects.filter(
                    order=order,
                    status__in=UNRESOLVED_PAYMENT_STATUSES,
                )
                .order_by("id")
                .values_list("status", flat=True)
            )

            if unresolved_statuses:
                skipped_payment_count += 1
                self.stdout.write(
                    f"SKIP order #{order.pk} ({order.order_number}): "
                    f"unresolved payment statuses={unresolved_statuses}"
                )
                continue

            active_reservations = list(
                StockReservation.objects.filter(
                    order=order,
                    status="active",
                ).order_by("variant_id", "id")
            )
            reserved_units = sum(
                reservation.quantity for reservation in active_reservations
            )
            eligible_count += 1

            self.stdout.write(
                f"WOULD EXPIRE order #{order.pk} ({order.order_number}): "
                f"active reservations={len(active_reservations)}, "
                f"reserved units={reserved_units}"
            )

        self.stdout.write(
            self.style.SUCCESS(f"Would expire orders: {eligible_count}")
        )
        self.stdout.write(
            f"Skipped orders with unresolved payments: {skipped_payment_count}"
        )
        self.stdout.write(
            self.style.WARNING("Dry run complete: no database changes were made.")
        )
