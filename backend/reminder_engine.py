import html
import logging
import os
import smtplib
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from email.message import EmailMessage
from urllib.parse import quote
from zoneinfo import ZoneInfo
import json
import urllib.error
import urllib.request


from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from database import engine
from models import NotificationLog, PropertyUnit, RentLog, User


logger = logging.getLogger(__name__)
TRIGGER_INITIAL = "1st_of_month"
TRIGGER_PRE_DUE = "1_day_before"
TRIGGER_OVERDUE = "overdue_2day"
TRIGGER_RECEIPT = "receipt"
DELIVERY_SENT = "Sent"
DELIVERY_PREVIEW = "Preview"
DELIVERY_FAILED = "Failed"
DELIVERY_SKIPPED = "Skipped"
SCHEDULER_LOCK_ID = 5_910_872_263


def today_in_timezone(
    timezone_name: str = "Asia/Kolkata",
    now: datetime | None = None,
) -> date:
    zone = ZoneInfo(timezone_name)
    return (now or datetime.now(zone)).astimezone(zone).date()


def format_inr(amount: Decimal | int | float) -> str:
    value = Decimal(str(amount)).quantize(Decimal("0.01"))
    if value == value.to_integral():
        return f"₹{int(value):,}"
    return f"₹{value:,.2f}"


def format_pretty_date(value: date) -> str:
    return f"{value.day} {value.strftime('%b %Y')}"


def format_billing_month(billing_month: str) -> str:
    year, month = (int(part) for part in billing_month.split("-"))
    return date(year, month, 1).strftime("%b %Y")


def normalize_indian_phone(raw_phone: str | None) -> tuple[str, str]:
    digits = "".join(ch for ch in (raw_phone or "") if ch.isdigit())
    if not digits:
        return "", ""
    if len(digits) == 10:
        wa_digits = f"91{digits}"
    elif len(digits) == 11 and digits.startswith("0"):
        wa_digits = f"91{digits[1:]}"
    else:
        wa_digits = digits
    return wa_digits, f"+{wa_digits}"


def build_action_links(phone: str | None, message: str) -> tuple[str | None, str | None]:
    wa_digits, sms_phone = normalize_indian_phone(phone)
    if not wa_digits:
        return None, None
    encoded = quote(message)
    return f"https://wa.me/{wa_digits}?text={encoded}", f"sms:{sms_phone}?body={encoded}"


def _render_branded_email(
    badge_text: str,
    accent_bg: str,
    accent_text: str,
    headline: str,
    greeting: str,
    intro: str,
    rows: list[tuple[str, str]],
    outro: str,
) -> str:
    row_html = "".join(
        f"""
        <tr>
          <td style="padding: 10px 14px; font-size: 13px; color: #64748b; border-bottom: 1px solid #e2e8f0;">{html.escape(label)}</td>
          <td style="padding: 10px 14px; font-size: 14px; font-weight: 600; color: #0f172a; text-align: right; border-bottom: 1px solid #e2e8f0;">{html.escape(val)}</td>
        </tr>
        """
        for label, val in rows
    )
    return f"""
    <div style="background-color: #f1f5f9; padding: 28px 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <div style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border-radius: 14px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 14px rgba(15, 23, 42, 0.05);">
        <div style="background-color: #0f172a; padding: 20px 26px;">
          <div style="display: inline-block; background-color: {accent_bg}; color: {accent_text}; font-size: 11px; font-weight: 700; letter-spacing: 0.07em; text-transform: uppercase; padding: 4px 10px; border-radius: 999px; margin-bottom: 10px;">
            {html.escape(badge_text)}
          </div>
          <h1 style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff; letter-spacing: -0.01em;">
            {html.escape(headline)}
          </h1>
        </div>
        <div style="padding: 26px; color: #334155; font-size: 15px; line-height: 1.65;">
          <p style="margin: 0 0 14px; font-weight: 600; color: #0f172a;">{html.escape(greeting)}</p>
          <p style="margin: 0 0 20px;">{html.escape(intro)}</p>
          <table style="width: 100%; border-collapse: collapse; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; margin-bottom: 20px;">
            <tbody>
              {row_html}
            </tbody>
          </table>
          <p style="margin: 0 0 18px; font-size: 14px; color: #475569;">{html.escape(outro)}</p>
          <p style="margin: 0; font-weight: 600; color: #0f172a;">Best regards,</p>
        </div>
      </div>
    </div>
    """


def build_reminder_payload(
    tenant_name: str,
    property_name: str,
    unit_name: str,
    billing_month: str,
    amount: Decimal | int | float,
    due_date: date,
    is_overdue: bool = False,
) -> tuple[str, str]:
    month_label = format_billing_month(billing_month)
    due_label = format_pretty_date(due_date)
    amount_label = format_inr(amount)
    unit_label = f"{property_name} · {unit_name}"

    if is_overdue:
        plain = (
            f"Dear {tenant_name},\n\n"
            f"Our records indicate that the rent payment for {unit_label} "
            f"remains pending past the scheduled due date.\n\n"
            f"Overdue Summary:\n"
            f"• Billing Period: {month_label}\n"
            f"• Outstanding Amount: {amount_label}\n"
            f"• Original Due Date: {due_label}\n\n"
            f"We request you to settle the outstanding balance at your earliest convenience. "
            f"Please ignore this notice if payment has already been made.\n\n"
            f"Best regards,"
        )
        rich_html = _render_branded_email(
            badge_text="Overdue Rent Notice",
            accent_bg="#fee2e2",
            accent_text="#991b1b",
            headline=f"Rent Overdue · {month_label}",
            greeting=f"Dear {tenant_name},",
            intro=f"Our records indicate that the rent payment for {unit_label} remains pending past the scheduled due date.",
            rows=[
                ("Property & Unit", unit_label),
                ("Billing Period", month_label),
                ("Outstanding Amount", amount_label),
                ("Original Due Date", due_label),
            ],
            outro="We request you to settle the outstanding balance at your earliest convenience. Please ignore this notice if payment has already been made.",
        )
        return plain, rich_html

    plain = (
        f"Dear {tenant_name},\n\n"
        f"This is a courtesy reminder regarding your monthly rent payment for "
        f"{unit_label}.\n\n"
        f"Payment Summary:\n"
        f"• Billing Period: {month_label}\n"
        f"• Amount Due: {amount_label}\n"
        f"• Due Date: {due_label}\n\n"
        f"Kindly ensure the payment is completed on or before the due date. "
        f"If you have already processed this payment, please disregard this notice.\n\n"
        f"Best regards,"
    )
    rich_html = _render_branded_email(
        badge_text="Rent Payment Reminder",
        accent_bg="#e0e7ff",
        accent_text="#1e40af",
        headline=f"Rent Due Summary · {month_label}",
        greeting=f"Dear {tenant_name},",
        intro=f"This is a courtesy reminder regarding your monthly rent payment for {unit_label}.",
        rows=[
            ("Property & Unit", unit_label),
            ("Billing Period", month_label),
            ("Amount Due", amount_label),
            ("Due Date", due_label),
        ],
        outro="Kindly ensure the payment is completed on or before the due date. If you have already processed this payment, please disregard this notice.",
    )
    return plain, rich_html


def build_reminder_message(
    tenant_name: str,
    property_name: str,
    unit_name: str,
    billing_month: str,
    amount: Decimal | int | float,
    due_date: date,
    is_overdue: bool = False,
) -> str:
    plain, _ = build_reminder_payload(
        tenant_name=tenant_name,
        property_name=property_name,
        unit_name=unit_name,
        billing_month=billing_month,
        amount=amount,
        due_date=due_date,
        is_overdue=is_overdue,
    )
    return plain


def delay_label(delay_days: int) -> str:
    if delay_days <= 0:
        return "Paid On Time ✓"
    return f"Paid ({delay_days} days after due date)"


def due_date_for(year: int, month: int, due_day: int) -> date:
    return date(year, month, due_day)


def _next_month(year: int, month: int) -> tuple[int, int]:
    if month == 12:
        return year + 1, 1
    return year, month + 1


def send_email(recipient: str, subject: str, body: str, html_body: str | None = None) -> bool:
    brevo_api_key = os.getenv("BREVO_API_KEY", "").strip().strip('"').strip("'")
    sender_email = (
        os.getenv("BREVO_SENDER_EMAIL", "").strip().strip('"').strip("'")
        or os.getenv("SMTP_EMAIL", "").strip().strip('"').strip("'")
    )
    sender_name = os.getenv("BREVO_SENDER_NAME", "RntMange").strip() or "RntMange"

    if brevo_api_key and sender_email:
        payload: dict[str, object] = {
            "sender": {"name": sender_name, "email": sender_email},
            "to": [{"email": recipient}],
            "subject": subject,
            "textContent": body,
        }
        if html_body:
            payload["htmlContent"] = html_body

        req = urllib.request.Request(
            "https://api.brevo.com/v3/smtp/email",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "accept": "application/json",
                "api-key": brevo_api_key,
                "content-type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as response:
                return 200 <= response.status < 300
        except urllib.error.HTTPError as exc:
            error_detail = exc.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"Brevo API error {exc.code}: {error_detail}") from exc

    smtp_email = os.getenv("SMTP_EMAIL", "").strip().strip('"').strip("'")
    smtp_password = "".join(os.getenv("SMTP_APP_PASSWORD", "").strip('"').strip("'").split())
    if not smtp_email or not smtp_password:
        logger.info("Email delivery is not configured; reminder preview was not delivered")
        return False

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = smtp_email
    message["To"] = recipient
    message.set_content(body)
    if html_body:
        message.add_alternative(html_body, subtype="html")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=20) as server:
        server.login(smtp_email, smtp_password)
        server.send_message(message)
    return True


def _already_notified(
    db: Session,
    unit: PropertyUnit,
    billing_month: str,
    trigger_type: str,
    today: date,
    timezone_name: str,
) -> bool:
    local_zone = ZoneInfo(timezone_name)
    day_start = datetime.combine(today, time.min, tzinfo=local_zone).astimezone(timezone.utc)
    next_day = datetime.combine(today + timedelta(days=1), time.min, tzinfo=local_zone).astimezone(
        timezone.utc
    )
    existing = db.scalar(
        select(NotificationLog.id)
        .where(
            NotificationLog.owner_id == unit.owner_id,
            NotificationLog.unit_id == unit.id,
            NotificationLog.billing_month == billing_month,
            NotificationLog.trigger_type == trigger_type,
            NotificationLog.sent_at >= day_start,
            NotificationLog.sent_at < next_day,
            ~NotificationLog.message_body.startswith(f"[{DELIVERY_PREVIEW}] "),
            ~NotificationLog.message_body.startswith(f"[{DELIVERY_FAILED}] "),
        )
        .limit(1)
    )
    return existing is not None


def _send_owner_quick_links(
    db: Session,
    unit: PropertyUnit,
    billing_month: str,
    trigger_type: str,
    tenant_message: str,
) -> None:
    tenant_phone = unit.tenant_phone or unit.tenant_alt_phone
    if not tenant_phone:
        return
    owner = db.scalar(select(User).where(User.id == unit.owner_id))
    if not owner or not owner.email:
        return
    wa_url, sms_url = build_action_links(tenant_phone, tenant_message)
    if not wa_url or not sms_url:
        return

    trigger_titles = {
        TRIGGER_INITIAL: "Monthly Rent Reminder",
        TRIGGER_PRE_DUE: "Upcoming Rent Due Reminder",
        TRIGGER_OVERDUE: "Overdue Rent Follow-Up Notice",
    }
    title = trigger_titles.get(trigger_type, "Rent Reminder")
    month_label = format_billing_month(billing_month)
    owner_body = (
        f"Dear {owner.full_name},\n\n"
        f"An automated {title.lower()} has been triggered for {unit.property_name} · {unit.unit_name} ({month_label}).\n"
        f"Tenant: {unit.tenant_name} ({tenant_phone})\n\n"
        f"Quick Action Links:\n"
        f"• Send via WhatsApp: {wa_url}\n"
        f"• Send via SMS: {sms_url}\n\n"
        f"Message Content:\n{tenant_message}\n"
    )
    preview_html = "<br/>".join(html.escape(line) for line in tenant_message.splitlines())
    owner_html = f"""
    <div style="background-color: #f1f5f9; padding: 28px 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
      <div style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border-radius: 14px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 14px rgba(15, 23, 42, 0.05);">
        <div style="background-color: #0f172a; padding: 20px 26px;">
          <div style="display: inline-block; background-color: #fef3c7; color: #92400e; font-size: 11px; font-weight: 700; letter-spacing: 0.07em; text-transform: uppercase; padding: 4px 10px; border-radius: 999px; margin-bottom: 10px;">
            Owner Action Notice
          </div>
          <h1 style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff;">{html.escape(title)}</h1>
        </div>
        <div style="padding: 26px; color: #334155; font-size: 14px; line-height: 1.6;">
          <p style="margin: 0 0 12px; font-weight: 600; color: #0f172a;">Dear {html.escape(owner.full_name)},</p>
          <p style="margin: 0 0 18px;">
            An automated notice has been triggered for <strong>{html.escape(unit.property_name)} · {html.escape(unit.unit_name)}</strong> ({html.escape(month_label)}) for tenant <strong>{html.escape(unit.tenant_name or '')}</strong> ({html.escape(tenant_phone)}).
          </p>
          <div style="margin: 20px 0;">
            <a href="{html.escape(wa_url, quote=True)}" style="display: inline-block; background-color: #15803d; color: #ffffff; text-decoration: none; padding: 11px 18px; border-radius: 8px; font-weight: 600; font-size: 14px; margin-right: 10px;">Send via WhatsApp</a>
            <a href="{html.escape(sms_url, quote=True)}" style="display: inline-block; background-color: #1d4ed8; color: #ffffff; text-decoration: none; padding: 11px 18px; border-radius: 8px; font-weight: 600; font-size: 14px;">Send via SMS</a>
          </div>
          <p style="font-size: 12px; color: #64748b; margin: 0 0 16px;">Direct SMS URI: <a href="{html.escape(sms_url, quote=True)}" style="color: #1d4ed8;">{html.escape(sms_url)}</a></p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; font-size: 13px; color: #334155;">
            <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin-bottom: 8px;">Dispatched Message Preview</div>
            {preview_html}
          </div>
        </div>
      </div>
    </div>
    """
    try:
        send_email(
            owner.email,
            f"Action Required: {title} | {unit.property_name} · {unit.unit_name} ({month_label})",
            owner_body,
            html_body=owner_html,
        )
    except (OSError,RuntimeError, smtplib.SMTPException):
        logger.exception("Owner quick-link email failed for unit %s", unit.id)


def _record_and_send(
    db: Session,
    unit: PropertyUnit,
    billing_month: str,
    trigger_type: str,
    body: str,
    html_body: str,
    today: date,
    timezone_name: str,
) -> str | None:
    if _already_notified(db, unit, billing_month, trigger_type, today, timezone_name):
        return None
    if not unit.tenant_email and not (unit.tenant_phone or unit.tenant_alt_phone):
        logger.warning(
            "Reminder skipped for unit %s because tenant contact details are missing",
            unit.id,
        )
        return DELIVERY_SKIPPED

    month_label = format_billing_month(billing_month)
    subject_prefix = (
        "Overdue Rent Notice" if trigger_type == TRIGGER_OVERDUE else "Rent Payment Reminder"
    )
    if unit.tenant_email:
        try:
            sent = send_email(
                unit.tenant_email,
                f"{subject_prefix}: {unit.property_name} · {unit.unit_name} ({month_label})",
                body,
                html_body=html_body,
            )
        except (OSError,RuntimeError, smtplib.SMTPException):
            logger.exception(
                "Email reminder failed for unit %s, billing month %s",
                unit.id,
                billing_month,
            )
            delivery_status = DELIVERY_FAILED
        else:
            delivery_status = DELIVERY_SENT if sent else DELIVERY_PREVIEW
            if sent:
                _send_owner_quick_links(db, unit, billing_month, trigger_type, body)
    else:
        _send_owner_quick_links(db, unit, billing_month, trigger_type, body)
        delivery_status = DELIVERY_PREVIEW

    db.add(
        NotificationLog(
            owner_id=unit.owner_id,
            unit_id=unit.id,
            billing_month=billing_month,
            trigger_type=trigger_type,
            channel="Email",
            message_body=f"[{delivery_status}] {body}",
        )
    )
    return delivery_status


def send_payment_receipt(db: Session, unit: PropertyUnit, rent_log: RentLog) -> str | None:
    if not unit.tenant_email:
        return None

    month_label = format_billing_month(rent_log.billing_month)
    paid_str = format_inr(rent_log.amount_paid)
    paid_on = format_pretty_date(rent_log.paid_date or today_in_timezone())
    mode = rent_log.payment_mode or "Recorded Payment"
    tenant_name = unit.tenant_name or "Tenant"
    unit_label = f"{unit.property_name} · {unit.unit_name}"

    body = (
        f"Dear {tenant_name},\n\n"
        f"We confirm receipt of your rent payment for {unit_label}. "
        f"Please retain this email as your official payment acknowledgment.\n\n"
        f"Receipt Details:\n"
        f"• Billing Period: {month_label}\n"
        f"• Amount Received: {paid_str}\n"
        f"• Payment Date: {paid_on}\n"
        f"• Payment Mode: {mode}\n"
        f"• Status: Paid\n\n"
        f"Thank you for your prompt payment.\n\n"
        f"Best regards,"
    )
    rich_html = _render_branded_email(
        badge_text="Official Payment Receipt",
        accent_bg="#dcfce7",
        accent_text="#166534",
        headline=f"Rent Receipt · {month_label}",
        greeting=f"Dear {tenant_name},",
        intro=f"We confirm receipt of your rent payment for {unit_label}. Please retain this email as your official payment acknowledgment.",
        rows=[
            ("Property & Unit", unit_label),
            ("Billing Period", month_label),
            ("Amount Received", paid_str),
            ("Payment Date", paid_on),
            ("Payment Mode", mode),
            ("Status", "Paid ✓"),
        ],
        outro="Thank you for your prompt payment.",
    )
    try:
        sent = send_email(
            unit.tenant_email,
            f"Official Rent Receipt: {unit_label} ({month_label})",
            body,
            html_body=rich_html,
        )
    except (OSError,RuntimeError, smtplib.SMTPException):
        logger.exception("Payment receipt email failed for rent log %s", rent_log.id)
        delivery_status = DELIVERY_FAILED
    else:
        delivery_status = DELIVERY_SENT if sent else DELIVERY_PREVIEW

    db.add(
        NotificationLog(
            owner_id=unit.owner_id,
            unit_id=unit.id,
            billing_month=rent_log.billing_month,
            trigger_type=TRIGGER_RECEIPT,
            channel="Email",
            message_body=f"[{delivery_status}] {body}",
        )
    )
    return delivery_status


def _ensure_current_month_rent_log(
    db: Session,
    unit: PropertyUnit,
    billing_month: str,
) -> RentLog:
    existing = db.scalar(
        select(RentLog).where(
            RentLog.owner_id == unit.owner_id,
            RentLog.unit_id == unit.id,
            RentLog.billing_month == billing_month,
        )
    )
    if existing is not None:
        return existing

    year, month = (int(part) for part in billing_month.split("-"))
    values = {
        "owner_id": unit.owner_id,
        "unit_id": unit.id,
        "billing_month": billing_month,
        "due_date": due_date_for(year, month, unit.due_day),
        "amount_due": unit.monthly_rent,
        "amount_paid": Decimal("0"),
        "status": "Paid" if unit.monthly_rent == 0 else "Pending",
        "delay_days": 0,
    }
    dialect = db.get_bind().dialect.name
    if dialect == "postgresql":
        statement = postgresql_insert(RentLog).values(**values)
        db.execute(
            statement.on_conflict_do_nothing(
                index_elements=[RentLog.unit_id, RentLog.billing_month]
            )
        )
    elif dialect == "sqlite":
        statement = sqlite_insert(RentLog).values(**values)
        db.execute(
            statement.on_conflict_do_nothing(
                index_elements=[RentLog.unit_id, RentLog.billing_month]
            )
        )
    else:
        db.add(RentLog(**values))
        db.flush()

    rent_log = db.scalar(
        select(RentLog).where(
            RentLog.owner_id == unit.owner_id,
            RentLog.unit_id == unit.id,
            RentLog.billing_month == billing_month,
        )
    )
    if rent_log is None:
        raise RuntimeError(
            f"Could not ensure rent log for unit {unit.id} and month {billing_month}"
        )
    return rent_log


def run_reminder_check(
    db: Session,
    today: date | None = None,
    timezone_name: str = "Asia/Kolkata",
    owner_id: int | None = None,
) -> tuple[int, int, int, int, int]:
    local_today = today or today_in_timezone(timezone_name)
    query = select(PropertyUnit).where(
        PropertyUnit.status == "Occupied",
        PropertyUnit.tenant_name.is_not(None),
    )
    if owner_id is not None:
        query = query.where(PropertyUnit.owner_id == owner_id)
    units = db.scalars(query).all()
    reminders_sent = 0
    reminders_previewed = 0
    reminders_failed = 0
    reminders_skipped = 0

    for unit in units:
        rent_logs = db.scalars(
            select(RentLog).where(
                RentLog.owner_id == unit.owner_id,
                RentLog.unit_id == unit.id,
            )
        ).all()
        for rent_log in rent_logs:
            if rent_log.amount_due == 0 and rent_log.amount_paid == 0:
                rent_log.status = "Paid"
        logs_by_month = {rent_log.billing_month: rent_log for rent_log in rent_logs}
        current_billing_month = local_today.strftime("%Y-%m")
        if current_billing_month not in logs_by_month:
            rent_log = _ensure_current_month_rent_log(
                db,
                unit,
                current_billing_month,
            )
            logs_by_month[current_billing_month] = rent_log
            rent_logs.append(rent_log)
        if unit.reminder_paused:
            continue

        month_candidates = [(local_today.year, local_today.month)]
        if local_today.day == 1 or local_today.day >= 28:
            month_candidates.append(_next_month(local_today.year, local_today.month))
        candidate_months = {f"{year:04d}-{month:02d}" for year, month in month_candidates}

        for year, month in month_candidates:
            billing_month = f"{year:04d}-{month:02d}"
            rent_log = logs_by_month.get(billing_month)
            due_date = rent_log.due_date if rent_log else due_date_for(year, month, unit.due_day)
            if rent_log and rent_log.amount_paid >= rent_log.amount_due:
                continue

            trigger_types = []
            if local_today.day == 1 and (year, month) == (local_today.year, local_today.month):
                trigger_types.append(TRIGGER_INITIAL)
            if local_today == due_date - timedelta(days=1):
                trigger_types.append(TRIGGER_PRE_DUE)
            if (
                local_today > due_date
                and (local_today - due_date).days % 2 == 0
            ):
                trigger_types.append(TRIGGER_OVERDUE)

            amount_remaining = (
                rent_log.amount_due - rent_log.amount_paid
                if rent_log
                else unit.monthly_rent
            )
            body, rich_html = build_reminder_payload(
                tenant_name=unit.tenant_name,
                property_name=unit.property_name,
                unit_name=unit.unit_name,
                billing_month=billing_month,
                amount=amount_remaining,
                due_date=due_date,
                is_overdue=local_today > due_date,
            )
            for trigger_type in dict.fromkeys(trigger_types):
                outcome = _record_and_send(
                    db,
                    unit,
                    billing_month,
                    trigger_type,
                    body,
                    rich_html,
                    local_today,
                    timezone_name,
                )
                reminders_sent += int(outcome == DELIVERY_SENT)
                reminders_previewed += int(outcome == DELIVERY_PREVIEW)
                reminders_failed += int(outcome == DELIVERY_FAILED)
                reminders_skipped += int(outcome == DELIVERY_SKIPPED)

        for rent_log in rent_logs:
            if (
                rent_log.billing_month in candidate_months
                or rent_log.due_date >= local_today
                or rent_log.amount_paid >= rent_log.amount_due
                or (local_today - rent_log.due_date).days % 2 != 0
            ):
                continue
            body, rich_html = build_reminder_payload(
                tenant_name=unit.tenant_name,
                property_name=unit.property_name,
                unit_name=unit.unit_name,
                billing_month=rent_log.billing_month,
                amount=rent_log.amount_due - rent_log.amount_paid,
                due_date=rent_log.due_date,
                is_overdue=True,
            )
            outcome = _record_and_send(
                db,
                unit,
                rent_log.billing_month,
                TRIGGER_OVERDUE,
                body,
                rich_html,
                local_today,
                timezone_name,
            )
            reminders_sent += int(outcome == DELIVERY_SENT)
            reminders_previewed += int(outcome == DELIVERY_PREVIEW)
            reminders_failed += int(outcome == DELIVERY_FAILED)
            reminders_skipped += int(outcome == DELIVERY_SKIPPED)

    db.commit()
    return (
        len(units),
        reminders_sent,
        reminders_previewed,
        reminders_failed,
        reminders_skipped,
    )


def run_locked_reminder_check(
    timezone_name: str = "Asia/Kolkata",
    owner_id: int | None = None,
) -> tuple[int, int, int, int, int] | None:
    with engine.connect() as connection:
        acquired = connection.execute(
            text("SELECT pg_try_advisory_lock(:lock_id)"),
            {"lock_id": SCHEDULER_LOCK_ID},
        ).scalar_one()
        connection.commit()
        if not acquired:
            return None
        try:
            with Session(bind=connection, autoflush=False, expire_on_commit=False) as db:
                return run_reminder_check(
                    db,
                    timezone_name=timezone_name,
                    owner_id=owner_id,
                )
        finally:
            connection.execute(
                text("SELECT pg_advisory_unlock(:lock_id)"),
                {"lock_id": SCHEDULER_LOCK_ID},
            )
            connection.commit()


def scheduled_reminder_check(timezone_name: str = "Asia/Kolkata") -> None:
    result = run_locked_reminder_check(timezone_name=timezone_name)
    if result is None:
        logger.info("Reminder job skipped; another application worker holds the lock")