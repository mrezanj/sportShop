from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import serializers, viewsets
from rest_framework.permissions import BasePermission
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Brand, Category, DiscountCampaign, Product


class CanManageDiscounts(BasePermission):
    message = "شما مجوز مدیریت کمپین‌های تخفیف را ندارید."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and (user.is_superuser or user.has_perm("catalog.can_manage_discounts"))
        )


class DiscountCampaignSerializer(serializers.ModelSerializer):
    class Meta:
        model = DiscountCampaign
        fields = [
            "id", "name", "code", "scope", "product", "category", "brand",
            "discount_type", "value", "maximum_discount_amount",
            "minimum_order_amount", "starts_at", "ends_at", "priority",
            "is_stackable", "first_purchase_only", "max_uses",
            "per_user_limit", "usage_count", "is_active", "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "usage_count", "created_at", "updated_at"]

    def validate(self, attrs):
        if "code" in attrs:
            normalized_code = (attrs["code"] or "").strip().upper() or None
            if normalized_code:
                duplicate = DiscountCampaign.objects.filter(code=normalized_code)
                if self.instance:
                    duplicate = duplicate.exclude(pk=self.instance.pk)
                if duplicate.exists():
                    raise serializers.ValidationError({
                        "code": "این کد تخفیف قبلاً ثبت شده است."
                    })
            attrs["code"] = normalized_code

        campaign = self.instance or DiscountCampaign()
        for field, value in attrs.items():
            setattr(campaign, field, value)
        try:
            campaign.clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                getattr(exc, "message_dict", None) or exc.messages
            ) from exc
        if "code" in attrs:
            attrs["code"] = campaign.code
        return attrs


class DiscountCampaignViewSet(viewsets.ModelViewSet):
    queryset = DiscountCampaign.objects.select_related(
        "product", "category", "brand"
    ).all()
    serializer_class = DiscountCampaignSerializer
    pagination_class = None
    permission_classes = [CanManageDiscounts]
    http_method_names = ["get", "post", "patch", "head", "options"]

    @action(detail=False, methods=["get"], url_path="target-options")
    def target_options(self, request):
        scope = request.query_params.get("scope", "")
        if scope == "category":
            return Response(list(
                Category.objects.filter(is_active=True)
                .order_by("name")
                .values("id", "name")
            ))
        if scope == "brand":
            return Response(list(
                Brand.objects.filter(is_active=True)
                .order_by("name")
                .values("id", "name")
            ))
        if scope != "product":
            return Response([])

        search = request.query_params.get("search", "").strip()
        selected_id = request.query_params.get("selected_id", "").strip()
        products = Product.objects.filter(is_active=True).select_related(
            "brand", "category"
        ).prefetch_related("variants")

        if search:
            products = products.filter(
                Q(name_fa__icontains=search)
                | Q(name_en__icontains=search)
                | Q(variants__sku__icontains=search)
            ).distinct()
        elif not selected_id:
            return Response([])

        results = list(products.order_by("name_fa")[:50])
        if selected_id.isdigit():
            selected = Product.objects.filter(
                pk=int(selected_id), is_active=True
            ).prefetch_related("variants").first()
            if selected and all(item.pk != selected.pk for item in results):
                results.insert(0, selected)

        return Response([
            {
                "id": product.pk,
                "name": product.name_fa,
                "subtitle": product.name_en,
                "skus": list(
                    product.variants.filter(is_active=True)
                    .exclude(sku="")
                    .order_by("sku")
                    .values_list("sku", flat=True)[:5]
                ),
            }
            for product in results[:50]
        ])

    def perform_create(self, serializer):
        serializer.save()

    def perform_update(self, serializer):
        serializer.save()
