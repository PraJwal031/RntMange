import calendar
import logging
import os
from contextlib import asynccontextmanager
from datetime import date, datetime, time
from decimal import Decimal
from typing import Annotated
from urllib.parse import quote
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import case, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth import CurrentUser, router as auth_router, validate_jwt_config
from database import Base, engine, get_db
from models import ExpenseTransfer, NotificationLog, PastTenant, PropertyUnit, RentLog
from reminder_engine import (
    build_action_links,
    format_inr,
    run_locked_reminder_check,
    scheduled_reminder_check,
    send_payment_receipt,
    today_in_timezone,
)
from schemas import (
    ExpenseTransferCreate,
    ExpenseTransferRead,
    ExpenseTransferUpdate,
    KPISummary,
    NotificationLogRead,
    PastTenantRead,
    PropertyUnitCreate,
    PropertyUnitRead,
    PropertyUnitUpdate,
    ReminderRunResult,
    RentLogCreate,
    RentLogRead,
    RentPaymentRequest,
    RentLogUpdate,
    VacateSettlementRequest,
)


logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO").upper())
reminder_timezone = ZoneInfo("Asia/Kolkata")
timezone_name = reminder_timezone.key
reminder_scheduler = BackgroundScheduler(timezone=ZoneInfo("Asia/Kolkata"))


def _daily_reminder_trigger() -> CronTrigger:
    return CronTrigger(hour=9, minute=0, timezone=ZoneInfo("Asia/Kolkata"))


def _should_run_startup_catchup(now: datetime) -> bool:
    local_time = now.astimezone(reminder_timezone).time().replace(tzinfo=None)
    return local_time >= time(9, 0)


def _schedule_startup_catchup(now: datetime) -> None:
    if not _should_run_startup_catchup(now):
        return
    reminder_scheduler.add_job(
        scheduled_reminder_check,
        trigger="date",
        run_date=now,
        kwargs={"timezone_name": timezone_name},
        id="startup-reminder-catch-up",
        replace_existing=True,
        misfire_grace_time=3600,
    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    validate_jwt_config()
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "postgresql":
        with engine.begin() as connection:
            connection.execute(
                text(
                    "ALTER TABLE properties_units "
                    "ADD COLUMN IF NOT EXISTS tenant_alt_phone VARCHAR(40)"
                )
            )
    reminder_scheduler.add_job(
        scheduled_reminder_check,
        _daily_reminder_trigger(),
        kwargs={"timezone_name": timezone_name},
        id="daily-rent-reminders",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=3600,
    )
    _schedule_startup_catchup(datetime.now(reminder_timezone))
    reminder_scheduler.start()
    try:
        yield
    finally:
        reminder_scheduler.shutdown(wait=False)


app = FastAPI(
    title="Property Management API",
    version="1.0.0",
    description="Multi-tenant rental, payment, and property management API.",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    lifespan=lifespan,
)
cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth_router)


def _owned_unit(db: Session, owner_id: int, unit_id: int) -> PropertyUnit:
    unit = db.scalar(
        select(PropertyUnit).where(
            PropertyUnit.id == unit_id,
            PropertyUnit.owner_id == owner_id,
        )
    )
    if unit is None:
        raise HTTPException(status_code=404, detail="Property unit not found")
    return unit


def _rent_log(db: Session, owner_id: int, log_id: int) -> RentLog:
    row = db.scalar(
        select(RentLog).where(RentLog.id == log_id, RentLog.owner_id == owner_id)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Rent log not found")
    return row


def _expense(db: Session, owner_id: int, entry_id: int) -> ExpenseTransfer:
    row = db.scalar(
        select(ExpenseTransfer).where(
            ExpenseTransfer.id == entry_id,
            ExpenseTransfer.owner_id == owner_id,
        )
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Expense or transfer not found")
    return row


def _rent_status(amount_due: Decimal, amount_paid: Decimal) -> str:
    if amount_paid >= amount_due:
        return "Paid"
    if amount_paid > 0:
        return "Partial"
    return "Pending"


def _refresh_rent_calculations(row: RentLog) -> None:
    if row.amount_paid > row.amount_due:
        raise HTTPException(status_code=422, detail="Amount paid cannot exceed amount due")
    row.status = _rent_status(row.amount_due, row.amount_paid)
    row.delay_days = (row.paid_date - row.due_date).days if row.paid_date else 0


def _commit_or_conflict(db: Session, detail: str) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=detail) from None


def _normalize_phone(phone: str | None) -> str | None:
    if phone is None:
        return None
    return phone.strip() or None


@app.get("/health", include_in_schema=False)
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/properties", response_model=list[PropertyUnitRead])
def list_properties(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
) -> list[PropertyUnit]:
    return db.scalars(
        select(PropertyUnit)
        .where(PropertyUnit.owner_id == current_user.id)
        .order_by(PropertyUnit.id)
        .offset(offset)
        .limit(limit)
    ).all()


@app.post(
    "/api/properties",
    response_model=PropertyUnitRead,
    status_code=status.HTTP_201_CREATED,
)
def create_property(
    payload: PropertyUnitCreate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> PropertyUnit:
    if payload.status == "Occupied" and not payload.tenant_name:
        raise HTTPException(status_code=422, detail="Occupied units require a tenant name")
    values = payload.model_dump()
    values["tenant_alt_phone"] = _normalize_phone(values["tenant_alt_phone"])
    unit = PropertyUnit(owner_id=current_user.id, **values)
    db.add(unit)
    db.commit()
    db.refresh(unit)
    return unit


@app.get("/api/properties/{unit_id}", response_model=PropertyUnitRead)
def get_property(
    unit_id: int,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> PropertyUnit:
    return _owned_unit(db, current_user.id, unit_id)


@app.patch("/api/properties/{unit_id}", response_model=PropertyUnitRead)
def update_property(
    unit_id: int,
    payload: PropertyUnitUpdate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> PropertyUnit:
    unit = _owned_unit(db, current_user.id, unit_id)
    updates = payload.model_dump(exclude_unset=True)
    if "tenant_alt_phone" in updates:
        updates["tenant_alt_phone"] = _normalize_phone(updates["tenant_alt_phone"])
    for field in ("property_name", "unit_name", "monthly_rent", "advance_held", "due_day", "status"):
        if field in updates and updates[field] is None:
            raise HTTPException(status_code=422, detail=f"{field} cannot be null")
    if updates.get("status") == "Vacant" and unit.status == "Occupied":
        raise HTTPException(
            status_code=409,
            detail="Use the vacate settlement endpoint to archive an active tenant",
        )
    if updates.get("status", unit.status) == "Occupied" and not updates.get(
        "tenant_name", unit.tenant_name
    ):
        raise HTTPException(status_code=422, detail="Occupied units require a tenant name")
    for key, value in updates.items():
        setattr(unit, key, value)

    if "due_day" in updates or "monthly_rent" in updates:
        current_month = today_in_timezone(timezone_name).strftime("%Y-%m")
        unpaid_logs = db.scalars(
            select(RentLog).where(
                RentLog.owner_id == current_user.id,
                RentLog.unit_id == unit.id,
                RentLog.billing_month >= current_month,
                RentLog.amount_paid == 0,
            )
        ).all()
        for log in unpaid_logs:
            if "due_day" in updates:
                year, month = (int(part) for part in log.billing_month.split("-"))
                max_day = calendar.monthrange(year, month)[1]
                log.due_date = date(year, month, min(unit.due_day, max_day))
            if "monthly_rent" in updates:
                log.amount_due = unit.monthly_rent
            _refresh_rent_calculations(log)

    db.commit()
    db.refresh(unit)
    return unit



@app.delete("/api/properties/{unit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_property(
    unit_id: int,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> None:
    unit = _owned_unit(db, current_user.id, unit_id)
    db.delete(unit)
    _commit_or_conflict(db, "This unit has rent history and cannot be deleted")


@app.post("/api/properties/{unit_id}/reminder-pause", response_model=PropertyUnitRead)
def toggle_reminder_pause(
    unit_id: int,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> PropertyUnit:
    unit = _owned_unit(db, current_user.id, unit_id)
    unit.reminder_paused = not unit.reminder_paused
    db.commit()
    db.refresh(unit)
    return unit


@app.get("/api/rent-logs", response_model=list[RentLogRead])
def list_rent_logs(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    unit_id: int | None = Query(default=None, gt=0),
    billing_month: str | None = Query(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
) -> list[RentLog]:
    query = select(RentLog).where(RentLog.owner_id == current_user.id)
    if unit_id is not None:
        query = query.where(RentLog.unit_id == unit_id)
    if billing_month is not None:
        query = query.where(RentLog.billing_month == billing_month)
    return db.scalars(query.order_by(RentLog.due_date.desc()).offset(offset).limit(limit)).all()


@app.post("/api/rent-logs", response_model=RentLogRead, status_code=status.HTTP_201_CREATED)
def create_rent_log(
    payload: RentLogCreate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> RentLog:
    unit = _owned_unit(db, current_user.id, payload.unit_id)
    if payload.due_date.strftime("%Y-%m") != payload.billing_month:
        raise HTTPException(
            status_code=422,
            detail="Due date must be within the selected billing month",
        )
    if payload.amount_paid > payload.amount_due:
        raise HTTPException(status_code=422, detail="Amount paid cannot exceed amount due")
    values = payload.model_dump()
    if values["amount_paid"] > 0 and values["paid_date"] is None:
        values["paid_date"] = today_in_timezone(timezone_name)
    row = RentLog(
        owner_id=current_user.id,
        status=_rent_status(values["amount_due"], values["amount_paid"]),
        delay_days=0,
        **values,
    )
    if row.paid_date:
        row.delay_days = (row.paid_date - row.due_date).days
    db.add(row)
    _commit_or_conflict(db, "A rent log already exists for this unit and billing month")
    db.refresh(row)
    if row.status == "Paid":
        delivery_status = send_payment_receipt(db, unit, row)
        if delivery_status is not None:
            db.commit()
    return row


@app.get("/api/rent-logs/{log_id}", response_model=RentLogRead)
def get_rent_log(
    log_id: int,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> RentLog:
    return _rent_log(db, current_user.id, log_id)


@app.patch("/api/rent-logs/{log_id}", response_model=RentLogRead)
def update_rent_log(
    log_id: int,
    payload: RentLogUpdate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> RentLog:
    row = _rent_log(db, current_user.id, log_id)
    updates = payload.model_dump(exclude_unset=True)
    if "amount_paid" in updates:
        raise HTTPException(
            status_code=422,
            detail="Use the rent payment endpoint to record an additional payment",
        )
    for field in ("billing_month", "due_date", "amount_due"):
        if field in updates and updates[field] is None:
            raise HTTPException(status_code=422, detail=f"{field} cannot be null")
    updated_amount_paid = row.amount_paid
    updated_paid_date = updates.get("paid_date", row.paid_date)
    if updated_amount_paid > 0 and updated_paid_date is None:
        raise HTTPException(
            status_code=400,
            detail="paid_date is required when amount_paid is greater than zero",
        )
    updated_month = updates.get("billing_month", row.billing_month)
    updated_due_date = updates.get("due_date", row.due_date)
    if updated_due_date.strftime("%Y-%m") != updated_month:
        raise HTTPException(
            status_code=422,
            detail="Due date must be within the selected billing month",
        )
    was_paid = row.status == "Paid"
    for key, value in updates.items():
        setattr(row, key, value)
    _refresh_rent_calculations(row)
    send_receipt = not was_paid and row.status == "Paid"
    _commit_or_conflict(db, "A rent log already exists for this unit and billing month")
    db.refresh(row)
    if send_receipt:
        unit = _owned_unit(db, current_user.id, row.unit_id)
        delivery_status = send_payment_receipt(db, unit, row)
        if delivery_status is not None:
            db.commit()
    return row


@app.post("/api/rent-logs/{log_id}/payments", response_model=RentLogRead)
def record_rent_payment(
    log_id: int,
    payload: RentPaymentRequest,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> RentLog:
    row = _rent_log(db, current_user.id, log_id)
    db.refresh(row, with_for_update=True)
    updated_amount_paid = row.amount_paid + payload.amount_received
    if updated_amount_paid > row.amount_due:
        raise HTTPException(status_code=422, detail="Amount received exceeds the outstanding rent")

    was_paid = row.status == "Paid"
    row.amount_paid = updated_amount_paid
    row.paid_date = payload.paid_date
    row.payment_mode = payload.payment_mode
    _refresh_rent_calculations(row)
    _commit_or_conflict(db, "Could not record the rent payment")
    db.refresh(row)
    if not was_paid and row.status == "Paid":
        unit = _owned_unit(db, current_user.id, row.unit_id)
        delivery_status = send_payment_receipt(db, unit, row)
        if delivery_status is not None:
            db.commit()
    return row


@app.delete("/api/rent-logs/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_rent_log(
    log_id: int,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> None:
    db.delete(_rent_log(db, current_user.id, log_id))
    db.commit()


@app.get("/api/expenses-transfers", response_model=list[ExpenseTransferRead])
def list_expenses_transfers(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
) -> list[ExpenseTransfer]:
    return db.scalars(
        select(ExpenseTransfer)
        .where(ExpenseTransfer.owner_id == current_user.id)
        .order_by(ExpenseTransfer.entry_date.desc())
        .offset(offset)
        .limit(limit)
    ).all()


@app.post(
    "/api/expenses-transfers",
    response_model=ExpenseTransferRead,
    status_code=status.HTTP_201_CREATED,
)
def create_expense_transfer(
    payload: ExpenseTransferCreate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> ExpenseTransfer:
    row = ExpenseTransfer(owner_id=current_user.id, **payload.model_dump())
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@app.get("/api/expenses-transfers/{entry_id}", response_model=ExpenseTransferRead)
def get_expense_transfer(
    entry_id: int,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> ExpenseTransfer:
    return _expense(db, current_user.id, entry_id)


@app.patch("/api/expenses-transfers/{entry_id}", response_model=ExpenseTransferRead)
def update_expense_transfer(
    entry_id: int,
    payload: ExpenseTransferUpdate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> ExpenseTransfer:
    row = _expense(db, current_user.id, entry_id)
    updates = payload.model_dump(exclude_unset=True)
    for field in ("entry_date", "entry_type", "category_or_person", "amount"):
        if field in updates and updates[field] is None:
            raise HTTPException(status_code=422, detail=f"{field} cannot be null")
    for key, value in updates.items():
        setattr(row, key, value)
    db.commit()
    db.refresh(row)
    return row


@app.delete("/api/expenses-transfers/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense_transfer(
    entry_id: int,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> None:
    db.delete(_expense(db, current_user.id, entry_id))
    db.commit()


@app.get("/api/past-tenants", response_model=list[PastTenantRead])
def list_past_tenants(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
) -> list[PastTenant]:
    return db.scalars(
        select(PastTenant)
        .where(PastTenant.owner_id == current_user.id)
        .order_by(PastTenant.move_out_date.desc())
        .offset(offset)
        .limit(limit)
    ).all()


@app.post(
    "/api/properties/{unit_id}/vacate",
    response_model=PastTenantRead,
    status_code=status.HTTP_201_CREATED,
)
def vacate_tenant(
    unit_id: int,
    payload: VacateSettlementRequest,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> PastTenant:
    unit = _owned_unit(db, current_user.id, unit_id)
    if unit.status != "Occupied" or not unit.tenant_name:
        raise HTTPException(status_code=409, detail="Unit has no active tenant to settle")
    if payload.deductions > unit.advance_held:
        raise HTTPException(status_code=422, detail="Deductions cannot exceed advance held")
    if payload.move_in_date and payload.move_in_date > payload.move_out_date:
        raise HTTPException(status_code=422, detail="Move-in date cannot be after move-out date")
    archived = PastTenant(
        owner_id=current_user.id,
        property_name=unit.property_name,
        unit_name=unit.unit_name,
        tenant_name=unit.tenant_name,
        tenant_phone=unit.tenant_phone,
        move_in_date=payload.move_in_date,
        move_out_date=payload.move_out_date,
        advance_held=unit.advance_held,
        deductions=payload.deductions,
        deduction_reason=payload.deduction_reason,
        net_refunded=unit.advance_held - payload.deductions,
        settled_date=payload.settled_date or today_in_timezone(timezone_name),
    )

    transition = db.execute(
        update(PropertyUnit)
        .where(
            PropertyUnit.id == unit.id,
            PropertyUnit.owner_id == current_user.id,
            PropertyUnit.status == "Occupied",
            PropertyUnit.property_name == unit.property_name,
            PropertyUnit.unit_name == unit.unit_name,
            PropertyUnit.tenant_name == unit.tenant_name,
            PropertyUnit.tenant_phone == unit.tenant_phone,
            PropertyUnit.tenant_alt_phone == unit.tenant_alt_phone,
            PropertyUnit.tenant_email == unit.tenant_email,
            PropertyUnit.advance_held == unit.advance_held,
        )
        .values(
            tenant_name=None,
            tenant_phone=None,
            tenant_alt_phone=None,
            tenant_email=None,
            advance_held=Decimal("0"),
            advance_paid_date=None,
            reminder_paused=False,
            status="Vacant",
        )
        .execution_options(synchronize_session=False)
    )
    if transition.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="Unit state changed; refresh and try again")

    db.add(archived)
    if archived.net_refunded > 0:
        db.add(
            ExpenseTransfer(
                owner_id=current_user.id,
                entry_date=today_in_timezone(timezone_name),
                entry_type="Transfer Out",
                category_or_person=unit.tenant_name,
                description="Security deposit settlement refund",
                amount=archived.net_refunded,
            )
        )
    db.commit()
    db.refresh(archived)
    return archived


@app.get("/api/notification-logs", response_model=list[NotificationLogRead])
def list_notification_logs(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
) -> list[NotificationLog]:
    return db.scalars(
        select(NotificationLog)
        .where(NotificationLog.owner_id == current_user.id)
        .order_by(NotificationLog.sent_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()


@app.get("/api/properties/{unit_id}/reminder-links")
def reminder_links(
    unit_id: int,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    billing_month: str = Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
) -> dict[str, str | None]:
    unit = _owned_unit(db, current_user.id, unit_id)
    year, month = (int(value) for value in billing_month.split("-"))
    due_date = date(year, month, unit.due_day)
    body = (
        f"Hello {unit.tenant_name or 'Tenant'}, rent of {format_inr(unit.monthly_rent)} is due "
        f"on {due_date.isoformat()} for {unit.property_name}, {unit.unit_name}."
    )
    whatsapp_url, sms_url = build_action_links(
        unit.tenant_phone or unit.tenant_alt_phone,
        body,
    )
    return {
        "whatsapp_url": whatsapp_url,
        "sms_url": sms_url,
        "message": body,
    }


@app.get("/api/dashboard/summary", response_model=KPISummary)
def kpi_summary(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    billing_month: Annotated[
        str | None,
        Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    ] = None,
) -> KPISummary:
    owner_id = current_user.id
    selected_month = billing_month or today_in_timezone(timezone_name).strftime("%Y-%m")
    total_collected = db.scalar(
        select(func.coalesce(func.sum(RentLog.amount_paid), 0)).where(
            RentLog.owner_id == owner_id
        )
    )
    occupied_units = db.scalars(
        select(PropertyUnit).where(
            PropertyUnit.owner_id == owner_id,
            PropertyUnit.status == "Occupied",
        )
    ).all()
    occupied_unit_ids = [unit.id for unit in occupied_units]
    month_logs = (
        db.scalars(
            select(RentLog).where(
                RentLog.owner_id == owner_id,
                RentLog.billing_month == selected_month,
                RentLog.unit_id.in_(occupied_unit_ids),
            )
        ).all()
        if occupied_unit_ids
        else []
    )
    logs_by_unit = {row.unit_id: row for row in month_logs}
    expected = sum(
        (logs_by_unit[unit.id].amount_due if unit.id in logs_by_unit else unit.monthly_rent)
        for unit in occupied_units
    )
    collected = sum(
        (logs_by_unit[unit.id].amount_paid for unit in occupied_units if unit.id in logs_by_unit),
        Decimal("0"),
    )
    pending = expected - collected
    earliest_billing_month = db.scalar(
        select(func.min(RentLog.billing_month)).where(RentLog.owner_id == owner_id)
    )
    advances = db.scalar(
        select(func.coalesce(func.sum(PropertyUnit.advance_held), 0)).where(
            PropertyUnit.owner_id == owner_id
        )
    )
    inflow_outflow = db.scalar(
        select(
            func.coalesce(
                func.sum(
                    case(
                        (ExpenseTransfer.entry_type == "Return In", ExpenseTransfer.amount),
                        else_=0,
                    )
                    - case(
                        (
                            ExpenseTransfer.entry_type.in_(["Property Expense", "Transfer Out"]),
                            ExpenseTransfer.amount,
                        ),
                        else_=0,
                    )
                ),
                0,
            )
        ).where(ExpenseTransfer.owner_id == owner_id)
    )
    return KPISummary(
        total_rent_collected=Decimal(total_collected or 0),
        expected_rent=Decimal(expected),
        collected_rent=Decimal(collected),
        pending_rent=Decimal(pending),
        total_advance_held=Decimal(advances or 0),
        net_cash_in_hand=Decimal(total_collected or 0) + Decimal(inflow_outflow or 0),
        earliest_billing_month=earliest_billing_month,
    )


@app.post("/api/reminders/run", response_model=ReminderRunResult)
def manual_reminder_check(
    current_user: CurrentUser,
) -> ReminderRunResult:
    result = run_locked_reminder_check(
        timezone_name=timezone_name,
        owner_id=current_user.id,
    )
    if result is None:
        raise HTTPException(status_code=409, detail="A reminder check is already running")
    (
        checked_units,
        reminders_sent,
        reminders_previewed,
        reminders_failed,
        reminders_skipped,
    ) = result
    return ReminderRunResult(
        checked_units=checked_units,
        reminders_sent=reminders_sent,
        reminders_previewed=reminders_previewed,
        reminders_failed=reminders_failed,
        reminders_skipped=reminders_skipped,
    )
