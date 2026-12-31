"""End-to-end tests for Salary Management (Office Staff Biometric Excel & Labour Daily Hajeri)."""

import io
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.core import config
from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    data_dir = tmp_path / "data"
    backups_dir = tmp_path / "backups"
    monkeypatch.setattr(config, "DATA_DIR", data_dir)
    monkeypatch.setattr(config, "BACKUPS_DIR", backups_dir)

    with TestClient(app) as test_client:
        setup_resp = test_client.post(
            "/api/auth/setup",
            json={
                "username": "admin",
                "full_name": "Site Admin",
                "password": "TestPassword123",
            },
        )
        assert setup_resp.status_code == 201
        token = setup_resp.json()["access_token"]
        test_client.headers.update({"Authorization": f"Bearer {token}"})
        yield test_client


def _make_teamoffice_xlsx(rows: list[list[object]]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["TeamOffice Biometric Attendance Report"])
    ws.append(["Site: Main Crusher"])
    ws.append(["Emp Code", "Employee Name", "Date", "In Time", "Out Time"])
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_office_staff_excel_import_and_salary_calculation(client: TestClient) -> None:
    # 1. Register Office Staff employee (20800 INR / 208 hrs = 100 INR/hr)
    emp_resp = client.post(
        "/api/salary/employees",
        json={
            "emp_code": "101",
            "full_name": "Rajesh Sharma",
            "category": "office_staff",
            "designation": "Weighbridge Operator",
            "mobile_no": "9876543210",
            "monthly_salary_inr": 20800,
            "shift_start_time": "09:00",
            "standard_hours": 8,
        },
    )
    assert emp_resp.status_code == 201
    emp = emp_resp.json()

    # Duplicate emp_code rejected
    dup_emp = client.post(
        "/api/salary/employees",
        json={
            "emp_code": "101",
            "full_name": "Duplicate User",
            "category": "office_staff",
            "monthly_salary_inr": 15000,
        },
    )
    assert dup_emp.status_code == 409

    # 2. Preview TeamOffice Excel with valid (late + overtime), short hours, duplicate-in-file, and unregistered
    xlsx_bytes = _make_teamoffice_xlsx([
        ["101", "Rajesh Sharma", "2026-12-01", "09:30", "19:30"],  # 10h worked: 30m late, 8h reg + 2h OT
        ["101", "Rajesh Sharma", "2026-12-02", "09:00", "15:00"],  # 6h worked: 2h short
        ["101", "Rajesh Sharma", "2026-12-02", "09:00", "15:00"],  # duplicate inside same file
        ["999", "Unknown Person", "2026-12-01", "09:00", "17:00"],  # invalid / unregistered
    ])
    preview_resp = client.post(
        "/api/salary/office-attendance/preview",
        files={"file": ("teamoffice_dec.xlsx", xlsx_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert preview_resp.status_code == 200
    preview = preview_resp.json()
    assert preview["total_rows"] == 4
    assert preview["valid_rows"] == 2
    assert preview["duplicate_rows"] == 1
    assert preview["invalid_rows"] == 1

    valid_rows = [r for r in preview["rows"] if r["row_status"] == "valid"]
    assert valid_rows[0]["late_minutes"] == 30
    assert valid_rows[0]["overtime_hours"] == 2.0
    assert valid_rows[1]["short_hours"] == 2.0

    # 3. Commit import
    commit_resp = client.post(
        "/api/salary/office-attendance/import",
        json={
            "filename": preview["filename"],
            "file_type": preview["file_type"],
            "month_filter": "2026-12",
            "total_rows": preview["total_rows"],
            "duplicate_rows": preview["duplicate_rows"],
            "invalid_rows": preview["invalid_rows"],
            "rows": valid_rows,
        },
    )
    assert commit_resp.status_code == 201
    assert commit_resp.json()["imported_rows"] == 2

    # Re-preview same file: valid rows must now be detected as DB duplicates
    re_preview = client.post(
        "/api/salary/office-attendance/preview",
        files={"file": ("teamoffice_dec.xlsx", xlsx_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    ).json()
    assert re_preview["valid_rows"] == 0
    assert re_preview["duplicate_rows"] == 3

    # 4. Authorized correction on 2026-12-02 (6h -> 8h)
    att_list = client.get("/api/salary/office-attendance", params={"month": "2026-12"}).json()
    dec2_rec = next(r for r in att_list if r["date"] == "2026-12-02")
    corr_resp = client.put(
        f"/api/salary/office-attendance/{dec2_rec['id']}",
        json={
            "in_time": "09:00",
            "out_time": "17:00",
            "status": "corrected",
            "correction_note": "Forgot evening biometric punch",
        },
    )
    assert corr_resp.status_code == 200
    assert float(corr_resp.json()["worked_hours"]) == 8.0

    # 5. Office salary statement: 10h + 8h = 18h * 100 INR/hr = 1800 INR
    stmt = client.get("/api/salary/office-salary", params={"month": "2026-12"}).json()
    assert len(stmt["items"]) == 1
    item = stmt["items"][0]
    assert item["hourly_rate_inr"] == 100.0
    assert item["regular_eligible_hours"] == 16.0
    assert item["overtime_hours"] == 2.0
    assert item["total_payable_inr"] == 1800.0

    # 6. Payment & duplicate payment check
    pay_resp = client.post(
        "/api/salary/office-payments",
        json={
            "employee_id": emp["id"],
            "month": "2026-12",
            "payment_date": "2026-12-31",
            "amount_inr": 1000,
            "payment_mode": "UPI",
            "reference_no": "UTR12345",
        },
    )
    assert pay_resp.status_code == 201

    dup_pay = client.post(
        "/api/salary/office-payments",
        json={
            "employee_id": emp["id"],
            "month": "2026-12",
            "payment_date": "2026-12-31",
            "amount_inr": 1000,
            "payment_mode": "UPI",
            "reference_no": "UTR12345",
        },
    )
    assert dup_pay.status_code == 409

    # Export endpoints work
    assert client.get("/api/salary/office-attendance/export", params={"month": "2026-12"}).status_code == 200
    assert client.get("/api/salary/office-salary/export", params={"month": "2026-12"}).status_code == 200


def test_labour_hajeri_and_dashboard(client: TestClient) -> None:
    # Full day (600 earned, 300 paid)
    h1 = client.post(
        "/api/salary/labour-hajeri",
        json={
            "labour_name": "Ramesh Patel",
            "mobile_no": "9988776655",
            "date": "2026-12-01",
            "attendance_type": "full_day",
            "work_performed": "Crusher Hopper Feeding",
            "daily_wage_inr": 600,
            "amount_paid_inr": 300,
            "payment_mode": "Cash",
        },
    )
    assert h1.status_code == 201
    emp_id = h1.json()["employee_id"]

    # Duplicate hajeri same date rejected
    dup_h = client.post(
        "/api/salary/labour-hajeri",
        json={
            "employee_id": emp_id,
            "labour_name": "Ramesh Patel",
            "mobile_no": "9988776655",
            "date": "2026-12-01",
            "attendance_type": "full_day",
            "work_performed": "Duplicate",
            "daily_wage_inr": 600,
            "amount_paid_inr": 0,
        },
    )
    assert dup_h.status_code == 409

    # Half day (300 earned, 0 paid)
    h2 = client.post(
        "/api/salary/labour-hajeri",
        json={
            "employee_id": emp_id,
            "labour_name": "Ramesh Patel",
            "mobile_no": "9988776655",
            "date": "2026-12-02",
            "attendance_type": "half_day",
            "work_performed": "Conveyor Belt Cleaning",
            "daily_wage_inr": 600,
            "amount_paid_inr": 0,
        },
    )
    assert h2.status_code == 201

    # Separate partial settlement payment (200 paid)
    lp = client.post(
        "/api/salary/labour-payments",
        json={
            "employee_id": emp_id,
            "payment_date": "2026-12-03",
            "amount_inr": 200,
            "payment_mode": "Cash",
            "reference_no": "CASH-01",
        },
    )
    assert lp.status_code == 201

    # Summary: 1.5 days, 900 earned, 500 paid, 400 pending
    summary = client.get("/api/salary/labour-salary", params={"month": "2026-12"}).json()
    assert len(summary["items"]) == 1
    item = summary["items"][0]
    assert item["total_working_days"] == 1.5
    assert item["total_earned_inr"] == 900.0
    assert item["total_paid_inr"] == 500.0
    assert item["pending_inr"] == 400.0

    # Dashboard KPIs
    dash = client.get("/api/salary/dashboard", params={"month": "2026-12"}).json()
    assert dash["kpis"]["total_labourers"] == 1
    assert dash["kpis"]["total_labour_wages_inr"] == 900.0
    assert dash["kpis"]["total_paid_amount_inr"] == 500.0
    assert dash["kpis"]["total_pending_payments_inr"] == 400.0

    # Export endpoints
    assert client.get("/api/salary/labour-salary/export", params={"month": "2026-12"}).status_code == 200
    assert client.get("/api/salary/reports/export", params={"month": "2026-12"}).status_code == 200
