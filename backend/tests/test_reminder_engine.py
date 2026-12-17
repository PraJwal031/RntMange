import os
import smtplib
import unittest
from datetime import date, datetime, timezone
from decimal import Decimal
from unittest.mock import MagicMock, patch

from fastapi import HTTPException

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql://test:test@localhost/test?sslmode=require",
)
os.environ.setdefault("JWT_SECRET", "test-secret-value-that-is-at-least-32-chars")

from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session

from database import Base
from main import (
    create_rent_log,
    kpi_summary,
    manual_reminder_check,
    record_rent_payment,
    reminder_links,
    update_expense_transfer,
    update_property,
    update_rent_log,
    vacate_tenant,
)
from models import ExpenseTransfer, NotificationLog, PastTenant, PropertyUnit, RentLog, User
from reminder_engine import (
    delay_label,
    run_locked_reminder_check,
    run_reminder_check,
    send_payment_receipt,
    today_in_timezone,
)
from schemas import (
    ExpenseTransferUpdate,
    PropertyUnitUpdate,
    RentLogCreate,
    RentLogUpdate,
    RentPaymentRequest,
    VacateSettlementRequest,
)


class ReminderEngineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:")

        @event.listens_for(self.engine, "connect")
        def enable_foreign_keys(connection, _record) -> None:
            connection.execute("PRAGMA foreign_keys=ON")

        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.owner = User(
            full_name="Owner One",
            email="owner-one@example.com",
            hashed_password="not-used",
        )
        self.other_owner = User(
            full_name="Owner Two",
            email="owner-two@example.com",
            hashed_password="not-used",
        )
        self.db.add_all([self.owner, self.other_owner])
        self.db.flush()
        self.unit = self._add_unit(self.owner, "tenant-one@example.com")
        self.other_unit = self._add_unit(self.other_owner, "tenant-two@example.com")
        self.db.commit()

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def _add_unit(self, owner: User, email: str) -> PropertyUnit:
        unit = PropertyUnit(
            owner_id=owner.id,
            property_name="Building",
            unit_name="Unit 1",
            tenant_name="Tenant",
            tenant_email=email,
            monthly_rent=Decimal("1000.00"),
            advance_held=Decimal("0.00"),
            due_day=1,
            reminder_paused=False,
            status="Occupied",
        )
        self.db.add(unit)
        self.db.flush()
        return unit

    def test_delay_label(self) -> None:
        self.assertEqual(delay_label(0), "Paid On Time ✓")
        self.assertEqual(delay_label(-2), "Paid On Time ✓")
        self.assertEqual(delay_label(3), "Paid (3 days after due date)")

    def test_expanded_currency_code_is_accepted_by_database_constraint(self) -> None:
        user = User(
            full_name="Currency Owner",
            email="currency-owner@example.com",
            hashed_password="not-used",
            currency_code="AED",
        )
        self.db.add(user)
        self.db.commit()
        self.assertEqual(user.currency_code, "AED")

    def test_manual_reminder_check_only_checks_requested_owner(self) -> None:
        with patch("reminder_engine.send_email", return_value=True) as send_email:
            checked, sent, previewed, failed, skipped = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )

            self.assertEqual((checked, sent, previewed, failed, skipped), (1, 1, 0, 0, 0))
        send_email.assert_called_once()
        notification = self.db.scalar(select(NotificationLog))
        self.assertEqual(notification.owner_id, self.owner.id)
        self.assertTrue(notification.message_body.startswith("[Sent] "))
        self.assertEqual(
            self.db.scalar(select(func.count()).select_from(NotificationLog)),
            1,
        )

    def test_manual_reminder_endpoint_uses_shared_scheduler_lock(self) -> None:
        with patch(
            "main.run_locked_reminder_check",
            return_value=(2, 1, 0, 0, 1),
        ) as run_locked:
            result = manual_reminder_check(self.owner)

        self.assertEqual(result.checked_units, 2)
        self.assertEqual(result.reminders_sent, 1)
        self.assertEqual(result.reminders_skipped, 1)
        run_locked.assert_called_once_with(
            timezone_name="Asia/Kolkata",
            owner_id=self.owner.id,
        )

        with patch("main.run_locked_reminder_check", return_value=None):
            with self.assertRaises(HTTPException) as raised:
                manual_reminder_check(self.owner)
        self.assertEqual(raised.exception.status_code, 409)

    def test_locked_reminder_check_releases_advisory_lock(self) -> None:
        connection = MagicMock()
        lock_result = MagicMock()
        lock_result.scalar_one.return_value = True
        connection.execute.side_effect = [lock_result, MagicMock()]
        connection_context = MagicMock()
        connection_context.__enter__.return_value = connection
        session = MagicMock()
        session_context = MagicMock()
        session_context.__enter__.return_value = session

        with (
            patch("reminder_engine.engine.connect", return_value=connection_context),
            patch("reminder_engine.Session", return_value=session_context),
            patch(
                "reminder_engine.run_reminder_check",
                return_value=(1, 0, 0, 0, 0),
            ) as run_check,
        ):
            result = run_locked_reminder_check(owner_id=self.owner.id)

        self.assertEqual(result, (1, 0, 0, 0, 0))
        self.assertEqual(connection.execute.call_count, 2)
        self.assertIn("pg_try_advisory_lock", str(connection.execute.call_args_list[0].args[0]))
        self.assertIn("pg_advisory_unlock", str(connection.execute.call_args_list[1].args[0]))
        run_check.assert_called_once_with(
            session,
            timezone_name="Asia/Kolkata",
            owner_id=self.owner.id,
        )

    def test_zero_rent_log_is_marked_paid(self) -> None:
        self.unit.monthly_rent = Decimal("0.00")
        self.db.commit()

        with patch("reminder_engine.send_email") as send_email:
            result = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )

        rent_log = self.db.scalar(
            select(RentLog).where(
                RentLog.unit_id == self.unit.id,
                RentLog.billing_month == "2026-12",
            )
        )
        self.assertEqual(result, (1, 0, 0, 0, 0))
        self.assertEqual(rent_log.status, "Paid")
        send_email.assert_not_called()

    def test_reminder_run_counts_units_without_contact_as_skipped(self) -> None:
        self.unit.tenant_email = None
        self.unit.tenant_phone = None
        self.unit.tenant_alt_phone = None
        self.db.commit()

        with patch("reminder_engine.send_email") as send_email:
            result = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )

        self.assertEqual(result, (1, 0, 0, 0, 1))
        send_email.assert_not_called()

    def test_timezone_date_uses_kolkata_calendar_day(self) -> None:
        utc_time = datetime(2026, 12, 16, 20, 0, tzinfo=timezone.utc)
        self.assertEqual(
            today_in_timezone("Asia/Kolkata", utc_time),
            date(2026, 12, 17),
        )

    def test_reminder_check_creates_current_month_log_even_when_paused(self) -> None:
        self.unit.reminder_paused = True
        self.db.commit()

        with patch("reminder_engine.send_email") as send_email:
            result = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )
            repeated_result = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )

        rent_log = self.db.scalar(
            select(RentLog).where(
                RentLog.unit_id == self.unit.id,
                RentLog.billing_month == "2026-12",
            )
        )
        self.assertEqual(result, (1, 0, 0, 0, 0))
        self.assertEqual(repeated_result, (1, 0, 0, 0, 0))
        self.assertIsNotNone(rent_log)
        self.assertEqual(rent_log.amount_due, Decimal("1000.00"))
        self.assertEqual(rent_log.status, "Pending")
        send_email.assert_not_called()

    def test_paused_reminders_do_not_suppress_payment_receipt(self) -> None:
        self.unit.reminder_paused = True
        rent_log = RentLog(
            owner_id=self.owner.id,
            unit_id=self.unit.id,
            billing_month="2026-12",
            due_date=date(2026, 12, 1),
            paid_date=date(2026, 12, 1),
            amount_due=Decimal("1000.00"),
            amount_paid=Decimal("1000.00"),
            status="Paid",
            delay_days=0,
        )
        self.db.add(rent_log)
        self.db.commit()

        with patch("reminder_engine.send_email", return_value=True) as send_email:
            result = send_payment_receipt(self.db, self.unit, rent_log)

        self.assertEqual(result, "Sent")
        send_email.assert_called_once()

    def test_paid_receipt_is_sent_after_rent_log_commit_and_not_on_conflict(self) -> None:
        committed = []
        event.listen(self.db, "after_commit", lambda _session: committed.append(True))
        payload = RentLogCreate(
            unit_id=self.unit.id,
            billing_month="2026-12",
            due_date=date(2026, 12, 1),
            paid_date=date(2026, 12, 1),
            amount_due=Decimal("1000.00"),
            amount_paid=Decimal("1000.00"),
            payment_mode="UPI",
        )

        def assert_committed_before_receipt(*_args, **_kwargs) -> str:
            self.assertTrue(committed)
            return "Sent"

        with patch(
            "main.send_payment_receipt",
            side_effect=assert_committed_before_receipt,
        ) as send_receipt:
            create_rent_log(payload, self.owner, self.db)
            with self.assertRaises(HTTPException) as raised:
                create_rent_log(payload, self.owner, self.db)

        self.assertEqual(raised.exception.status_code, 409)
        send_receipt.assert_called_once()

    def test_paused_unit_skips_initial_pre_due_and_overdue_triggers(self) -> None:
        self.unit.reminder_paused = True
        self.unit.due_day = 2
        self.db.add(
            RentLog(
                owner_id=self.owner.id,
                unit_id=self.unit.id,
                billing_month="2026-11",
                due_date=date(2026, 11, 29),
                amount_due=Decimal("1000.00"),
                amount_paid=Decimal("0.00"),
                status="Pending",
                delay_days=0,
            )
        )
        self.db.commit()

        with patch("reminder_engine.send_email") as send_email:
            result = run_reminder_check(
                self.db,
                today=date(2026, 12, 1),
                owner_id=self.owner.id,
            )

        self.assertEqual(result, (1, 0, 0, 0, 0))
        send_email.assert_not_called()
        self.assertEqual(
            self.db.scalar(select(func.count()).select_from(NotificationLog)),
            0,
        )

    def test_overdue_reminders_continue_after_billing_month_rollover(self) -> None:
        self.db.add(
            RentLog(
                owner_id=self.owner.id,
                unit_id=self.unit.id,
                billing_month="2026-11",
                due_date=date(2026, 11, 30),
                amount_due=Decimal("1000.00"),
                amount_paid=Decimal("250.00"),
                status="Partial",
                delay_days=0,
            )
        )
        self.db.commit()

        with patch("reminder_engine.send_email", return_value=True) as send_email:
            result = run_reminder_check(
                self.db,
                today=date(2026, 12, 2),
                owner_id=self.owner.id,
            )

        self.assertEqual(result, (1, 1, 0, 0, 0))
        send_email.assert_called_once()
        notification = self.db.scalar(select(NotificationLog))
        self.assertEqual(notification.billing_month, "2026-11")
        self.assertEqual(notification.trigger_type, "overdue_2day")

    def test_preview_is_logged_without_blocking_a_later_send(self) -> None:
        with patch("reminder_engine.send_email", return_value=False) as send_email:
            preview_result = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )
            self.assertEqual(preview_result, (1, 0, 1, 0, 0))
            send_email.assert_called_once()

        preview = self.db.scalar(select(NotificationLog))
        preview.sent_at = datetime(2026, 12, 15, 12, tzinfo=timezone.utc)
        self.db.commit()

        with patch("reminder_engine.send_email", return_value=True) as send_email:
            sent_result = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )

        self.assertEqual(sent_result, (1, 1, 0, 0, 0))
        send_email.assert_called_once()
        notifications = self.db.scalars(select(NotificationLog).order_by(NotificationLog.id)).all()
        self.assertEqual(len(notifications), 2)
        self.assertTrue(notifications[0].message_body.startswith("[Preview] "))
        self.assertTrue(notifications[1].message_body.startswith("[Sent] "))

    def test_failed_delivery_is_logged_and_can_be_retried(self) -> None:
        with patch("reminder_engine.send_email", side_effect=smtplib.SMTPException("offline")):
            failed_result = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )

        self.assertEqual(failed_result, (1, 0, 0, 1, 0))
        failed_log = self.db.scalar(select(NotificationLog))
        self.assertTrue(failed_log.message_body.startswith("[Failed] "))

        with patch("reminder_engine.send_email", return_value=True) as send_email:
            retry_result = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )

        self.assertEqual(retry_result, (1, 1, 0, 0, 0))
        send_email.assert_called_once()

    def test_alternate_phone_is_trimmed_and_used_for_reminder_links(self) -> None:
        self.unit.tenant_phone = None
        self.unit.tenant_alt_phone = "  +91 98765 43211  "
        self.db.commit()

        updated = update_property(
            self.unit.id,
            PropertyUnitUpdate(tenant_alt_phone="  +91 98765 43211  "),
            self.owner,
            self.db,
        )
        self.assertEqual(updated.tenant_alt_phone, "+91 98765 43211")

        result = reminder_links(self.unit.id, self.owner, self.db, "2026-12")
        self.assertIn("https://wa.me/919876543211", result["whatsapp_url"])
        self.assertIn("sms:+919876543211", result["sms_url"])

    def test_reminder_engine_uses_alternate_phone_when_primary_is_missing(self) -> None:
        self.unit.tenant_phone = None
        self.unit.tenant_alt_phone = "+91 98765 43211"
        self.unit.tenant_email = None
        self.db.commit()

        with patch(
            "reminder_engine.build_action_links",
            return_value=("https://wa.me/919876543211", "sms:+919876543211"),
        ) as build_links:
            result = run_reminder_check(
                self.db,
                today=date(2026, 12, 15),
                owner_id=self.owner.id,
            )

        self.assertEqual(result, (1, 0, 1, 0, 0))
        build_links.assert_called_once()
        self.assertEqual(build_links.call_args.args[0], "+91 98765 43211")

    def test_kpi_totals_are_owner_scoped(self) -> None:
        self.unit.advance_held = Decimal("300.00")
        self._add_unit(self.owner, "tenant-three@example.com")
        self.db.add(
            RentLog(
                owner_id=self.owner.id,
                unit_id=self.unit.id,
                billing_month="2026-12",
                due_date=date(2026, 12, 1),
                amount_due=Decimal("1000.00"),
                amount_paid=Decimal("500.00"),
                status="Partial",
                delay_days=0,
            )
        )
        self.db.add(
            ExpenseTransfer(
                owner_id=self.owner.id,
                entry_date=date(2026, 12, 1),
                entry_type="Property Expense",
                category_or_person="Repair",
                amount=Decimal("200.00"),
            )
        )
        self.db.add(
            ExpenseTransfer(
                owner_id=self.other_owner.id,
                entry_date=date(2026, 12, 1),
                entry_type="Return In",
                category_or_person="Refund",
                amount=Decimal("900.00"),
            )
        )
        self.db.commit()

        summary = kpi_summary(self.owner, self.db, billing_month="2026-12")

        self.assertEqual(summary.total_rent_collected, Decimal("500.00"))
        self.assertEqual(summary.expected_rent, Decimal("2000.00"))
        self.assertEqual(summary.collected_rent, Decimal("500.00"))
        self.assertEqual(summary.pending_rent, Decimal("1500.00"))
        self.assertEqual(summary.total_advance_held, Decimal("300.00"))
        self.assertEqual(summary.net_cash_in_hand, Decimal("300.00"))
        self.assertEqual(summary.earliest_billing_month, "2026-12")

    def test_rent_log_cannot_clear_paid_date_while_payment_is_positive(self) -> None:
        rent_log = RentLog(
            owner_id=self.owner.id,
            unit_id=self.unit.id,
            billing_month="2026-12",
            due_date=date(2026, 12, 1),
            paid_date=date(2026, 12, 1),
            amount_due=Decimal("1000.00"),
            amount_paid=Decimal("100.00"),
            status="Partial",
            delay_days=0,
        )
        self.db.add(rent_log)
        self.db.commit()

        with self.assertRaises(HTTPException) as raised:
            update_rent_log(
                rent_log.id,
                RentLogUpdate(paid_date=None),
                self.owner,
                self.db,
            )

        self.assertEqual(raised.exception.status_code, 400)
        self.assertEqual(rent_log.paid_date, date(2026, 12, 1))

    def test_payment_endpoint_adds_to_current_amount_and_rejects_stale_patch(self) -> None:
        rent_log = RentLog(
            owner_id=self.owner.id,
            unit_id=self.unit.id,
            billing_month="2026-12",
            due_date=date(2026, 12, 1),
            paid_date=date(2026, 12, 2),
            amount_due=Decimal("1000.00"),
            amount_paid=Decimal("200.00"),
            status="Partial",
            delay_days=1,
        )
        self.db.add(rent_log)
        self.db.commit()

        first = record_rent_payment(
            rent_log.id,
            RentPaymentRequest(
                amount_received=Decimal("100.00"),
                paid_date=date(2026, 12, 3),
                payment_mode="UPI",
            ),
            self.owner,
            self.db,
        )
        first_amount_paid = first.amount_paid
        second = record_rent_payment(
            rent_log.id,
            RentPaymentRequest(
                amount_received=Decimal("200.00"),
                paid_date=date(2026, 12, 4),
                payment_mode="Cash",
            ),
            self.owner,
            self.db,
        )

        self.assertEqual(first_amount_paid, Decimal("300.00"))
        self.assertEqual(second.amount_paid, Decimal("500.00"))
        self.assertEqual(second.status, "Partial")

        with self.assertRaises(HTTPException) as raised:
            update_rent_log(
                rent_log.id,
                RentLogUpdate(amount_paid=Decimal("700.00")),
                self.owner,
                self.db,
            )
        self.assertEqual(raised.exception.status_code, 422)

        with self.assertRaises(HTTPException) as raised:
            record_rent_payment(
                rent_log.id,
                RentPaymentRequest(
                    amount_received=Decimal("600.00"),
                    paid_date=date(2026, 12, 5),
                    payment_mode="UPI",
                ),
                self.owner,
                self.db,
            )
        self.assertEqual(raised.exception.status_code, 422)
        self.assertEqual(rent_log.amount_paid, Decimal("500.00"))

    def test_payment_endpoint_sends_receipt_after_full_payment_commit(self) -> None:
        rent_log = RentLog(
            owner_id=self.owner.id,
            unit_id=self.unit.id,
            billing_month="2026-12",
            due_date=date(2026, 12, 1),
            paid_date=date(2026, 12, 2),
            amount_due=Decimal("1000.00"),
            amount_paid=Decimal("900.00"),
            status="Partial",
            delay_days=1,
        )
        self.db.add(rent_log)
        self.db.commit()
        committed = []
        event.listen(self.db, "after_commit", lambda _session: committed.append(True))

        def assert_committed_before_receipt(*_args, **_kwargs) -> str:
            self.assertTrue(committed)
            return "Sent"

        with patch(
            "main.send_payment_receipt",
            side_effect=assert_committed_before_receipt,
        ) as send_receipt:
            result = record_rent_payment(
                rent_log.id,
                RentPaymentRequest(
                    amount_received=Decimal("100.00"),
                    paid_date=date(2026, 12, 3),
                    payment_mode="UPI",
                ),
                self.owner,
                self.db,
            )

        self.assertEqual(result.status, "Paid")
        send_receipt.assert_called_once()

    def test_patch_can_clear_nullable_unit_and_expense_fields(self) -> None:
        self.unit.tenant_phone = "+919876543210"
        self.unit.tenant_email = "tenant-one@example.com"
        expense = ExpenseTransfer(
            owner_id=self.owner.id,
            entry_date=date(2026, 12, 1),
            entry_type="Property Expense",
            category_or_person="Repair",
            description="Old note",
            amount=Decimal("10.00"),
        )
        self.db.add(expense)
        self.db.commit()

        updated_unit = update_property(
            self.unit.id,
            PropertyUnitUpdate(tenant_phone=None, tenant_email=None),
            self.owner,
            self.db,
        )
        updated_expense = update_expense_transfer(
            expense.id,
            ExpenseTransferUpdate(description=None),
            self.owner,
            self.db,
        )

        self.assertIsNone(updated_unit.tenant_phone)
        self.assertIsNone(updated_unit.tenant_email)
        self.assertIsNone(updated_expense.description)

    def test_vacate_archives_tenant_and_resets_unit(self) -> None:
        self.unit.advance_held = Decimal("500.00")
        self.db.commit()

        archived = vacate_tenant(
            self.unit.id,
            VacateSettlementRequest(
                move_in_date=date(2025, 1, 1),
                move_out_date=date(2026, 12, 1),
                deductions=Decimal("100.00"),
                deduction_reason="Repairs",
            ),
            self.owner,
            self.db,
        )

        with self.assertRaises(HTTPException) as raised:
            vacate_tenant(
                self.unit.id,
                VacateSettlementRequest(
                    move_in_date=date(2025, 1, 1),
                    move_out_date=date(2026, 12, 1),
                    deductions=Decimal("100.00"),
                    deduction_reason="Repairs",
                ),
                self.owner,
                self.db,
            )
        self.assertEqual(raised.exception.status_code, 409)
        self.assertEqual(archived.net_refunded, Decimal("400.00"))
        self.assertEqual(self.unit.status, "Vacant")
        self.assertIsNone(self.unit.tenant_name)
        refund = self.db.scalar(
            select(ExpenseTransfer).where(
                ExpenseTransfer.owner_id == self.owner.id,
                ExpenseTransfer.entry_type == "Transfer Out",
            )
        )
        self.assertEqual(refund.category_or_person, "Tenant")
        self.assertEqual(refund.description, "Security deposit settlement refund")
        self.assertEqual(refund.amount, Decimal("400.00"))
        summary = kpi_summary(self.owner, self.db, billing_month="2026-12")
        self.assertEqual(summary.net_cash_in_hand, Decimal("-400.00"))
        self.assertEqual(
            self.db.scalar(select(func.count()).select_from(PastTenant)),
            1,
        )


if __name__ == "__main__":
    unittest.main()
