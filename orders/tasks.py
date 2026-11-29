from io import StringIO

from celery import shared_task
from django.core.management import call_command


@shared_task(name="orders.expire_unpaid_orders")
def expire_unpaid_orders():
    """Run the existing safe order-expiration management command."""
    output = StringIO()
    call_command("expire_orders", stdout=output)
    return output.getvalue()
