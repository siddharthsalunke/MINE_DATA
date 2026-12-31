"""Salary Management API routes for Office Staff (Biometric Excel) and Labour (Daily Hajeri)."""

from __future__ import annotations

import csv
import io
import re
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import Response

from app.core.csv_store import default_store
from app.core.deps import get_current_user
from app.routers.crud_helpers import audited_delete, audited_insert, audited_update
from app.schemas.salary import (
    LabourHajeriPayload,
    LabourPaymentPayload,
    OfficeAttendanceImportCommitPayload,
    OfficeAttendanceUpdatePayload,
    OfficeSalaryPaymentPayload,
    SalaryEmployeePayload,
)
from app.services.salary import (
    STANDARD_DAILY_HOURS,
    build_labour_summary,
    build_office_salary_statement,
    build_salary_dashboard,
    calculate_attendance_metrics,
    parse_teamoffice_excel,
)


router = APIRouter(
    prefix="/api/salary",
    tags=["Salary Management"],
    dependencies=[Depends(get_current_user)],
)


def _current_month() -> str:
    return datetime.now().strftime("%Y-%m")


def _csv_response(filename: str, headers: list[str], rows: list[list[Any]]) -> Response:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    writer.writerows(rows)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        return float(val) if val not in (None, "") else default
    except (TypeError, ValueError):
        return default


# ---- Dashboard ----
@router.get("/dashboard")
def get_salary_dashboard(month: str | None = Query(default=None)) -> dict[str, Any]:
    target_month = (month or _current_month()).strip()
    return build_salary_dashboard(
        employees=default_store.list_rows("salary_employees"),
        office_attendance=default_store.list_rows("office_attendance"),
        office_payments=default_store.list_rows("office_salary_payments"),
        labour_hajeri=default_store.list_rows("labour_hajeri"),
        labour_payments=default_store.list_rows("labour_payments"),
        month=target_month,
    )


# ---- Employees (Office Staff & Labourers) ----
@router.get("/employees")
def list_salary_employees(
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    active_only: bool = Query(default=False),
) -> list[dict[str, str]]:
    rows = default_store.list_rows("salary_employees")
    search_lower = search.strip().lower() if search and search.strip() else None
    result: list[dict[str, str]] = []
    for row in rows:
        if category and row.get("category") != category:
            continue
        if active_only and row.get("is_active", "true").lower() != "true":
            continue
        if search_lower:
            haystack = f"{row.get('emp_code', '')} {row.get('full_name', '')} {row.get('mobile_no', '')} {row.get('designation', '')}".lower()
            if search_lower not in haystack:
                continue
        result.append(row)
    result.sort(key=lambda r: (r.get("category", ""), r.get("full_name", "").lower()))
    return result


@router.post("/employees", status_code=status.HTTP_201_CREATED)
def create_salary_employee(
    payload: SalaryEmployeePayload,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    existing = default_store.list_rows("salary_employees")
    code_lower = payload.emp_code.strip().lower()
    for row in existing:
        if row.get("emp_code", "").strip().lower() == code_lower and row.get("category") == payload.category:
            raise HTTPException(
                status_code=409,
                detail=f"Employee code '{payload.emp_code}' already exists in {payload.category}.",
            )
        if (
            payload.category == "labour"
            and payload.mobile_no
            and row.get("category") == "labour"
            and row.get("mobile_no", "").strip() == payload.mobile_no.strip()
            and row.get("full_name", "").strip().lower() == payload.full_name.strip().lower()
        ):
            raise HTTPException(
                status_code=409,
                detail=f"Labourer '{payload.full_name}' ({payload.mobile_no}) is already registered.",
            )
    return audited_insert("salary_employees", payload.model_dump(), current_user, request)


@router.put("/employees/{record_id}")
def update_salary_employee(
    record_id: str,
    request: Request,
    updates: dict[str, Any] = Body(...),
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    existing = default_store.get_row("salary_employees", record_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Employee not found")
    merged = {**existing, **updates}
    validated = SalaryEmployeePayload.model_validate(merged).model_dump()
    return audited_update("salary_employees", record_id, existing, validated, current_user, request)


@router.delete("/employees/{record_id}")
def delete_salary_employee(
    record_id: str,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    return audited_delete("salary_employees", record_id, current_user, request)


# ---- Office Staff: Biometric Excel Preview & Import ----
@router.post("/office-attendance/preview")
async def preview_office_attendance_excel(
    file: UploadFile = File(...),
) -> dict[str, Any]:
    filename = file.filename or "attendance.xlsx"
    if not filename.lower().endswith((".xlsx", ".xls")):
        raise HTTPException(
            status_code=400,
            detail="Only Excel files (.xlsx or .xls) are supported for biometric attendance import.",
        )
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded Excel file is empty.")
    try:
        return parse_teamoffice_excel(
            file_bytes=content,
            filename=filename,
            employees=default_store.list_rows("salary_employees"),
            existing_attendance=default_store.list_rows("office_attendance"),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/office-attendance/import", status_code=status.HTTP_201_CREATED)
def commit_office_attendance_import(
    payload: OfficeAttendanceImportCommitPayload,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, Any]:
    existing_att = default_store.list_rows("office_attendance")
    existing_keys = {(r.get("employee_id", ""), r.get("date", "")) for r in existing_att}

    batch_record = audited_insert(
        "excel_import_history",
        {
            "filename": payload.filename,
            "file_type": payload.file_type,
            "import_date": datetime.now().date().isoformat(),
            "month_filter": payload.month_filter,
            "total_rows": payload.total_rows,
            "matched_rows": len(payload.rows),
            "imported_rows": 0,
            "duplicate_rows": payload.duplicate_rows,
            "invalid_rows": payload.invalid_rows,
            "status": "completed",
            "notes": payload.notes,
        },
        current_user,
        request,
    )
    batch_id = batch_record["id"]

    imported_count = 0
    skipped_duplicates = 0
    for row in payload.rows:
        key = (row.employee_id, row.date)
        if key in existing_keys:
            skipped_duplicates += 1
            continue
        existing_keys.add(key)
        data = {
            **row.model_dump(),
            "import_batch_id": batch_id,
            "is_corrected": "false",
            "correction_note": "",
        }
        audited_insert("office_attendance", data, current_user, request)
        imported_count += 1

    final_dup = payload.duplicate_rows + skipped_duplicates
    batch_status = "partial" if (final_dup > 0 or payload.invalid_rows > 0) and imported_count > 0 else "completed"
    updated_batch = audited_update(
        "excel_import_history",
        batch_id,
        batch_record,
        {
            **batch_record,
            "imported_rows": imported_count,
            "duplicate_rows": final_dup,
            "status": batch_status,
        },
        current_user,
        request,
    )
    return {
        "batch": updated_batch,
        "imported_rows": imported_count,
        "skipped_duplicates": skipped_duplicates,
    }


@router.get("/import-history")
def list_excel_import_history() -> list[dict[str, str]]:
    rows = default_store.list_rows("excel_import_history")
    rows.sort(key=lambda r: (r.get("created_at", ""), r.get("id", "")), reverse=True)
    return rows


# ---- Office Staff: Attendance Records & Authorized Corrections ----
@router.get("/office-attendance")
def list_office_attendance(
    month: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    employee_id: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> list[dict[str, str]]:
    rows = default_store.list_rows("office_attendance")
    search_lower = search.strip().lower() if search and search.strip() else None
    result: list[dict[str, str]] = []
    for row in rows:
        dt = row.get("date", "")
        if month and not dt.startswith(month):
            continue
        if date_from and dt < date_from:
            continue
        if date_to and dt > date_to:
            continue
        if employee_id and row.get("employee_id") != employee_id:
            continue
        if search_lower:
            haystack = f"{row.get('emp_code', '')} {row.get('employee_name', '')} {row.get('status', '')}".lower()
            if search_lower not in haystack:
                continue
        result.append(row)
    result.sort(key=lambda r: (r.get("date", ""), r.get("employee_name", "").lower()), reverse=True)
    return result


@router.put("/office-attendance/{record_id}")
def correct_office_attendance(
    record_id: str,
    payload: OfficeAttendanceUpdatePayload,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    existing = default_store.get_row("office_attendance", record_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    emp = default_store.get_row("salary_employees", existing.get("employee_id", ""))
    metrics = calculate_attendance_metrics(
        payload.in_time,
        payload.out_time,
        shift_start_time=(emp.get("shift_start_time") if emp else None) or "09:00",
        standard_hours=_safe_float(emp.get("standard_hours") if emp else None, STANDARD_DAILY_HOURS),
        status_override=payload.status,
    )
    updated_data = {
        **existing,
        "in_time": payload.in_time,
        "out_time": payload.out_time,
        **metrics,
        "is_corrected": "true",
        "correction_note": payload.correction_note.strip(),
        "remarks": payload.remarks.strip(),
    }
    return audited_update("office_attendance", record_id, existing, updated_data, current_user, request)


@router.delete("/office-attendance/{record_id}")
def delete_office_attendance(
    record_id: str,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    return audited_delete("office_attendance", record_id, current_user, request)


@router.get("/office-attendance/export")
def export_office_attendance(
    month: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> Response:
    rows = list_office_attendance(month=month, date_from=date_from, date_to=date_to, search=search)
    headers = [
        "Emp Code", "Employee Name", "Date", "IN Time", "OUT Time",
        "Worked Hours", "Eligible Hours", "Late (Mins)", "Short Hours",
        "Overtime Hours", "Status", "Corrected", "Correction Note",
    ]
    csv_rows = [
        [
            r.get("emp_code", ""), r.get("employee_name", ""), r.get("date", ""),
            r.get("in_time", ""), r.get("out_time", ""), r.get("worked_hours", ""),
            r.get("eligible_hours", ""), r.get("late_minutes", ""), r.get("short_hours", ""),
            r.get("overtime_hours", ""), r.get("status", ""), r.get("is_corrected", ""),
            r.get("correction_note", ""),
        ]
        for r in rows
    ]
    suffix = month or "all"
    return _csv_response(f"office_attendance_{suffix}.csv", headers, csv_rows)


# ---- Office Staff: Monthly Salary Statements & Payments ----
@router.get("/office-salary")
def get_office_salary_statement(
    month: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> dict[str, Any]:
    target_month = (month or _current_month()).strip()
    return build_office_salary_statement(
        employees=default_store.list_rows("salary_employees"),
        attendance_rows=default_store.list_rows("office_attendance"),
        payment_rows=default_store.list_rows("office_salary_payments"),
        month=target_month,
        search=search,
    )


@router.get("/office-salary/export")
def export_office_salary_statement(
    month: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> Response:
    stmt = get_office_salary_statement(month=month, search=search)
    headers = [
        "Emp Code", "Employee Name", "Designation", "Month", "Configured Salary (INR)",
        "Hourly Rate (INR)", "Present Days", "Half Days", "Absent Days",
        "Late Arrivals", "Total Late Mins", "Worked Hours", "Regular Eligible Hours",
        "Short Hours", "Overtime Hours", "Base Payable (INR)", "Overtime Payable (INR)",
        "Total Payable (INR)", "Paid (INR)", "Pending (INR)",
    ]
    csv_rows = [
        [
            i["emp_code"], i["employee_name"], i["designation"], i["month"],
            i["configured_monthly_salary_inr"], i["hourly_rate_inr"], i["present_days"],
            i["half_days"], i["absent_days"], i["late_arrivals_count"], i["total_late_minutes"],
            i["total_worked_hours"], i["regular_eligible_hours"], i["short_hours"],
            i["overtime_hours"], i["base_payable_inr"], i["overtime_payable_inr"],
            i["total_payable_inr"], i["total_paid_inr"], i["pending_inr"],
        ]
        for i in stmt["items"]
    ]
    return _csv_response(f"office_salary_statement_{stmt['month']}.csv", headers, csv_rows)


@router.get("/office-payments")
def list_office_payments(month: str | None = Query(default=None)) -> list[dict[str, str]]:
    rows = default_store.list_rows("office_salary_payments")
    if month:
        rows = [r for r in rows if r.get("month") == month]
    rows.sort(key=lambda r: (r.get("payment_date", ""), r.get("created_at", "")), reverse=True)
    return rows


@router.post("/office-payments", status_code=status.HTTP_201_CREATED)
def create_office_payment(
    payload: OfficeSalaryPaymentPayload,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    emp = default_store.get_row("salary_employees", payload.employee_id)
    if not emp or emp.get("category") != "office_staff":
        raise HTTPException(status_code=404, detail="Office staff employee not found")

    existing_payments = default_store.list_rows("office_salary_payments")
    for p in existing_payments:
        if (
            p.get("employee_id") == payload.employee_id
            and p.get("month") == payload.month
            and p.get("payment_date") == payload.payment_date
            and abs(_safe_float(p.get("amount_inr")) - payload.amount_inr) < 0.01
            and p.get("reference_no", "").strip() == payload.reference_no.strip()
        ):
            raise HTTPException(
                status_code=409,
                detail="Duplicate salary payment detected for the same employee, date, amount, and reference.",
            )

    data = {
        **payload.model_dump(),
        "emp_code": emp.get("emp_code", ""),
        "employee_name": emp.get("full_name", ""),
    }
    return audited_insert("office_salary_payments", data, current_user, request)


# ---- Labour: Daily Hajeri & Payments ----
def _resolve_or_create_labourer(
    payload: LabourHajeriPayload,
    user: dict[str, str],
    request: Request,
) -> dict[str, str]:
    employees = default_store.list_rows("salary_employees")
    if payload.employee_id:
        emp = default_store.get_row("salary_employees", payload.employee_id)
        if emp and emp.get("category") == "labour":
            return emp

    name_norm = re.sub(r"\s+", " ", payload.labour_name.strip().lower())
    mobile_norm = payload.mobile_no.strip()
    for emp in employees:
        if emp.get("category") != "labour":
            continue
        if (
            re.sub(r"\s+", " ", emp.get("full_name", "").strip().lower()) == name_norm
            and emp.get("mobile_no", "").strip() == mobile_norm
        ):
            return emp

    # Auto-register labourer so they appear in labour master & summaries immediately
    labour_count = sum(1 for e in employees if e.get("category") == "labour") + 1
    new_emp = audited_insert(
        "salary_employees",
        {
            "emp_code": f"LAB-{labour_count:03d}",
            "full_name": payload.labour_name,
            "category": "labour",
            "designation": "Site Labour",
            "mobile_no": payload.mobile_no,
            "monthly_salary_inr": 0.0,
            "daily_wage_inr": payload.daily_wage_inr,
            "shift_start_time": "09:00",
            "standard_hours": 8.0,
            "is_active": "true",
        },
        user,
        request,
    )
    return new_emp


def _compute_hajeri_amounts(payload: LabourHajeriPayload) -> tuple[float, float]:
    if payload.attendance_type == "full_day":
        earned = round(payload.daily_wage_inr, 2)
    elif payload.attendance_type == "half_day":
        earned = round(payload.daily_wage_inr / 2.0, 2)
    else:
        earned = 0.0
    remaining = round(earned - payload.amount_paid_inr, 2)
    return earned, remaining


@router.get("/labour-hajeri")
def list_labour_hajeri(
    month: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    employee_id: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> list[dict[str, str]]:
    rows = default_store.list_rows("labour_hajeri")
    search_lower = search.strip().lower() if search and search.strip() else None
    result: list[dict[str, str]] = []
    for row in rows:
        dt = row.get("date", "")
        if month and not dt.startswith(month):
            continue
        if date_from and dt < date_from:
            continue
        if date_to and dt > date_to:
            continue
        if employee_id and row.get("employee_id") != employee_id:
            continue
        if search_lower:
            haystack = f"{row.get('labour_name', '')} {row.get('mobile_no', '')} {row.get('work_performed', '')}".lower()
            if search_lower not in haystack:
                continue
        result.append(row)
    result.sort(key=lambda r: (r.get("date", ""), r.get("created_at", "")), reverse=True)
    return result


@router.post("/labour-hajeri", status_code=status.HTTP_201_CREATED)
def create_labour_hajeri(
    payload: LabourHajeriPayload,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    emp = _resolve_or_create_labourer(payload, current_user, request)
    existing = default_store.list_rows("labour_hajeri")
    for row in existing:
        if row.get("employee_id") == emp["id"] and row.get("date") == payload.date:
            raise HTTPException(
                status_code=409,
                detail=f"Hajeri entry for '{emp['full_name']}' on {payload.date} already exists. Edit the existing record instead.",
            )

    earned, remaining = _compute_hajeri_amounts(payload)
    data = {
        **payload.model_dump(),
        "employee_id": emp["id"],
        "earned_wage_inr": earned,
        "remaining_amount_inr": remaining,
    }
    return audited_insert("labour_hajeri", data, current_user, request)


@router.put("/labour-hajeri/{record_id}")
def update_labour_hajeri(
    record_id: str,
    payload: LabourHajeriPayload,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    existing = default_store.get_row("labour_hajeri", record_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Labour hajeri record not found")
    earned, remaining = _compute_hajeri_amounts(payload)
    data = {
        **existing,
        **payload.model_dump(),
        "employee_id": existing.get("employee_id") or payload.employee_id,
        "earned_wage_inr": earned,
        "remaining_amount_inr": remaining,
    }
    return audited_update("labour_hajeri", record_id, existing, data, current_user, request)


@router.delete("/labour-hajeri/{record_id}")
def delete_labour_hajeri(
    record_id: str,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    return audited_delete("labour_hajeri", record_id, current_user, request)


@router.get("/labour-salary")
def get_labour_salary_summary(
    month: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> dict[str, Any]:
    return build_labour_summary(
        employees=default_store.list_rows("salary_employees"),
        hajeri_rows=default_store.list_rows("labour_hajeri"),
        payment_rows=default_store.list_rows("labour_payments"),
        month=month,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )


@router.get("/labour-salary/export")
def export_labour_salary_summary(
    month: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> Response:
    stmt = get_labour_salary_summary(month=month, date_from=date_from, date_to=date_to, search=search)
    headers = [
        "Labour Name", "Mobile Number", "Default Daily Wage (INR)",
        "Full Days", "Half Days", "Absent Days", "Total Working Days",
        "Total Earned (INR)", "Total Paid (INR)", "Pending Amount (INR)",
        "Last Work Date", "Last Work Performed",
    ]
    csv_rows = [
        [
            i["labour_name"], i["mobile_no"], i["default_daily_wage_inr"],
            i["full_days"], i["half_days"], i["absent_days"], i["total_working_days"],
            i["total_earned_inr"], i["total_paid_inr"], i["pending_inr"],
            i["last_work_date"], i["last_work_performed"],
        ]
        for i in stmt["items"]
    ]
    suffix = month or "all"
    return _csv_response(f"labour_salary_statement_{suffix}.csv", headers, csv_rows)


@router.get("/labour-payments")
def list_labour_payments(
    month: str | None = Query(default=None),
    employee_id: str | None = Query(default=None),
) -> list[dict[str, str]]:
    rows = default_store.list_rows("labour_payments")
    result: list[dict[str, str]] = []
    for r in rows:
        if month and not r.get("payment_date", "").startswith(month):
            continue
        if employee_id and r.get("employee_id") != employee_id:
            continue
        result.append(r)
    result.sort(key=lambda r: (r.get("payment_date", ""), r.get("created_at", "")), reverse=True)
    return result


@router.post("/labour-payments", status_code=status.HTTP_201_CREATED)
def create_labour_payment(
    payload: LabourPaymentPayload,
    request: Request,
    current_user: dict[str, str] = Depends(get_current_user),
) -> dict[str, str]:
    emp = default_store.get_row("salary_employees", payload.employee_id)
    if not emp or emp.get("category") != "labour":
        raise HTTPException(status_code=404, detail="Labourer not found")

    existing = default_store.list_rows("labour_payments")
    for p in existing:
        if (
            p.get("employee_id") == payload.employee_id
            and p.get("payment_date") == payload.payment_date
            and abs(_safe_float(p.get("amount_inr")) - payload.amount_inr) < 0.01
            and p.get("reference_no", "").strip() == payload.reference_no.strip()
        ):
            raise HTTPException(
                status_code=409,
                detail="Duplicate labour payment detected for the same labourer, date, amount, and reference.",
            )

    data = {
        **payload.model_dump(),
        "labour_name": emp.get("full_name", ""),
        "mobile_no": emp.get("mobile_no", ""),
    }
    return audited_insert("labour_payments", data, current_user, request)


# ---- Combined Monthly Salary Report Export ----
@router.get("/reports/export")
def export_combined_monthly_report(month: str | None = Query(default=None)) -> Response:
    target_month = (month or _current_month()).strip()
    employees = default_store.list_rows("salary_employees")
    office_stmt = build_office_salary_statement(
        employees=employees,
        attendance_rows=default_store.list_rows("office_attendance"),
        payment_rows=default_store.list_rows("office_salary_payments"),
        month=target_month,
    )
    labour_stmt = build_labour_summary(
        employees=employees,
        hajeri_rows=default_store.list_rows("labour_hajeri"),
        payment_rows=default_store.list_rows("labour_payments"),
        month=target_month,
    )
    headers = [
        "Category", "Code / Mobile", "Employee Name", "Month",
        "Working Days", "Worked Hours", "Overtime Hours",
        "Total Earned / Payable (INR)", "Total Paid (INR)", "Pending (INR)",
    ]
    rows: list[list[Any]] = []
    for o in office_stmt["items"]:
        rows.append([
            "Office Staff", o["emp_code"], o["employee_name"], target_month,
            o["present_days"] + 0.5 * o["half_days"], o["total_worked_hours"], o["overtime_hours"],
            o["total_payable_inr"], o["total_paid_inr"], o["pending_inr"],
        ])
    for l in labour_stmt["items"]:
        rows.append([
            "Labour", l["mobile_no"], l["labour_name"], target_month,
            l["total_working_days"], "-", "-",
            l["total_earned_inr"], l["total_paid_inr"], l["pending_inr"],
        ])
    return _csv_response(f"monthly_salary_report_{target_month}.csv", headers, rows)
