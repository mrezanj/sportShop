from unittest.mock import patch

from django.test import SimpleTestCase

from orders.tasks import expire_unpaid_orders


class ExpireUnpaidOrdersTaskTests(SimpleTestCase):
    @patch("orders.tasks.call_command")
    def test_task_runs_existing_expiration_command(self, call_command):
        def write_command_output(command_name, stdout):
            stdout.write("Expired orders: 0\n")
            stdout.write("Cancelled active payments: 0\n")

        call_command.side_effect = write_command_output

        result = expire_unpaid_orders()

        call_command.assert_called_once()
        self.assertEqual(
            call_command.call_args.args,
            ("expire_orders",),
        )
        self.assertEqual(
            result,
            "Expired orders: 0\nCancelled active payments: 0\n",
        )
