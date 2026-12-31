"""Business logic for Office Staff biometric Excel attendance, Labour Hajeri, and Salary calculations."""

from __future__ import annotations

import calendar
import io
import re
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from typing import Any

import openpyxl
import xlrd


STANDARD_DAILY_HOURS = 8.0
STANDARD_MONTH_DAYS = 26

_COL_ALIASES: dict[str, set[str]] = {
    "emp_code": {
        "emp code", "empcode", "employee code", "emp id", "empid",
        "employee id", "id", "code", "card no", "enroll no", "badge no",
    },
    "employee_name": {
        "name", "emp name", "empname", "employee name", "staff name", "full name",
    },
    "date": {
        "date", "att date", "att. date", "attendance date", "punch date", "work date",
    },
    "in_time": {
        "in time", "intime", "in", "first in", "check in", "punch in", "time in", "in-time",
    },
    "out_time": {
        "out time", "outtime", "out", "last out", "check out", "punch out", "time out", "out-time",
    },
}


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        if val is None or val == "":
            return default
        return float(val)
    except (TypeError, ValueError):
        return default


def _norm_header(val: Any) -> str:
    return re.sub(r"\s+", " ", str(val or "").strip().lower().replace("_", " "))


def _parse_excel_date(val: Any, datemode: int = 0) -> str | None:
    if val is None or str(val).strip() == "":
        return None
    if isinstance(val, datetime):
        return val.date().isoformat()
    if isinstance(val, date):
        return val.isoformat()
    if isinstance(val, (int, float)) and val > 20000:
        try:
            dt = xlrd.xldate_as_datetime(float(val), datemode)
            return dt.date().isoformat()
        except Exception:
            pass
    text = str(val).strip()
    for fmt in (
        "%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d",
        "%d-%b-%Y", "%d %b %Y", "%m/%d/%Y", "%d.%m.%Y",
    ):
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def _parse_excel_time(val: Any) -> str | None:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.strftime("%H:%M")
    if isinstance(val, time):
        return val.strftime("%H:%M")
    if isinstance(val, (int, float)):
        frac = float(val) % 1.0
        total_mins = int(round(frac * 24 * 60))
        if total_mins >= 24 * 60:
            total_mins = 24 * 60 - 1
        return f"{total_mins // 60:02d}:{total_mins % 60:02d}"

    text = str(val).strip()
    if not text or text in {"-", "--", "--:--", "00:00", "A", "WO", "H", "NA"}:
        return None

    # Handle TeamOffice formats like "09:12:00", "09:12 AM", "9:05"
    for fmt in ("%H:%M:%S", "%H:%M", "%I:%M:%S %p", "%I:%M %p"):
        try:
            return datetime.strptime(text.upper(), fmt).strftime("%H:%M")
        except ValueError:
            continue

    m = re.search(r"(\d{1,2}):(\d{2})", text)
    if m:
        hh, mm = int(m.group(1)), int(m.group(2))
        if 0 <= hh <= 23 and 0 <= mm <= 59:
            return f"{hh:02d}:{mm:02d}"
    return None


def calculate_attendance_metrics(
    in_time: str,
    out_time: str,
    *,
    shift_start_time: str = "09:00",
    standard_hours: float = STANDARD_DAILY_HOURS,
    status_override: str | None = None,
) -> dict[str, Any]:
    """Compute worked hours, late arrival minutes, short hours, and overtime."""
    if status_override == "absent":
        return {
            "worked_hours": 0.0,
            "eligible_hours": 0.0,
            "late_minutes": 0,
            "short_hours": round(standard_hours, 2),
            "overtime_hours": 0.0,
            "status": "absent",
        }

    in_dt = datetime.strptime(in_time, "%H:%M")
    out_dt = datetime.strptime(out_time, "%H:%M")
    if out_dt < in_dt:
        out_dt += timedelta(days=1)

    worked_hours = round((out_dt - in_dt).total_seconds() / 3600.0, 2)
    shift_dt = datetime.strptime(shift_start_time or "09:00", "%H:%M")
    late_minutes = max(0, int((in_dt - shift_dt).total_seconds() // 60))
    short_hours = round(max(0.0, standard_hours - worked_hours), 2)
    overtime_hours = round(max(0.0, worked_hours - standard_hours), 2)

    if status_override in {"present", "half_day", "corrected"}:
        computed_status = status_override
    elif worked_hours <= 0:
        computed_status = "absent"
    elif worked_hours < (standard_hours / 2.0):
        computed_status = "half_day"
    else:
        computed_status = "present"

    return {
        "worked_hours": worked_hours,
        "eligible_hours": worked_hours,
        "late_minutes": late_minutes,
        "short_hours": short_hours,
        "overtime_hours": overtime_hours,
        "status": computed_status,
    }


def _read_excel_rows(file_bytes: bytes, filename: str) -> tuple[list[list[Any]], int]:
    ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    if ext == "xlsx":
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True, read_only=True)
        ws = wb.active
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
        wb.close()
        return rows, 0
    if ext == "xls":
        book = xlrd.open_workbook(file_contents=file_bytes)
        sheet = book.sheet_by_index(0)
        rows = [sheet.row_values(r) for r in range(sheet.nrows)]
        return rows, book.datemode
    raise ValueError("Unsupported file format. Please upload a .xlsx or .xls Excel file.")


def parse_teamoffice_excel(
    file_bytes: bytes,
    filename: str,
    employees: list[dict[str, str]],
    existing_attendance: list[dict[str, str]],
) -> dict[str, Any]:
    """Parse TeamOffice biometric Excel export and return a safe preview before committing."""
    raw_rows, datemode = _read_excel_rows(file_bytes, filename)
    if not raw_rows:
        raise ValueError("The uploaded Excel file is empty.")

    # Locate the header row within the first 30 rows.
    header_idx: int | None = None
    col_map: dict[str, int] = {}
    for idx, row in enumerate(raw_rows[:30]):
        found: dict[str, int] = {}
        for col_i, cell in enumerate(row):
            norm = _norm_header(cell)
            if not norm:
                continue
            for field, aliases in _COL_ALIASES.items():
                if field not in found and norm in aliases:
                    found[field] = col_i
        if "date" in found and ("in_time" in found or "out_time" in found) and (
            "emp_code" in found or "employee_name" in found
        ):
            header_idx = idx
            col_map = found
            break

    if header_idx is None:
        raise ValueError(
            "Could not detect TeamOffice attendance columns. Expected columns like "
            "'Emp Code', 'Employee Name', 'Date', 'In Time', 'Out Time'."
        )

    office_emps = [e for e in employees if e.get("category") == "office_staff"]
    by_code = {e.get("emp_code", "").strip().lower(): e for e in office_emps if e.get("emp_code")}
    by_name = {
        re.sub(r"\s+", " ", e.get("full_name", "").strip().lower()): e
        for e in office_emps
        if e.get("full_name")
    }

    existing_keys = {
        (row.get("employee_id", ""), row.get("date", ""))
        for row in existing_attendance
    }
    seen_in_file: set[tuple[str, str]] = set()

    preview_rows: list[dict[str, Any]] = []
    valid_count = 0
    duplicate_count = 0
    invalid_count = 0

    for row_num, row in enumerate(raw_rows[header_idx + 1 :], start=header_idx + 2):
        if not any(cell is not None and str(cell).strip() != "" for cell in row):
            continue

        def _cell(key: str) -> Any:
            idx = col_map.get(key)
            return row[idx] if idx is not None and idx < len(row) else None

        raw_code = str(_cell("emp_code") or "").strip()
        if raw_code.endswith(".0") and raw_code[:-2].isdigit():
            raw_code = raw_code[:-2]
        raw_name = str(_cell("employee_name") or "").strip()
        parsed_date = _parse_excel_date(_cell("date"), datemode)
        parsed_in = _parse_excel_time(_cell("in_time"))
        parsed_out = _parse_excel_time(_cell("out_time"))

        emp = by_code.get(raw_code.lower()) if raw_code else None
        if not emp and raw_name:
            emp = by_name.get(re.sub(r"\s+", " ", raw_name.lower()))

        issues: list[str] = []
        if not emp:
            issues.append("Unregistered Office Staff employee")
        if not parsed_date:
            issues.append("Invalid or missing Date")
        if not parsed_in or not parsed_out:
            issues.append("Missing IN or OUT time")

        if issues:
            invalid_count += 1
            preview_rows.append({
                "row_number": row_num,
                "row_status": "invalid",
                "reason": "; ".join(issues),
                "employee_id": emp["id"] if emp else "",
                "emp_code": raw_code or (emp["emp_code"] if emp else ""),
                "employee_name": raw_name or (emp["full_name"] if emp else ""),
                "date": parsed_date or str(_cell("date") or ""),
                "in_time": parsed_in or str(_cell("in_time") or ""),
                "out_time": parsed_out or str(_cell("out_time") or ""),
                "worked_hours": 0.0,
                "eligible_hours": 0.0,
                "late_minutes": 0,
                "short_hours": 0.0,
                "overtime_hours": 0.0,
                "status": "absent",
            })
            continue

        assert emp is not None and parsed_date is not None and parsed_in is not None and parsed_out is not None
        key = (emp["id"], parsed_date)
        if key in existing_keys:
            duplicate_count += 1
            row_status = "duplicate"
            reason = "Attendance already exists for this employee and date"
        elif key in seen_in_file:
            duplicate_count += 1
            row_status = "duplicate"
            reason = "Duplicate row inside the same Excel file"
        else:
            seen_in_file.add(key)
            valid_count += 1
            row_status = "valid"
            reason = "Ready to import"

        metrics = calculate_attendance_metrics(
            parsed_in,
            parsed_out,
            shift_start_time=emp.get("shift_start_time") or "09:00",
            standard_hours=_safe_float(emp.get("standard_hours"), STANDARD_DAILY_HOURS),
        )

        preview_rows.append({
            "row_number": row_num,
            "row_status": row_status,
            "reason": reason,
            "employee_id": emp["id"],
            "emp_code": emp["emp_code"],
            "employee_name": emp["full_name"],
            "date": parsed_date,
            "in_time": parsed_in,
            "out_time": parsed_out,
            **metrics,
        })

    return {
        "filename": filename,
        "file_type": filename.lower().rsplit(".", 1)[-1],
        "total_rows": len(preview_rows),
        "valid_rows": valid_count,
        "duplicate_rows": duplicate_count,
        "invalid_rows": invalid_count,
        "rows": preview_rows,
    }


def build_office_salary_statement(
    employees: list[dict[str, str]],
    attendance_rows: list[dict[str, str]],
    payment_rows: list[dict[str, str]],
    month: str,
    search: str | None = None,
) -> dict[str, Any]:
    """Calculate monthly salary statements for Office Staff based on actual eligible working hours."""
    office_emps = [e for e in employees if e.get("category") == "office_staff"]
    search_lower = search.strip().lower() if search and search.strip() else None

    att_by_emp: dict[str, list[dict[str, str]]] = defaultdict(list)
    for row in attendance_rows:
        if row.get("date", "").startswith(month):
            att_by_emp[row.get("employee_id", "")].append(row)

    paid_by_emp: dict[str, float] = defaultdict(float)
    for pay in payment_rows:
        if pay.get("month") == month:
            paid_by_emp[pay.get("employee_id", "")] += _safe_float(pay.get("amount_inr"))

    items: list[dict[str, Any]] = []
    for emp in office_emps:
        if search_lower:
            haystack = f"{emp.get('emp_code', '')} {emp.get('full_name', '')} {emp.get('designation', '')}".lower()
            if search_lower not in haystack:
                continue

        emp_id = emp["id"]
        monthly_salary = _safe_float(emp.get("monthly_salary_inr"))
        std_daily_hrs = _safe_float(emp.get("standard_hours"), STANDARD_DAILY_HOURS)
        std_month_hrs = round(STANDARD_MONTH_DAYS * std_daily_hrs, 2)
        hourly_rate = round(monthly_salary / std_month_hrs, 2) if std_month_hrs > 0 else 0.0

        records = att_by_emp.get(emp_id, [])
        present_days = 0
        half_days = 0
        absent_days = 0
        late_count = 0
        total_late_mins = 0
        total_worked_hrs = 0.0
        regular_eligible_hrs = 0.0
        total_short_hrs = 0.0
        total_ot_hrs = 0.0

        for rec in records:
            st = rec.get("status", "present")
            if st == "absent":
                absent_days += 1
            elif st == "half_day":
                half_days += 1
            else:
                present_days += 1

            worked = _safe_float(rec.get("worked_hours"))
            eligible = _safe_float(rec.get("eligible_hours"), worked)
            late_m = int(_safe_float(rec.get("late_minutes")))
            short_h = _safe_float(rec.get("short_hours"))
            ot_h = _safe_float(rec.get("overtime_hours"))

            if late_m > 0:
                late_count += 1
            total_late_mins += late_m
            total_worked_hrs += worked
            regular_eligible_hrs += min(eligible, std_daily_hrs)
            total_short_hrs += short_h
            total_ot_hrs += ot_h

        regular_eligible_hrs = round(regular_eligible_hrs, 2)
        total_ot_hrs = round(total_ot_hrs, 2)
        base_payable = round(regular_eligible_hrs * hourly_rate, 2)
        overtime_payable = round(total_ot_hrs * hourly_rate, 2)
        total_payable = round(base_payable + overtime_payable, 2)
        paid = round(paid_by_emp.get(emp_id, 0.0), 2)
        pending = round(max(0.0, total_payable - paid), 2)

        items.append({
            "employee_id": emp_id,
            "emp_code": emp.get("emp_code", ""),
            "employee_name": emp.get("full_name", ""),
            "designation": emp.get("designation", ""),
            "mobile_no": emp.get("mobile_no", ""),
            "month": month,
            "configured_monthly_salary_inr": round(monthly_salary, 2),
            "standard_daily_hours": std_daily_hrs,
            "standard_month_hours": std_month_hrs,
            "hourly_rate_inr": hourly_rate,
            "present_days": present_days,
            "half_days": half_days,
            "absent_days": absent_days,
            "late_arrivals_count": late_count,
            "total_late_minutes": total_late_mins,
            "total_worked_hours": round(total_worked_hrs, 2),
            "regular_eligible_hours": regular_eligible_hrs,
            "short_hours": round(total_short_hrs, 2),
            "overtime_hours": total_ot_hrs,
            "base_payable_inr": base_payable,
            "overtime_payable_inr": overtime_payable,
            "total_payable_inr": total_payable,
            "total_paid_inr": paid,
            "pending_inr": pending,
        })

    items.sort(key=lambda x: x["employee_name"].lower())
    return {
        "month": month,
        "formula": f"Hourly Rate = Monthly Salary / ({STANDARD_MONTH_DAYS} days x {int(STANDARD_DAILY_HOURS)} hrs); Payable = (Regular Eligible Hours + Overtime Hours) x Hourly Rate",
        "totals": {
            "employees": len(items),
            "total_payable_inr": round(sum(i["total_payable_inr"] for i in items), 2),
            "total_paid_inr": round(sum(i["total_paid_inr"] for i in items), 2),
            "total_pending_inr": round(sum(i["pending_inr"] for i in items), 2),
            "total_worked_hours": round(sum(i["total_worked_hours"] for i in items), 2),
            "total_overtime_hours": round(sum(i["overtime_hours"] for i in items), 2),
        },
        "items": items,
    }


def build_labour_summary(
    employees: list[dict[str, str]],
    hajeri_rows: list[dict[str, str]],
    payment_rows: list[dict[str, str]],
    *,
    month: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    search: str | None = None,
) -> dict[str, Any]:
    """Build labour-wise working days, earned wages, paid amounts, and pending balance."""
    search_lower = search.strip().lower() if search and search.strip() else None

    def _in_range(dt: str) -> bool:
        if month and not dt.startswith(month):
            return False
        if date_from and dt < date_from:
            return False
        if date_to and dt > date_to:
            return False
        return True

    labour_map: dict[str, dict[str, Any]] = {}
    for emp in employees:
        if emp.get("category") != "labour":
            continue
        labour_map[emp["id"]] = {
            "employee_id": emp["id"],
            "labour_name": emp.get("full_name", ""),
            "mobile_no": emp.get("mobile_no", ""),
            "default_daily_wage_inr": _safe_float(emp.get("daily_wage_inr")),
            "full_days": 0,
            "half_days": 0,
            "absent_days": 0,
            "total_working_days": 0.0,
            "total_earned_inr": 0.0,
            "total_paid_inr": 0.0,
            "pending_inr": 0.0,
            "last_work_date": "",
            "last_work_performed": "",
        }

    for row in hajeri_rows:
        dt = row.get("date", "")
        if not _in_range(dt):
            continue
        emp_id = row.get("employee_id") or f"unlinked:{row.get('labour_name', '').lower()}:{row.get('mobile_no', '')}"
        entry = labour_map.setdefault(
            emp_id,
            {
                "employee_id": emp_id,
                "labour_name": row.get("labour_name", ""),
                "mobile_no": row.get("mobile_no", ""),
                "default_daily_wage_inr": _safe_float(row.get("daily_wage_inr")),
                "full_days": 0,
                "half_days": 0,
                "absent_days": 0,
                "total_working_days": 0.0,
                "total_earned_inr": 0.0,
                "total_paid_inr": 0.0,
                "pending_inr": 0.0,
                "last_work_date": "",
                "last_work_performed": "",
            },
        )
        att = row.get("attendance_type", "full_day")
        if att == "full_day":
            entry["full_days"] += 1
            entry["total_working_days"] += 1.0
        elif att == "half_day":
            entry["half_days"] += 1
            entry["total_working_days"] += 0.5
        else:
            entry["absent_days"] += 1

        entry["total_earned_inr"] += _safe_float(row.get("earned_wage_inr"))
        entry["total_paid_inr"] += _safe_float(row.get("amount_paid_inr"))
        if dt >= entry["last_work_date"]:
            entry["last_work_date"] = dt
            entry["last_work_performed"] = row.get("work_performed", "")

    for pay in payment_rows:
        dt = pay.get("payment_date", "")
        if not _in_range(dt):
            continue
        emp_id = pay.get("employee_id", "")
        if emp_id in labour_map:
            labour_map[emp_id]["total_paid_inr"] += _safe_float(pay.get("amount_inr"))

    items: list[dict[str, Any]] = []
    for item in labour_map.values():
        if search_lower:
            haystack = f"{item['labour_name']} {item['mobile_no']} {item['last_work_performed']}".lower()
            if search_lower not in haystack:
                continue
        item["total_working_days"] = round(item["total_working_days"], 2)
        item["total_earned_inr"] = round(item["total_earned_inr"], 2)
        item["total_paid_inr"] = round(item["total_paid_inr"], 2)
        item["pending_inr"] = round(item["total_earned_inr"] - item["total_paid_inr"], 2)
        items.append(item)

    items.sort(key=lambda x: x["labour_name"].lower())
    return {
        "totals": {
            "labourers": len(items),
            "total_working_days": round(sum(i["total_working_days"] for i in items), 2),
            "total_earned_inr": round(sum(i["total_earned_inr"] for i in items), 2),
            "total_paid_inr": round(sum(i["total_paid_inr"] for i in items), 2),
            "total_pending_inr": round(sum(i["pending_inr"] for i in items), 2),
        },
        "items": items,
    }


def build_salary_dashboard(
    employees: list[dict[str, str]],
    office_attendance: list[dict[str, str]],
    office_payments: list[dict[str, str]],
    labour_hajeri: list[dict[str, str]],
    labour_payments: list[dict[str, str]],
    month: str,
) -> dict[str, Any]:
    """Compute top-level Salary Dashboard KPIs and daily/monthly breakdown."""
    office_emps = [e for e in employees if e.get("category") == "office_staff" and e.get("is_active", "true") != "false"]
    labour_emps = [e for e in employees if e.get("category") == "labour" and e.get("is_active", "true") != "false"]

    office_stmt = build_office_salary_statement(employees, office_attendance, office_payments, month)
    labour_stmt = build_labour_summary(employees, labour_hajeri, labour_payments, month=month)

    office_payable = office_stmt["totals"]["total_payable_inr"]
    office_paid = office_stmt["totals"]["total_paid_inr"]
    office_pending = office_stmt["totals"]["total_pending_inr"]

    labour_earned = labour_stmt["totals"]["total_earned_inr"]
    labour_paid = labour_stmt["totals"]["total_paid_inr"]
    labour_pending = labour_stmt["totals"]["total_pending_inr"]

    # Daily labour wage & payment trend for the selected month
    daily_trend: dict[str, dict[str, Any]] = {}
    for row in labour_hajeri:
        dt = row.get("date", "")
        if not dt.startswith(month):
            continue
        bucket = daily_trend.setdefault(dt, {"date": dt, "labour_earned": 0.0, "labour_paid": 0.0})
        bucket["labour_earned"] += _safe_float(row.get("earned_wage_inr"))
        bucket["labour_paid"] += _safe_float(row.get("amount_paid_inr"))
    for pay in labour_payments:
        dt = pay.get("payment_date", "")
        if not dt.startswith(month):
            continue
        bucket = daily_trend.setdefault(dt, {"date": dt, "labour_earned": 0.0, "labour_paid": 0.0})
        bucket["labour_paid"] += _safe_float(pay.get("amount_inr"))

    trend_series = [
        {
            "date": k,
            "labour_earned": round(v["labour_earned"], 2),
            "labour_paid": round(v["labour_paid"], 2),
        }
        for k, v in sorted(daily_trend.items())
    ]

    # Office Staff attendance breakdown for Donut Chart
    att_present = sum(i["present_days"] for i in office_stmt["items"])
    att_half = sum(i["half_days"] for i in office_stmt["items"])
    att_absent = sum(i["absent_days"] for i in office_stmt["items"])
    att_late = sum(i["late_arrivals_count"] for i in office_stmt["items"])
    att_overtime_days = sum(
        1 for r in office_attendance
        if r.get("date", "").startswith(month) and _safe_float(r.get("overtime_hours")) > 0
    )

    # Employee-wise 8-hour working progress & salary comparison
    employee_working_hours = []
    office_salary_comparison = []
    for i in office_stmt["items"]:
        active_days = max(1, i["present_days"] + i["half_days"]) if (i["present_days"] + i["half_days"]) > 0 else 0
        avg_daily = round(i["total_worked_hours"] / active_days, 2) if active_days > 0 else 0.0
        employee_working_hours.append({
            "employee_id": i["employee_id"],
            "emp_code": i["emp_code"],
            "employee_name": i["employee_name"],
            "avg_daily_hours": avg_daily,
            "standard_hours": i["standard_daily_hours"],
            "total_worked_hours": i["total_worked_hours"],
            "overtime_hours": i["overtime_hours"],
            "short_hours": i["short_hours"],
            "active_days": active_days,
        })
        office_salary_comparison.append({
            "employee_id": i["employee_id"],
            "employee_name": i["employee_name"],
            "payable_inr": i["total_payable_inr"],
            "paid_inr": i["total_paid_inr"],
            "pending_inr": i["pending_inr"],
        })

    # Labour stacked payment overview
    labour_payment_stacked = [
        {
            "employee_id": i["employee_id"],
            "labour_name": i["labour_name"],
            "earned_inr": i["total_earned_inr"],
            "paid_inr": i["total_paid_inr"],
            "pending_inr": max(0.0, i["pending_inr"]),
            "working_days": i["total_working_days"],
        }
        for i in labour_stmt["items"]
    ]

    # Graphical Attendance Calendar for the selected month
    attendance_calendar: list[dict[str, Any]] = []
    try:
        year_num, month_num = map(int, month.split("-"))
        days_in_month = calendar.monthrange(year_num, month_num)[1]
    except Exception:
        year_num, month_num, days_in_month = 2026, 12, 31

    office_by_day: dict[str, list[dict[str, str]]] = defaultdict(list)
    for r in office_attendance:
        dt = r.get("date", "")
        if dt.startswith(month):
            office_by_day[dt].append(r)

    labour_by_day: dict[str, list[dict[str, str]]] = defaultdict(list)
    for r in labour_hajeri:
        dt = r.get("date", "")
        if dt.startswith(month):
            labour_by_day[dt].append(r)

    for day in range(1, days_in_month + 1):
        dt_str = f"{year_num:04d}-{month_num:02d}-{day:02d}"
        o_rows = office_by_day.get(dt_str, [])
        l_rows = labour_by_day.get(dt_str, [])
        attendance_calendar.append({
            "date": dt_str,
            "day": day,
            "office_present": sum(1 for r in o_rows if r.get("status") in {"present", "corrected"}),
            "office_half": sum(1 for r in o_rows if r.get("status") == "half_day"),
            "office_absent": sum(1 for r in o_rows if r.get("status") == "absent"),
            "office_overtime": sum(1 for r in o_rows if _safe_float(r.get("overtime_hours")) > 0),
            "labour_full": sum(1 for r in l_rows if r.get("attendance_type") == "full_day"),
            "labour_half": sum(1 for r in l_rows if r.get("attendance_type") == "half_day"),
            "labour_absent": sum(1 for r in l_rows if r.get("attendance_type") == "absent"),
        })

    # 6-month trend for Office Staff Salary vs Labour Wages
    monthly_trends: list[dict[str, Any]] = []
    for offset in range(5, -1, -1):
        m_total = (year_num * 12 + (month_num - 1)) - offset
        ty, tm = divmod(m_total, 12)
        tm += 1
        m_str = f"{ty:04d}-{tm:02d}"
        m_office = build_office_salary_statement(employees, office_attendance, office_payments, m_str)
        m_labour = build_labour_summary(employees, labour_hajeri, labour_payments, month=m_str)
        monthly_trends.append({
            "month": m_str,
            "label": datetime(ty, tm, 1).strftime("%b %y"),
            "office_payable_inr": m_office["totals"]["total_payable_inr"],
            "labour_wages_inr": m_labour["totals"]["total_earned_inr"],
            "total_paid_inr": round(
                m_office["totals"]["total_paid_inr"] + m_labour["totals"]["total_paid_inr"], 2
            ),
        })

    return {
        "month": month,
        "kpis": {
            "total_office_staff": len(office_emps),
            "total_labourers": len(labour_emps),
            "total_monthly_salary_inr": office_payable,
            "total_labour_wages_inr": labour_earned,
            "total_paid_amount_inr": round(office_paid + labour_paid, 2),
            "total_pending_payments_inr": round(office_pending + labour_pending, 2),
        },
        "office_summary": office_stmt["totals"],
        "labour_summary": labour_stmt["totals"],
        "daily_labour_trend": trend_series,
        "office_attendance_breakdown": {
            "present_days": att_present,
            "half_days": att_half,
            "absent_days": att_absent,
            "late_days": att_late,
            "overtime_days": att_overtime_days,
        },
        "employee_working_hours": employee_working_hours,
        "office_salary_comparison": office_salary_comparison,
        "labour_payment_stacked": labour_payment_stacked,
        "attendance_calendar": attendance_calendar,
        "monthly_trends": monthly_trends,
    }
