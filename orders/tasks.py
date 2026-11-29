import logging
from io import StringIO

from celery import shared_task
from django.core.management import call_command


logger = logging.getLogger(__name__)


@shared_task(name="orders.expire_unpaid_orders")
def expire_unpaid_orders():
    """Run the existing safe order-expiration management command."""
    output = StringIO()
    call_command("expire_orders", stdout=output)

    result = output.getvalue()
    logger.info("Order expiration task completed: %s", result.strip())
    return result
