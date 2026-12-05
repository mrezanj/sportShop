from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand
from django.db import transaction

ROLE_PERMISSIONS = {
    "مدیر داخلی": [
        "inventory.can_approve_inventory_document",
        "inventory.can_view_inventory_reports",
        "inventory.can_manage_inventory_thresholds",
        "orders.can_manage_order_status",
        "orders.can_manage_order_shipping_cost",
        "orders.can_manage_order_discrepancies",
        "orders.can_review_return_requests",
    ],
    "حسابدار": [
        "inventory.can_review_inventory_document",
        "inventory.can_view_inventory_reports",
    ],
    "انباردار": [
        "inventory.can_create_inventory_document",
        "orders.can_handoff_orders",
    ],
    "مشاور": [],
    "مشتری": [],
}

EXECUTIVE_GROUPS = ("مدیرعامل", "رئیس هیئت‌مدیره")
BUSINESS_APP_LABELS = ("catalog", "inventory", "orders", "payments", "cart", "core", "locations", "users")


class Command(BaseCommand):
    help = "Create/update standard SportShop staff groups and their operation permissions."

    @transaction.atomic
    def handle(self, *args, **options):
        groups = {}
        for name in (*EXECUTIVE_GROUPS, *ROLE_PERMISSIONS.keys()):
            groups[name], _ = Group.objects.get_or_create(name=name)

        # One-time, repeatable migration from the old registrar role.
        # If an account already has another explicit business role, keep that
        # role rather than creating an unintended multi-role account. A customer
        # role is replaced because the legacy registrar assignment is explicit.
        legacy_group = Group.objects.filter(name="ثبت‌کننده").first()
        if legacy_group and legacy_group.pk != groups["انباردار"].pk:
            higher_or_specialized_roles = set(EXECUTIVE_GROUPS) | {
                name for name in ROLE_PERMISSIONS
                if name not in {"انباردار", "مشتری"}
            }
            for legacy_user in legacy_group.user_set.select_for_update().all():
                if legacy_user.is_superuser:
                    continue
                has_other_business_role = legacy_user.groups.filter(
                    name__in=higher_or_specialized_roles,
                ).exclude(pk=legacy_group.pk).exists()
                if has_other_business_role:
                    legacy_user.groups.remove(groups["مشتری"])
                    continue
                legacy_user.groups.remove(groups["مشتری"])
                groups["انباردار"].user_set.add(legacy_user)
            legacy_group.delete()

        # Executive groups receive business permissions without destructive delete
        # access, customer profile access, OTP security records, or Django auth admin.
        executive_permissions = Permission.objects.filter(
            content_type__app_label__in=BUSINESS_APP_LABELS
        ).exclude(
            content_type__model__in=("otpcode", "otpfailedattempt", "otprequestlimit", "profile")
        ).exclude(codename__startswith="delete_")
        for name in EXECUTIVE_GROUPS:
            groups[name].permissions.set(executive_permissions)

        for name, codenames in ROLE_PERMISSIONS.items():
            permissions = []
            for codename in codenames:
                app_label, permission_codename = codename.split(".", 1)
                permission = Permission.objects.filter(
                    content_type__app_label=app_label,
                    codename=permission_codename,
                ).first()
                if permission is None:
                    self.stderr.write(self.style.WARNING(f"Permission not found: {codename}"))
                    continue
                permissions.append(permission)
            groups[name].permissions.set(permissions)

        self.stdout.write(self.style.SUCCESS("Standard staff role groups configured."))
