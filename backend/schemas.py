from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


CurrencyCode = Literal["INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD"]
PaymentMode = Literal["UPI", "Bank Transfer", "Card", "Cash"]
UnitStatus = Literal["Occupied", "Vacant"]
EntryType = Literal["Property Expense", "Transfer Out", "Return In"]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=160)
    email: EmailStr = Field(max_length=320)
    password: str = Field(min_length=12, max_length=72)
    currency_code: CurrencyCode = "INR"

    @field_validator("password")
    @classmethod
    def validate_password_bytes(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 UTF-8 bytes")
        return value

    @field_validator("full_name")
    @classmethod
    def strip_full_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Full name cannot be blank")
        return value


class LoginRequest(BaseModel):
    email: EmailStr = Field(max_length=320)
    password: str = Field(min_length=1, max_length=72)

    @field_validator("password")
    @classmethod
    def validate_password_bytes(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 UTF-8 bytes")
        return value


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=160)
    currency_code: CurrencyCode | None = None

    @field_validator("full_name")
    @classmethod
    def strip_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Full name cannot be blank")
        return value


class UserRead(ORMModel):
    id: int
    full_name: str
    email: EmailStr
    currency_code: CurrencyCode
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"


class PropertyUnitCreate(BaseModel):
    property_name: str = Field(min_length=1, max_length=200)
    unit_name: str = Field(min_length=1, max_length=160)
    tenant_name: str | None = Field(default=None, max_length=160)
    tenant_phone: str | None = Field(default=None, max_length=40)
    tenant_alt_phone: str | None = Field(default=None, max_length=40)
    tenant_email: EmailStr | None = Field(default=None, max_length=320)
    monthly_rent: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    advance_held: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=2)
    advance_paid_date: date | None = None
    due_day: int = Field(default=1, ge=1, le=28)
    reminder_paused: bool = False
    status: UnitStatus = "Vacant"

    @field_validator("property_name", "unit_name")
    @classmethod
    def strip_names(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name cannot be blank")
        return value


class PropertyUnitUpdate(BaseModel):
    property_name: str | None = Field(default=None, min_length=1, max_length=200)
    unit_name: str | None = Field(default=None, min_length=1, max_length=160)
    tenant_name: str | None = Field(default=None, max_length=160)
    tenant_phone: str | None = Field(default=None, max_length=40)
    tenant_alt_phone: str | None = Field(default=None, max_length=40)
    tenant_email: EmailStr | None = Field(default=None, max_length=320)
    monthly_rent: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    advance_held: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    advance_paid_date: date | None = None
    due_day: int | None = Field(default=None, ge=1, le=28)
    reminder_paused: bool | None = None
    status: UnitStatus | None = None


class PropertyUnitRead(ORMModel):
    id: int
    owner_id: int
    property_name: str
    unit_name: str
    tenant_name: str | None
    tenant_phone: str | None
    tenant_alt_phone: str | None
    tenant_email: EmailStr | None
    monthly_rent: Decimal
    advance_held: Decimal
    advance_paid_date: date | None
    due_day: int
    reminder_paused: bool
    status: UnitStatus


class RentLogCreate(BaseModel):
    unit_id: int = Field(gt=0)
    billing_month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    due_date: date
    paid_date: date | None = None
    amount_due: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    amount_paid: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=2)
    payment_mode: PaymentMode | None = None
    notes: str | None = None


class RentLogUpdate(BaseModel):
    billing_month: str | None = Field(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    due_date: date | None = None
    paid_date: date | None = None
    amount_due: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    amount_paid: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    payment_mode: PaymentMode | None = None
    notes: str | None = None


class RentPaymentRequest(BaseModel):
    amount_received: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    paid_date: date
    payment_mode: PaymentMode


class RentLogRead(ORMModel):
    id: int
    owner_id: int
    unit_id: int
    billing_month: str
    due_date: date
    paid_date: date | None
    amount_due: Decimal
    amount_paid: Decimal
    status: Literal["Paid", "Pending", "Partial"]
    delay_days: int
    payment_mode: PaymentMode | None
    notes: str | None


class ExpenseTransferCreate(BaseModel):
    entry_date: date
    entry_type: EntryType
    category_or_person: str = Field(min_length=1, max_length=200)
    description: str | None = None
    amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class ExpenseTransferUpdate(BaseModel):
    entry_date: date | None = None
    entry_type: EntryType | None = None
    category_or_person: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    amount: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)


class ExpenseTransferRead(ORMModel):
    id: int
    owner_id: int
    entry_date: date
    entry_type: EntryType
    category_or_person: str
    description: str | None
    amount: Decimal


class PastTenantRead(ORMModel):
    id: int
    owner_id: int
    property_name: str
    unit_name: str
    tenant_name: str
    tenant_phone: str | None
    move_in_date: date | None
    move_out_date: date
    advance_held: Decimal
    deductions: Decimal
    deduction_reason: str | None
    net_refunded: Decimal
    settled_date: date


class VacateSettlementRequest(BaseModel):
    move_in_date: date | None = None
    move_out_date: date
    deductions: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=2)
    deduction_reason: str | None = None
    settled_date: date | None = None


class NotificationLogRead(ORMModel):
    id: int
    owner_id: int
    unit_id: int
    billing_month: str
    trigger_type: str
    channel: str
    message_body: str
    sent_at: datetime


class KPISummary(BaseModel):
    total_rent_collected: Decimal
    expected_rent: Decimal
    collected_rent: Decimal
    pending_rent: Decimal
    total_advance_held: Decimal
    net_cash_in_hand: Decimal
    earliest_billing_month: str | None


class ReminderRunResult(BaseModel):
    checked_units: int
    reminders_sent: int
    reminders_previewed: int = 0
    reminders_failed: int = 0
    reminders_skipped: int = 0