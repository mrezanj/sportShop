from datetime import timedelta

from django.contrib.auth.models import Group, Permission, User
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from users.models import Profile

from catalog.models import Brand, Category, Product, ProductVariant
from .models import (
    InventoryBatch,
    InventoryDocument,
    InventoryDocumentItem,
    InventoryDocumentLog,
    InventoryMovement,
    InventoryStockThreshold,
)


class InventoryDashboardAPITests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="dashboard_user", password="test-pass")
        self.manager = User.objects.create_user(username="dashboard_manager", password="test-pass")
        permission = Permission.objects.get(codename="can_view_inventory_reports")
        self.user.user_permissions.add(permission)
        manager_permissions = Permission.objects.filter(
            codename__in=[
                "can_approve_inventory_document",
                "can_manage_inventory_thresholds",
            ]
        )
        self.manager.user_permissions.add(*manager_permissions)

        self.brand = Brand.objects.create(name="Dashboard Brand", slug="dashboard-brand")
        self.category = Category.objects.create(name="Dashboard Category", slug="dashboard-category")
        self.product = Product.objects.create(
            name_fa="Dashboard Product",
            slug="dashboard-product",
            brand=self.brand,
            category=self.category,
            description="Test",
        )
        self.variant = ProductVariant.objects.create(
            product=self.product, price=1000, stock=0, sku="DASH-001"
        )
        self.batch = InventoryBatch.objects.create(
            variant=self.variant,
            batch_number="DASH-BATCH-001",
            expiration_date=timezone.localdate() + timedelta(days=30),
            created_by=self.user,
        )
        self.document = InventoryDocument.objects.create(
            document_number="DASH-DOC-001",
            document_type="inbound",
            created_by=self.user,
            reason="Dashboard test",
        )
        self.item = InventoryDocumentItem.objects.create(
            document=self.document,
            variant=self.variant,
            batch=self.batch,
            quantity=5,
            direction="inbound",
        )
        self.client = APIClient()

    def test_purchase_item_requires_positive_unit_cost(self):
        creator_permission = Permission.objects.get(
            codename="can_create_inventory_document"
        )
        self.user.user_permissions.add(creator_permission)
        self.client.force_authenticate(self.user)
        created = self.client.post(
            "/api/inventory/documents/create/",
            {
                "document_number": "DASH-PURCHASE-COST-REQUIRED",
                "document_type": "purchase",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        document_id = created.data["id"]

        for unit_cost in (None, "0"):
            response = self.client.post(
                f"/api/inventory/documents/{document_id}/items/",
                {
                    "variant": self.variant.id,
                    "quantity": 1,
                    "direction": "inbound",
                    "unit_cost": unit_cost,
                },
                format="json",
            )
            self.assertEqual(response.status_code, 400)

        accepted = self.client.post(
            f"/api/inventory/documents/{document_id}/items/",
            {
                "variant": self.variant.id,
                "quantity": 1,
                "direction": "inbound",
                "unit_cost": "1",
            },
            format="json",
        )
        self.assertEqual(accepted.status_code, 201)

    def test_document_create_endpoint_remains_backward_compatible(self):
        creator_permission = Permission.objects.get(codename="can_create_inventory_document")
        self.user.user_permissions.add(creator_permission)
        self.client.force_authenticate(self.user)
        response = self.client.post(
            "/api/inventory/documents/",
            {
                "document_number": "DASH-CREATED-001",
                "document_type": "inbound",
                "reason": "Compatibility test",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["document_number"], "DASH-CREATED-001")

    def test_document_list_requires_inventory_permission(self):
        denied = User.objects.create_user(username="no_inventory", password="test-pass")
        self.client.force_authenticate(denied)
        response = self.client.get("/api/inventory/documents/")
        self.assertEqual(response.status_code, 403)

    def test_document_list_filter_and_search(self):
        self.client.force_authenticate(self.user)
        report_only = self.client.get("/api/inventory/documents/?status=draft&search=DASH-DOC")
        self.assertEqual(report_only.status_code, 200)
        self.assertEqual(report_only.data["count"], 0)
        self.user.user_permissions.add(
            Permission.objects.get(codename="can_create_inventory_document")
        )
        self.user = User.objects.get(pk=self.user.pk)
        self.client.force_authenticate(self.user)
        response = self.client.get("/api/inventory/documents/?status=draft&search=DASH-DOC")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["document_number"], "DASH-DOC-001")

    def test_document_list_rejects_invalid_filter(self):
        self.client.force_authenticate(self.user)
        response = self.client.get("/api/inventory/documents/?status=unknown")
        self.assertEqual(response.status_code, 400)

    def test_document_detail_contains_safe_item_data(self):
        self.user.user_permissions.add(
            Permission.objects.get(codename="can_create_inventory_document")
        )
        self.user = User.objects.get(pk=self.user.pk)
        self.client.force_authenticate(self.user)
        response = self.client.get(f"/api/inventory/documents/{self.document.id}/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["items"][0]["sku"], "DASH-001")
        self.assertEqual(response.data["items"][0]["quantity"], 5)
        self.assertNotIn("password", response.data)

    def test_actor_display_distinguishes_customers_and_staff_roles(self):
        customer = User.objects.create_user(
            username="customer-display-test",
            password="test-pass",
        )
        Profile.objects.create(
            user=customer,
            mobile="09120000001",
        )
        customer_document = InventoryDocument.objects.create(
            document_number="CUSTOMER-DISPLAY-001",
            document_type="inbound",
            created_by=customer,
            reason="Customer display test",
        )

        employee = User.objects.create_user(
            username="employee-display-test",
            password="test-pass",
            first_name="رضا",
            last_name="رضایی",
            is_staff=True,
        )
        registrar_group, _ = Group.objects.get_or_create(name="ثبت‌کننده")
        employee.groups.add(registrar_group)

        employee_document = InventoryDocument.objects.create(
            document_number="EMPLOYEE-DISPLAY-001",
            document_type="inbound",
            created_by=employee,
            reason="Employee display test",
        )

        self.client.force_authenticate(self.manager)

        response = self.client.get("/api/inventory/documents/")
        self.assertEqual(response.status_code, 200)

        rows = response.data["results"]
        customer_row = next(
            row for row in rows if row["id"] == customer_document.id
        )
        employee_row = next(
            row for row in rows if row["id"] == employee_document.id
        )

        self.assertEqual(
            customer_row["created_by_display"],
            "09120000001",
        )
        self.assertIsNone(customer_row["created_by_role"])
        self.assertEqual(
            customer_row["created_by_username"],
            customer.username,
        )

        self.assertEqual(
            employee_row["created_by_display"],
            "رضا رضایی",
        )
        self.assertEqual(
            employee_row["created_by_role"],
            "ثبت‌کننده",
        )
        self.assertEqual(
            employee_row["created_by_username"],
            employee.username,
        )

        detail = self.client.get(
            f"/api/inventory/documents/{employee_document.id}/"
        )
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(
            detail.data["created_by_display"],
            "رضا رضایی",
        )

        InventoryDocumentLog.objects.create(
            document=employee_document,
            action="created",
            actor=employee,
            from_status="",
            to_status="draft",
        )

        history = self.client.get(
            f"/api/inventory/documents/{employee_document.id}/history/"
        )
        self.assertEqual(history.status_code, 200)
        self.assertEqual(
            history.data[0]["actor_display"],
            "رضا رضایی",
        )
        self.assertEqual(
            history.data[0]["actor_role"],
            "ثبت‌کننده",
        )
        self.assertEqual(
            history.data[0]["actor_username"],
            employee.username,
        )

    def test_staff_without_name_uses_username_as_display(self):
        employee = User.objects.create_user(
            username="unnamed-inventory-staff",
            password="test-pass",
            is_staff=True,
        )
        employee.user_permissions.add(
            Permission.objects.get(
                codename="can_approve_inventory_document"
            )
        )
        document = InventoryDocument.objects.create(
            document_number="EMPLOYEE-NONAME-001",
            document_type="inbound",
            created_by=employee,
            reason="Employee fallback test",
        )

        self.client.force_authenticate(self.manager)
        response = self.client.get(
            f"/api/inventory/documents/{document.id}/"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data["created_by_display"],
            employee.username,
        )
        self.assertIsNone(response.data["created_by_role"])

    def test_document_history_returns_immutable_log_entries(self):
        self.user.user_permissions.add(
            Permission.objects.get(codename="can_create_inventory_document")
        )
        self.user = User.objects.get(pk=self.user.pk)
        registrar_group, _ = Group.objects.get_or_create(name="ثبت‌کننده")
        self.user.groups.add(registrar_group)
        InventoryDocumentLog.objects.create(
            document=self.document,
            action="created",
            actor=self.user,
            from_status="",
            to_status="draft",
        )
        self.client.force_authenticate(self.user)
        response = self.client.get(f"/api/inventory/documents/{self.document.id}/history/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]["actor_username"], self.user.username)
        self.assertEqual(
            response.data[0]["actor_display"],
            self.user.username,
        )
        # The official role label comes from the user's assigned staff group.
        self.assertEqual(
            response.data[0]["actor_role"],
            "ثبت‌کننده",
        )

    def test_threshold_update_is_manager_only(self):
        self.client.force_authenticate(self.user)
        denied = self.client.put(
            f"/api/inventory/thresholds/{self.variant.id}/",
            {"minimum_quantity": 4},
            format="json",
        )
        self.assertEqual(denied.status_code, 403)

        self.client.force_authenticate(self.manager)
        allowed = self.client.put(
            f"/api/inventory/thresholds/{self.variant.id}/",
            {"minimum_quantity": 4},
            format="json",
        )
        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(allowed.data["minimum_quantity"], 4)
        self.assertEqual(
            InventoryStockThreshold.objects.get(variant=self.variant).updated_by,
            self.manager,
        )

    def test_threshold_update_rejects_negative_or_boolean(self):
        self.client.force_authenticate(self.manager)
        for value in (-1, True, "4"):
            response = self.client.put(
                f"/api/inventory/thresholds/{self.variant.id}/",
                {"minimum_quantity": value},
                format="json",
            )
            self.assertEqual(response.status_code, 400)

    def test_summary_and_low_stock_use_ledger_inventory(self):
        self.client.force_authenticate(self.user)
        summary = self.client.get("/api/inventory/summary/")
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(summary.data["sku_count"], 1)
        self.assertEqual(summary.data["physical_quantity"], 0)

        InventoryStockThreshold.objects.create(
            variant=self.variant, minimum_quantity=3, updated_by=self.manager
        )
        low_stock = self.client.get("/api/inventory/low-stock/")
        self.assertEqual(low_stock.status_code, 200)
        self.assertEqual(low_stock.data["count"], 1)
        self.assertEqual(low_stock.data["results"][0]["available"], 0)

    def test_document_product_options_are_available_to_registrars_only(self):
        self.client.force_authenticate(self.user)
        denied = self.client.get("/api/inventory/document-products/")
        self.assertEqual(denied.status_code, 403)

        creator_permission = Permission.objects.get(
            codename="can_create_inventory_document"
        )
        self.user.user_permissions.add(creator_permission)
        inactive_variant = ProductVariant.objects.create(
            product=self.product,
            price=1200,
            stock=0,
            sku="DASH-INACTIVE",
            color="inactive-test-color",
            is_active=False,
        )
        self.user = User.objects.get(pk=self.user.pk)
        self.client.force_authenticate(self.user)

        response = self.client.get("/api/inventory/document-products/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.data,
            [{
                "variant_id": self.variant.id,
                "sku": self.variant.sku,
                "product_name": self.product.name_fa,
            }],
        )
        self.assertNotIn(
            inactive_variant.id,
            [row["variant_id"] for row in response.data],
        )

    def test_threshold_list_requires_dedicated_management_permission(self):
        self.client.force_authenticate(self.user)
        denied = self.client.get("/api/inventory/thresholds/")
        self.assertEqual(denied.status_code, 403)

        self.client.force_authenticate(self.manager)
        allowed = self.client.get("/api/inventory/thresholds/")
        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(allowed.data[0]["minimum_quantity"], 0)

    def test_summary_reports_threshold_management_permission(self):
        self.client.force_authenticate(self.user)
        viewer_summary = self.client.get("/api/inventory/summary/")
        self.assertEqual(viewer_summary.status_code, 200)
        self.assertFalse(viewer_summary.data["can_manage_threshold"])

        self.client.force_authenticate(self.manager)
        manager_summary = self.client.get("/api/inventory/summary/")
        self.assertEqual(manager_summary.status_code, 200)
        self.assertTrue(manager_summary.data["can_manage_threshold"])

    def test_summary_reports_document_workflow_permissions(self):
        creator_permission = Permission.objects.get(codename="can_create_inventory_document")
        reviewer_permission = Permission.objects.get(codename="can_review_inventory_document")
        self.user.user_permissions.add(creator_permission, reviewer_permission)

        self.client.force_authenticate(self.user)
        creator_summary = self.client.get("/api/inventory/summary/")
        self.assertEqual(creator_summary.status_code, 200)
        self.assertTrue(creator_summary.data["can_create_document"])
        self.assertTrue(creator_summary.data["can_review_document"])
        self.assertFalse(creator_summary.data["can_approve_document"])

        self.client.force_authenticate(self.manager)
        manager_summary = self.client.get("/api/inventory/summary/")
        self.assertTrue(manager_summary.data["can_approve_document"])

    def test_draft_item_can_only_be_removed_by_creator_with_permission(self):
        creator_permission = Permission.objects.get(codename="can_create_inventory_document")
        self.user.user_permissions.add(creator_permission)
        self.client.force_authenticate(self.user)
        response = self.client.delete(
            f"/api/inventory/documents/{self.document.id}/items/{self.item.id}/"
        )
        self.assertEqual(response.status_code, 204)
        self.assertFalse(InventoryDocumentItem.objects.filter(pk=self.item.id).exists())

    def test_draft_item_removal_is_denied_to_non_creator(self):
        creator_permission = Permission.objects.get(codename="can_create_inventory_document")
        self.manager.user_permissions.add(creator_permission)
        self.client.force_authenticate(self.manager)
        response = self.client.delete(
            f"/api/inventory/documents/{self.document.id}/items/{self.item.id}/"
        )
        self.assertEqual(response.status_code, 403)
        self.assertTrue(InventoryDocumentItem.objects.filter(pk=self.item.id).exists())

    def test_document_operational_workflow_creates_stock_only_after_manager_approval(self):
        creator_permission = Permission.objects.get(codename="can_create_inventory_document")
        reviewer_permission = Permission.objects.get(codename="can_review_inventory_document")
        approver_permission = Permission.objects.get(codename="can_approve_inventory_document")
        self.user.user_permissions.add(creator_permission)
        accountant = User.objects.create_user(username="dashboard_accountant", password="test-pass")
        accountant.user_permissions.add(reviewer_permission)
        self.manager.user_permissions.add(approver_permission)

        self.client.force_authenticate(self.user)
        created = self.client.post(
            "/api/inventory/documents/create/",
            {
                "document_number": "DASH-WORKFLOW-001",
                "document_type": "purchase",
                "reason": "Purchase receipt",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        document_id = created.data["id"]

        added = self.client.post(
            f"/api/inventory/documents/{document_id}/items/",
            {
                "variant": self.variant.id,
                "quantity": 7,
                "direction": "inbound",
                "new_batch_number": "DASH-WORKFLOW-BATCH",
                "unit_cost": "125000",
            },
            format="json",
        )
        self.assertEqual(added.status_code, 201)

        submitted = self.client.post(
            f"/api/inventory/documents/{document_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)
        self.assertEqual(submitted.data["status"], "pending_review")
        self.assertFalse(
            InventoryMovement.objects.filter(document_id=document_id).exists()
        )

        self.client.force_authenticate(accountant)
        reviewed = self.client.post(
            f"/api/inventory/documents/{document_id}/review/",
            {"note": "Invoice checked"},
            format="json",
        )
        self.assertEqual(reviewed.status_code, 200)
        self.assertEqual(reviewed.data["status"], "pending_approval")
        self.assertFalse(
            InventoryMovement.objects.filter(document_id=document_id).exists()
        )

        self.client.force_authenticate(self.manager)
        approved = self.client.post(
            f"/api/inventory/documents/{document_id}/approve/",
            {"note": "Approved"},
            format="json",
        )
        self.assertEqual(approved.status_code, 200)
        self.assertEqual(approved.data["status"], "approved")
        movements = InventoryMovement.objects.filter(document_id=document_id)
        self.assertEqual(movements.count(), 1)
        self.assertEqual(movements.first().quantity_delta, 7)

        duplicate = self.client.post(
            f"/api/inventory/documents/{document_id}/approve/",
            {"note": "Duplicate approval attempt"},
            format="json",
        )
        self.assertEqual(duplicate.status_code, 400)
        self.assertEqual(
            InventoryMovement.objects.filter(document_id=document_id).count(),
            1,
        )
        self.assertEqual(
            InventoryDocumentLog.objects.filter(document_id=document_id).count(),
            4,
        )

    def _create_pending_approval_purchase(self, document_number):
        creator_permission = Permission.objects.get(
            codename="can_create_inventory_document"
        )
        reviewer_permission = Permission.objects.get(
            codename="can_review_inventory_document"
        )
        self.user.user_permissions.add(creator_permission)
        accountant = User.objects.create_user(
            username=f"accountant_{document_number.lower().replace('-', '_')}",
            password="test-pass",
        )
        accountant.user_permissions.add(reviewer_permission)

        self.client.force_authenticate(self.user)
        created = self.client.post(
            "/api/inventory/documents/create/",
            {
                "document_number": document_number,
                "document_type": "purchase",
                "reason": "Workflow security test",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        document_id = created.data["id"]

        added = self.client.post(
            f"/api/inventory/documents/{document_id}/items/",
            {
                "variant": self.variant.id,
                "quantity": 3,
                "direction": "inbound",
                "new_batch_number": f"{document_number}-BATCH",
            "unit_cost": "1000",
            },
            format="json",
        )
        self.assertEqual(added.status_code, 201)

        submitted = self.client.post(
            f"/api/inventory/documents/{document_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)

        self.client.force_authenticate(accountant)
        reviewed = self.client.post(
            f"/api/inventory/documents/{document_id}/review/",
            {"note": "Reviewed"},
            format="json",
        )
        self.assertEqual(reviewed.status_code, 200)
        return document_id, accountant

    def test_creator_cannot_review_own_document(self):
        creator_permission = Permission.objects.get(
            codename="can_create_inventory_document"
        )
        self.user.user_permissions.add(creator_permission)
        self.client.force_authenticate(self.user)
        created = self.client.post(
            "/api/inventory/documents/create/",
            {
                "document_number": "DASH-CREATOR-REVIEW",
                "document_type": "purchase",
                "reason": "Creator separation test",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        document_id = created.data["id"]
        added = self.client.post(
            f"/api/inventory/documents/{document_id}/items/",
            {
                "variant": self.variant.id,
                "quantity": 2,
                "direction": "inbound",
                "new_batch_number": "DASH-CREATOR-REVIEW-BATCH",
            "unit_cost": "1000",
            },
            format="json",
        )
        self.assertEqual(added.status_code, 201)
        submitted = self.client.post(
            f"/api/inventory/documents/{document_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)

        review = self.client.post(
            f"/api/inventory/documents/{document_id}/review/",
            {"note": "Self review attempt"},
            format="json",
        )
        self.assertEqual(review.status_code, 403)
        self.assertEqual(
            InventoryDocument.objects.get(pk=document_id).status,
            "pending_review",
        )
        self.assertFalse(
            InventoryMovement.objects.filter(document_id=document_id).exists()
        )

    def test_reviewer_cannot_approve_document_they_reviewed(self):
        document_id, accountant = self._create_pending_approval_purchase(
            "DASH-REVIEWER-APPROVE"
        )
        self.client.force_authenticate(accountant)
        denied = self.client.post(
            f"/api/inventory/documents/{document_id}/approve/",
            {"note": "Self approval attempt"},
            format="json",
        )
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(
            InventoryDocument.objects.get(pk=document_id).status,
            "pending_approval",
        )
        self.assertFalse(
            InventoryMovement.objects.filter(document_id=document_id).exists()
        )

        self.manager.user_permissions.add(
            Permission.objects.get(codename="can_approve_inventory_document")
        )
        self.client.force_authenticate(self.manager)
        approved = self.client.post(
            f"/api/inventory/documents/{document_id}/approve/",
            {"note": "Independent manager approval"},
            format="json",
        )
        self.assertEqual(approved.status_code, 200)
        self.assertEqual(
            InventoryMovement.objects.filter(document_id=document_id).count(),
            1,
        )

    def test_executive_can_approve_after_personally_reviewing_document(self):
        creator_permission = Permission.objects.get(
            codename="can_create_inventory_document"
        )
        self.user.user_permissions.add(creator_permission)
        self.manager.user_permissions.add(
            Permission.objects.get(codename="can_review_inventory_document")
        )
        self.manager.groups.add(Group.objects.create(name="مدیرعامل"))

        self.client.force_authenticate(self.user)
        created = self.client.post(
            "/api/inventory/documents/create/",
            {
                "document_number": "DASH-EXECUTIVE-SELF-REVIEW",
                "document_type": "purchase",
                "reason": "Executive override test",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        document_id = created.data["id"]

        added = self.client.post(
            f"/api/inventory/documents/{document_id}/items/",
            {
                "variant": self.variant.id,
                "quantity": 3,
                "direction": "inbound",
                "new_batch_number": "DASH-EXECUTIVE-SELF-REVIEW-BATCH",
            "unit_cost": "1000",
            },
            format="json",
        )
        self.assertEqual(added.status_code, 201)
        submitted = self.client.post(
            f"/api/inventory/documents/{document_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)

        self.client.force_authenticate(self.manager)
        reviewed = self.client.post(
            f"/api/inventory/documents/{document_id}/review/",
            {"note": "بررسی استثنایی مدیرعامل"},
            format="json",
        )
        self.assertEqual(reviewed.status_code, 200)

        approved = self.client.post(
            f"/api/inventory/documents/{document_id}/approve/",
            {"note": "تأیید مدیریتی مدیرعامل"},
            format="json",
        )

        self.assertEqual(approved.status_code, 200)
        document = InventoryDocument.objects.get(pk=document_id)
        self.assertEqual(document.status, "approved")
        self.assertEqual(document.reviewed_by_id, self.manager.id)
        self.assertEqual(document.approved_by_id, self.manager.id)
        self.assertEqual(
            InventoryDocumentLog.objects.filter(
                document=document,
                action="approved",
                actor=self.manager,
            ).count(),
            1,
        )
        self.assertEqual(
            InventoryMovement.objects.filter(document=document).count(),
            1,
        )

    def test_ceo_can_create_review_and_approve_own_document(self):
        self.manager.user_permissions.add(
            *Permission.objects.filter(
                codename__in=[
                    "can_create_inventory_document",
                    "can_review_inventory_document",
                    "can_approve_inventory_document",
                ]
            )
        )
        self.manager.groups.add(Group.objects.create(name="مدیرعامل"))
        self.client.force_authenticate(self.manager)

        created = self.client.post(
            "/api/inventory/documents/create/",
            {
                "document_number": "DASH-CEO-FULL-CYCLE",
                "document_type": "purchase",
                "reason": "CEO full workflow test",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        document_id = created.data["id"]

        added = self.client.post(
            f"/api/inventory/documents/{document_id}/items/",
            {
                "variant": self.variant.id,
                "quantity": 4,
                "direction": "inbound",
                "new_batch_number": "DASH-CEO-FULL-CYCLE-BATCH",
            "unit_cost": "1000",
            },
            format="json",
        )
        self.assertEqual(added.status_code, 201)

        submitted = self.client.post(
            f"/api/inventory/documents/{document_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)

        reviewed = self.client.post(
            f"/api/inventory/documents/{document_id}/review/",
            {"note": "بررسی حسابداری توسط مدیرعامل"},
            format="json",
        )
        self.assertEqual(reviewed.status_code, 200)
        self.assertEqual(reviewed.data["status"], "pending_approval")

        approved = self.client.post(
            f"/api/inventory/documents/{document_id}/approve/",
            {"note": "تأیید نهایی مدیرعامل"},
            format="json",
        )
        self.assertEqual(approved.status_code, 200)

        document = InventoryDocument.objects.get(pk=document_id)
        self.assertEqual(document.status, "approved")
        self.assertEqual(document.created_by_id, self.manager.id)
        self.assertEqual(document.reviewed_by_id, self.manager.id)
        self.assertEqual(document.approved_by_id, self.manager.id)
        self.assertEqual(
            InventoryDocumentLog.objects.filter(
                document=document,
                actor=self.manager,
            ).count(),
            4,
        )
        self.assertEqual(
            InventoryMovement.objects.filter(document=document).count(),
            1,
        )
        self.assertEqual(
            InventoryMovement.objects.get(document=document).quantity_delta,
            4,
        )

    def test_board_chair_can_create_review_and_approve_own_document(self):
        self.manager.user_permissions.add(
            *Permission.objects.filter(
                codename__in=[
                    "can_create_inventory_document",
                    "can_review_inventory_document",
                    "can_approve_inventory_document",
                ]
            )
        )
        self.manager.groups.add(Group.objects.create(name="رئیس هیئت‌مدیره"))
        self.client.force_authenticate(self.manager)

        created = self.client.post(
            "/api/inventory/documents/create/",
            {
                "document_number": "DASH-BOARD-FULL-CYCLE",
                "document_type": "purchase",
                "reason": "Board chair full workflow test",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        document_id = created.data["id"]

        added = self.client.post(
            f"/api/inventory/documents/{document_id}/items/",
            {
                "variant": self.variant.id,
                "quantity": 3,
                "direction": "inbound",
                "new_batch_number": "DASH-BOARD-FULL-CYCLE-BATCH",
            "unit_cost": "1000",
            },
            format="json",
        )
        self.assertEqual(added.status_code, 201)

        submitted = self.client.post(
            f"/api/inventory/documents/{document_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)

        reviewed = self.client.post(
            f"/api/inventory/documents/{document_id}/review/",
            {"note": "بررسی حسابداری توسط رئیس هیئت‌مدیره"},
            format="json",
        )
        self.assertEqual(reviewed.status_code, 200)
        self.assertEqual(reviewed.data["status"], "pending_approval")

        approved = self.client.post(
            f"/api/inventory/documents/{document_id}/approve/",
            {"note": "تأیید نهایی رئیس هیئت‌مدیره"},
            format="json",
        )
        self.assertEqual(approved.status_code, 200)

        document = InventoryDocument.objects.get(pk=document_id)
        self.assertEqual(document.status, "approved")
        self.assertEqual(document.created_by_id, self.manager.id)
        self.assertEqual(document.reviewed_by_id, self.manager.id)
        self.assertEqual(document.approved_by_id, self.manager.id)
        self.assertEqual(
            InventoryDocumentLog.objects.filter(
                document=document,
                actor=self.manager,
            ).count(),
            4,
        )
        self.assertEqual(
            InventoryMovement.objects.filter(document=document).count(),
            1,
        )
        self.assertEqual(
            InventoryMovement.objects.get(document=document).quantity_delta,
            3,
        )

    def test_rejected_document_does_not_change_inventory(self):
        creator_permission = Permission.objects.get(
            codename="can_create_inventory_document"
        )
        reviewer_permission = Permission.objects.get(
            codename="can_review_inventory_document"
        )
        self.user.user_permissions.add(creator_permission)
        accountant = User.objects.create_user(
            username="accountant_reject_test",
            password="test-pass",
        )
        accountant.user_permissions.add(reviewer_permission)

        self.client.force_authenticate(self.user)
        created = self.client.post(
            "/api/inventory/documents/create/",
            {
                "document_number": "DASH-REJECT-NO-STOCK",
                "document_type": "purchase",
                "reason": "Rejection test",
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        document_id = created.data["id"]
        added = self.client.post(
            f"/api/inventory/documents/{document_id}/items/",
            {
                "variant": self.variant.id,
                "quantity": 4,
                "direction": "inbound",
                "new_batch_number": "DASH-REJECT-NO-STOCK-BATCH",
            "unit_cost": "1000",
            },
            format="json",
        )
        self.assertEqual(added.status_code, 201)
        submitted = self.client.post(
            f"/api/inventory/documents/{document_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)

        self.client.force_authenticate(accountant)
        rejected = self.client.post(
            f"/api/inventory/documents/{document_id}/reject/",
            {"note": "Invoice mismatch"},
            format="json",
        )
        self.assertEqual(rejected.status_code, 200)
        self.assertEqual(rejected.data["status"], "rejected")
        self.assertFalse(
            InventoryMovement.objects.filter(document_id=document_id).exists()
        )
        self.assertEqual(
            InventoryMovement.objects.filter(batch__variant=self.variant).count(),
            0,
        )


    def test_report_only_user_cannot_view_draft_document_or_history(self):
        self.client.force_authenticate(self.user)
        listing = self.client.get("/api/inventory/documents/")
        detail = self.client.get(f"/api/inventory/documents/{self.document.id}/")
        history = self.client.get(
            f"/api/inventory/documents/{self.document.id}/history/"
        )
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 0)
        self.assertEqual(detail.status_code, 404)
        self.assertEqual(history.status_code, 404)

    def test_creator_can_view_only_own_documents(self):
        self.user.user_permissions.add(
            Permission.objects.get(codename="can_create_inventory_document")
        )
        self.user = User.objects.get(pk=self.user.pk)
        other_creator = User.objects.create_user(
            username="other_document_creator", password="test-pass"
        )
        other_document = InventoryDocument.objects.create(
            document_number="DASH-OTHER-001",
            document_type="inbound",
            created_by=other_creator,
            reason="Private draft",
        )
        self.client.force_authenticate(self.user)
        listing = self.client.get("/api/inventory/documents/")
        self.assertEqual(listing.status_code, 200)
        ids = {row["id"] for row in listing.data["results"]}
        self.assertIn(self.document.id, ids)
        self.assertNotIn(other_document.id, ids)
        self.assertEqual(
            self.client.get(f"/api/inventory/documents/{other_document.id}/").status_code,
            404,
        )

    def test_reviewer_sees_review_queue_but_not_unsubmitted_drafts(self):
        reviewer = User.objects.create_user(
            username="dashboard_reviewer_scope", password="test-pass"
        )
        reviewer.user_permissions.add(
            Permission.objects.get(codename="can_review_inventory_document")
        )
        self.user.user_permissions.add(
            Permission.objects.get(codename="can_create_inventory_document")
        )
        self.user = User.objects.get(pk=self.user.pk)
        unrelated_creator = User.objects.create_user(
            username="unsubmitted_draft_creator", password="test-pass"
        )
        unrelated_draft = InventoryDocument.objects.create(
            document_number="DASH-UNSUBMITTED-001",
            document_type="inbound",
            created_by=unrelated_creator,
            reason="Must remain outside review queue",
        )
        from .document_services import submit_inventory_document

        submit_inventory_document(user=self.user, document_id=self.document.id)
        self.client.force_authenticate(reviewer)
        listing = self.client.get("/api/inventory/documents/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)
        self.assertEqual(listing.data["results"][0]["id"], self.document.id)
        self.assertEqual(
            self.client.get(f"/api/inventory/documents/{self.document.id}/").status_code,
            200,
        )
        self.assertEqual(
            self.client.get(f"/api/inventory/documents/{unrelated_draft.id}/").status_code,
            404,
        )
        self.assertEqual(
            self.client.get(
                f"/api/inventory/documents/{unrelated_draft.id}/history/"
            ).status_code,
            404,
        )

    def test_report_only_user_can_view_approved_documents(self):
        from .document_services import (
            approve_inventory_document,
            review_inventory_document,
            submit_inventory_document,
        )

        self.user.user_permissions.add(
            Permission.objects.get(codename="can_create_inventory_document")
        )
        self.user = User.objects.get(pk=self.user.pk)
        accountant = User.objects.create_user(
            username="approved_document_accountant", password="test-pass"
        )
        accountant.user_permissions.add(
            Permission.objects.get(codename="can_review_inventory_document")
        )
        submit_inventory_document(user=self.user, document_id=self.document.id)
        review_inventory_document(user=accountant, document_id=self.document.id)
        approve_inventory_document(user=self.manager, document_id=self.document.id)

        report_viewer = User.objects.create_user(
            username="approved_document_reporter", password="test-pass"
        )
        report_viewer.user_permissions.add(
            Permission.objects.get(codename="can_view_inventory_reports")
        )
        self.client.force_authenticate(report_viewer)
        listing = self.client.get("/api/inventory/documents/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)
        self.assertEqual(listing.data["results"][0]["status"], "approved")
        self.assertEqual(
            self.client.get(
                f"/api/inventory/documents/{self.document.id}/"
            ).status_code,
            200,
        )

    def test_manager_has_audit_visibility_for_all_documents(self):
        other_creator = User.objects.create_user(
            username="manager_audit_creator", password="test-pass"
        )
        other_document = InventoryDocument.objects.create(
            document_number="DASH-MANAGER-AUDIT-001",
            document_type="inbound",
            created_by=other_creator,
            reason="Audit visibility",
        )
        self.client.force_authenticate(self.manager)
        listing = self.client.get("/api/inventory/documents/")
        self.assertEqual(listing.status_code, 200)
        ids = {row["id"] for row in listing.data["results"]}
        self.assertIn(self.document.id, ids)
        self.assertIn(other_document.id, ids)
