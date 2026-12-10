from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "currency_code IN ('INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD')",
            name="ck_users_currency_code",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    currency_code: Mapped[str] = mapped_column(String(3), default="INR", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class PropertyUnit(Base):
    __tablename__ = "properties_units"
    __table_args__ = (
        UniqueConstraint("id", "owner_id", name="uq_properties_units_id_owner"),
        ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        CheckConstraint("monthly_rent >= 0", name="ck_units_monthly_rent_nonnegative"),
        CheckConstraint("advance_held >= 0", name="ck_units_advance_nonnegative"),
        CheckConstraint("due_day BETWEEN 1 AND 28", name="ck_units_due_day"),
        CheckConstraint("status IN ('Occupied', 'Vacant')", name="ck_units_status"),
        Index("ix_properties_units_owner_status", "owner_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, nullable=False)
    property_name: Mapped[str] = mapped_column(String(200), nullable=False)
    unit_name: Mapped[str] = mapped_column(String(160), nullable=False)
    tenant_name: Mapped[str | None] = mapped_column(String(160))
    tenant_phone: Mapped[str | None] = mapped_column(String(40))
    tenant_alt_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    tenant_email: Mapped[str | None] = mapped_column(String(320))
    monthly_rent: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    advance_held: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0, nullable=False)
    advance_paid_date: Mapped[date | None] = mapped_column(Date)
    due_day: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    reminder_paused: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    status: Mapped[str] = mapped_column(String(10), default="Vacant", nullable=False)


class RentLog(Base):
    __tablename__ = "rent_logs"
    __table_args__ = (
        ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        ForeignKeyConstraint(
            ["unit_id", "owner_id"],
            ["properties_units.id", "properties_units.owner_id"],
            ondelete="RESTRICT",
        ),
        UniqueConstraint("unit_id", "billing_month", name="uq_rent_logs_unit_month"),
        CheckConstraint("amount_due >= 0", name="ck_rent_amount_due_nonnegative"),
        CheckConstraint("amount_paid >= 0", name="ck_rent_amount_paid_nonnegative"),
        CheckConstraint("amount_paid <= amount_due", name="ck_rent_amount_paid_lte_due"),
        CheckConstraint("status IN ('Paid', 'Pending', 'Partial')", name="ck_rent_status"),
        CheckConstraint(
            "payment_mode IS NULL OR payment_mode IN "
            "('UPI', 'Bank Transfer', 'Card', 'Cash')",
            name="ck_rent_payment_mode",
        ),
        CheckConstraint(
            "length(billing_month) = 7 "
            "AND substr(billing_month, 5, 1) = '-' "
            "AND CAST(substr(billing_month, 1, 4) AS INTEGER) BETWEEN 1 AND 9999 "
            "AND CAST(substr(billing_month, 6, 2) AS INTEGER) BETWEEN 1 AND 12",
            name="ck_rent_billing_month",
        ),
        CheckConstraint(
            "billing_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'",
            name="ck_rent_billing_month_format",
        ).ddl_if(dialect="postgresql"),
        Index("ix_rent_logs_owner_month", "owner_id", "billing_month"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_id: Mapped[int] = mapped_column(Integer, nullable=False)
    billing_month: Mapped[str] = mapped_column(String(7), nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)
    paid_date: Mapped[date | None] = mapped_column(Date)
    amount_due: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    amount_paid: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(10), default="Pending", nullable=False)
    delay_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    payment_mode: Mapped[str | None] = mapped_column(String(20))
    notes: Mapped[str | None] = mapped_column(Text)


class PastTenant(Base):
    __tablename__ = "past_tenants"
    __table_args__ = (
        ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        CheckConstraint("advance_held >= 0", name="ck_past_advance_nonnegative"),
        CheckConstraint("deductions >= 0", name="ck_past_deductions_nonnegative"),
        CheckConstraint("net_refunded >= 0", name="ck_past_refund_nonnegative"),
        Index("ix_past_tenants_owner", "owner_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, nullable=False)
    property_name: Mapped[str] = mapped_column(String(200), nullable=False)
    unit_name: Mapped[str] = mapped_column(String(160), nullable=False)
    tenant_name: Mapped[str] = mapped_column(String(160), nullable=False)
    tenant_phone: Mapped[str | None] = mapped_column(String(40))
    move_in_date: Mapped[date | None] = mapped_column(Date)
    move_out_date: Mapped[date] = mapped_column(Date, nullable=False)
    advance_held: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    deductions: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0, nullable=False)
    deduction_reason: Mapped[str | None] = mapped_column(Text)
    net_refunded: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    settled_date: Mapped[date] = mapped_column(Date, nullable=False)


class ExpenseTransfer(Base):
    __tablename__ = "expenses_transfers"
    __table_args__ = (
        ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        CheckConstraint(
            "entry_type IN ('Property Expense', 'Transfer Out', 'Return In')",
            name="ck_expense_transfer_type",
        ),
        CheckConstraint("amount >= 0", name="ck_expense_transfer_amount"),
        Index("ix_expenses_transfers_owner_date", "owner_id", "entry_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, nullable=False)
    entry_date: Mapped[date] = mapped_column(Date, nullable=False)
    entry_type: Mapped[str] = mapped_column(String(20), nullable=False)
    category_or_person: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)


class NotificationLog(Base):
    __tablename__ = "notification_logs"
    __table_args__ = (
        ForeignKeyConstraint(["owner_id"], ["users.id"], ondelete="CASCADE"),
        ForeignKeyConstraint(
            ["unit_id", "owner_id"],
            ["properties_units.id", "properties_units.owner_id"],
            ondelete="CASCADE",
        ),
        CheckConstraint(
            "trigger_type IN ('1st_of_month', '1_day_before', 'overdue_2day', 'receipt')",
            name="ck_notification_trigger",
        ),
        CheckConstraint("channel IN ('Email', 'WhatsApp', 'SMS')", name="ck_notification_channel"),
        Index("ix_notification_logs_owner_sent", "owner_id", "sent_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_id: Mapped[int] = mapped_column(Integer, nullable=False)
    billing_month: Mapped[str] = mapped_column(String(7), nullable=False)
    trigger_type: Mapped[str] = mapped_column(String(20), nullable=False)
    channel: Mapped[str] = mapped_column(String(10), nullable=False)
    message_body: Mapped[str] = mapped_column(Text, nullable=False)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
