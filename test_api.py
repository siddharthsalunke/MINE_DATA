"""End-to-end FastAPI API tests using pytest and httpx/TestClient (isolated in tmp_path)."""

from concurrent.futures import ThreadPoolExecutor
import csv
import io
from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.core import backup_manager, config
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
        yield test_client, data_dir, backups_dir


def test_health_and_tables(client) -> None:
    tc, data_dir, _ = client
    resp = tc.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["tables_configured"] == 10
    assert body["data_dir"] == str(data_dir)

    tables_resp = tc.get("/api/system/tables")
    assert tables_resp.status_code == 200
    assert len(tables_resp.json()) == 10


def test_master_data_crud_and_uniqueness(client) -> None:
    tc, _, _ = client

    # Materials
    r = tc.post(
        "/api/materials",
        json={"name": "20mm", "category": "finished_aggregate", "unit": "MT", "default_rate_inr": 650},
    )
    assert r.status_code == 201
    mat_id = r.json()["id"]
    assert tc.post("/api/materials", json={"name": "20mm"}).status_code == 409
    assert tc.put(f"/api/materials/{mat_id}", json={"default_rate_inr": 680}).json()["default_rate_inr"] == "680.0"
    assert len(tc.get("/api/materials").json()) == 1

    # Vehicles
    v = tc.post(
        "/api/vehicles",
        json={"vehicle_no": "ka01ab1234", "vehicle_type": "Tipper", "tare_wt_mt": 10.5, "permitted_wt_mt": 18.0},
    )
    assert v.status_code == 201
    veh_id = v.json()["id"]
    assert v.json()["vehicle_no"] == "KA01AB1234"
    assert tc.post("/api/vehicles", json={"vehicle_no": "KA01AB1234"}).status_code == 409
    assert tc.delete(f"/api/vehicles/{veh_id}").status_code == 200

    # Customers
    c = tc.post("/api/customers", json={"name": "ABC Infra", "phone": "9876543210"})
    assert c.status_code == 201
    cust_id = c.json()["id"]
    assert tc.get(f"/api/customers/{cust_id}").json()["name"] == "ABC Infra"
    assert tc.delete(f"/api/materials/{mat_id}").status_code == 200
    assert tc.delete(f"/api/customers/{cust_id}").status_code == 200


def test_operations_expenses_dashboard_stock_and_reports(client) -> None:
    tc, _, _ = client

    # 1. Raw Material Inward
    inw = tc.post(
        "/api/inward",
        json={
            "date": "2026-12-05",
            "shift": "Day",
            "vehicle_no": "KA01TR1001",
            "driver_name": "Ramesh",
            "driver_phone": "9000000001",
            "source_location": "Quarry Face 1",
            "material_name": "Boulders",
            "trips_count": 3,
            "gross_wt_mt": 130.0,
            "tare_wt_mt": 30.0,
            "departure_time": "08:00",
            "crusher_arrival_time": "08:20",
            "royalty_permit_no": "RP-501",
        },
    )
    assert inw.status_code == 201
    inw_id = inw.json()["id"]
    assert inw.json()["net_wt_mt"] == "100.0"

    # Reject negative weight
    bad_inw = tc.post(
        "/api/inward",
        json={
            "date": "2026-12-05",
            "vehicle_no": "KA01TR1001",
            "material_name": "Boulders",
            "gross_wt_mt": -10,
        },
    )
    assert bad_inw.status_code == 422

    # 2. Daily Production batch (multiple sizes, no duplicate-counting raw_fed_mt or hours)
    prod_batch = tc.post(
        "/api/production/batch",
        json={
            "date": "2026-12-05",
            "shift": "Day",
            "crusher_unit": "Main Crusher",
            "raw_fed_mt": 80.0,
            "running_hours": 8.0,
            "downtime_hours": 0.5,
            "downtime_reason": "Belt check",
            "items": [
                {"product_grade": "20mm", "quantity_mt": 40.0},
                {"product_grade": "10mm", "quantity_mt": 25.0},
                {"product_grade": "Stone Dust", "quantity_mt": 15.0},
            ],
        },
    )
    assert prod_batch.status_code == 201
    assert len(prod_batch.json()) == 3

    # 3. Sales & Dispatch (Option A billable default + manual override + AGC tax separate)
    d1 = tc.post(
        "/api/dispatch",
        json={
            "date": "2026-12-05",
            "challan_no": "CH-101",
            "customer_name": "Apex Builders",
            "vehicle_no": "KA05DS2222",
            "driver_name": "Suresh",
            "product_grade": "20mm",
            "gross_wt_mt": 30.0,
            "tare_wt_mt": 10.0,
            "permitted_wt_mt": 18.0,
            "rate_per_mt_inr": 600.0,
            "agc_tax_amount_inr": 1000.0,
            "royalty_permit_no": "RP-901",
            "crusher_arrival_time": "10:00",
            "crusher_departure_time": "10:30",
            "destination": "Site B",
            "destination_arrival_time": "11:45",
        },
    )
    assert d1.status_code == 201
    d1_body = d1.json()
    assert d1_body["net_wt_mt"] == "20.0"
    assert d1_body["excess_wt_mt"] == "2.0"
    assert d1_body["billable_wt_mt"] == "20.0"
    assert d1_body["total_sales_inr"] == "12000.0"
    assert d1_body["agc_tax_amount_inr"] == "1000.0"

    d2 = tc.post(
        "/api/dispatch",
        json={
            "date": "2026-12-05",
            "challan_no": "CH-102",
            "customer_name": "Apex Builders",
            "vehicle_no": "KA05DS3333",
            "product_grade": "10mm",
            "gross_wt_mt": 20.0,
            "tare_wt_mt": 10.0,
            "permitted_wt_mt": 15.0,
            "billable_wt_mt": 9.5,
            "rate_per_mt_inr": 700.0,
            "agc_tax_amount_inr": 500.0,
        },
    )
    assert d2.status_code == 201
    assert d2.json()["excess_wt_mt"] == "0.0"
    assert d2.json()["total_sales_inr"] == "6650.0"

    # 4. Separate Expense Modules
    e1 = tc.post(
        "/api/expenses/site-transport",
        json={
            "date": "2026-12-05",
            "vehicle_no": "KA01TR1001",
            "expense_category": "Diesel",
            "fuel_liters": 50.0,
            "amount_inr": 4500.0,
            "payment_mode": "Fuel Card",
            "related_entry_id": inw_id,
        },
    )
    assert e1.status_code == 201

    e2 = tc.post(
        "/api/expenses/production",
        json={
            "date": "2026-12-05",
            "crusher_unit": "Main Crusher",
            "expense_category": "Electricity",
            "quantity": 100.0,
            "unit": "kWh",
            "amount_inr": 1500.0,
            "payment_mode": "Bank Transfer",
        },
    )
    assert e2.status_code == 201

    e3 = tc.post(
        "/api/expenses/dispatch",
        json={
            "date": "2026-12-05",
            "challan_no": "CH-101",
            "vehicle_no": "KA05DS2222",
            "expense_category": "Weighbridge Fee",
            "amount_inr": 300.0,
            "payment_mode": "Cash",
            "related_entry_id": d1_body["id"],
        },
    )
    assert e3.status_code == 201

    # 5. Dashboard verification (no duplicate counting; AGC tax excluded from sales_revenue_inr)
    dash = tc.get("/api/dashboard", params={"target_date": "2026-12-05"}).json()
    today = dash["today"]
    assert today["inward_trips"] == 3
    assert today["inward_net_mt"] == 100.0
    assert today["raw_fed_mt"] == 80.0
    assert today["production_mt"] == 80.0
    assert today["running_hours"] == 8.0
    assert today["downtime_hours"] == 0.5
    assert today["dispatch_trips"] == 2
    assert today["dispatch_net_mt"] == 30.0
    assert today["dispatch_billable_mt"] == 29.5
    assert today["dispatch_excess_mt"] == 2.0
    assert today["sales_revenue_inr"] == 18650.0
    assert today["agc_tax_inr"] == 1500.0
    assert today["expenses"]["site_transport_inr"] == 4500.0
    assert today["expenses"]["production_inr"] == 1500.0
    assert today["expenses"]["dispatch_inr"] == 300.0
    assert today["expenses"]["total_expenses_inr"] == 6300.0
    assert today["operating_margin_inr"] == 12350.0

    # 6. Stock by Product Grade
    stock = tc.get("/api/stock").json()
    assert stock["raw_material"]["raw_inward_mt"] == 100.0
    assert stock["raw_material"]["raw_fed_mt"] == 80.0
    assert stock["raw_material"]["raw_stock_mt"] == 20.0
    grades = {g["product_grade"]: g for g in stock["grades"]}
    assert grades["20mm"]["available_stock_mt"] == 20.0
    assert grades["10mm"]["available_stock_mt"] == 15.0
    assert grades["Stone Dust"]["available_stock_mt"] == 15.0

    # 7. Daily Summary & Reports & My Records
    daily = tc.get("/api/reports/daily-summary").json()
    assert len(daily) == 1
    assert daily[0]["sales_revenue_inr"] == 18650.0
    assert daily[0]["agc_tax_inr"] == 1500.0

    analytics_rep = tc.get("/api/reports/analytics").json()
    assert analytics_rep["crusher_efficiency"]["recovery_pct"] == 100.0
    assert analytics_rep["crusher_efficiency"]["avg_tph"] == 10.0
    assert analytics_rep["sales_by_customer"][0]["customer_name"] == "Apex Builders"

    rec_resp = tc.get("/api/records", params={"table": "all", "search": "RP-901"}).json()
    assert rec_resp["total"] == 1
    assert rec_resp["items"][0]["_table"] == "sales_dispatch"


def test_csv_import_export_validation_and_backup(client) -> None:
    tc, _, backups_dir = client

    # Template download
    tpl = tc.get("/api/csv/template/production_expenses")
    assert tpl.status_code == 200
    assert "amount_inr" in tpl.text

    # Invalid CSV (negative amount) must fail completely with 422 and import nothing
    bad_csv = (
        "date,crusher_unit,expense_category,description,quantity,unit,amount_inr,payment_mode,related_entry_id,remarks\n"
        "2026-12-05,Main Crusher,Grease,Bucket,1,kg,500,Cash,,ok\n"
        "2026-12-05,Main Crusher,Grease,BadRow,1,kg,-50,Cash,,invalid\n"
    )
    bad_resp = tc.post(
        "/api/csv/import/production_expenses",
        files={"file": ("prod_exp.csv", bad_csv.encode("utf-8"), "text/csv")},
    )
    assert bad_resp.status_code == 422
    assert tc.get("/api/expenses/production").json() == []

    # Valid Excel-BOM CSV import creates pre_import backup and imports cleanly
    good_csv = (
        "\ufeffdate,crusher_unit,expense_category,description,quantity,unit,amount_inr,payment_mode,related_entry_id,remarks\n"
        "2026-12-05,Main Crusher,Spare Parts,Jaw Plate,2,nos,25000,Bank Transfer,,Imported\n"
    )
    ok_resp = tc.post(
        "/api/csv/import/production_expenses",
        files={"file": ("prod_exp.csv", good_csv.encode("utf-8"), "text/csv")},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["imported_count"] == 1

    backups = backup_manager.list_backups(backups_dir)
    assert any("pre_import_production_expenses" in b["filename"] for b in backups)

    exported = tc.get("/api/csv/export/production_expenses")
    assert exported.status_code == 200
    rows = list(csv.DictReader(io.StringIO(exported.text)))
    assert len(rows) == 1
    assert rows[0]["expense_category"] == "Spare Parts"
    assert rows[0]["amount_inr"] == "25000.0"


def test_concurrent_api_writes(client) -> None:
    tc, _, _ = client

    def post_production(idx: int) -> int:
        r = tc.post(
            "/api/production",
            json={
                "date": "2026-12-05",
                "shift": "Night",
                "crusher_unit": "Main Crusher",
                "raw_fed_mt": 0.0,
                "product_grade": "20mm",
                "quantity_mt": 5.0 + idx,
            },
        )
        return r.status_code

    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = list(pool.map(post_production, range(18)))

    assert all(code == 201 for code in statuses)
    rows = tc.get("/api/production").json()
    assert len(rows) == 18


def test_serves_built_frontend_and_404s_unknown_api(client, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    tc, _, _ = client
    dist_dir = tmp_path / "dist"
    assets_dir = dist_dir / "assets"
    assets_dir.mkdir(parents=True)
    (dist_dir / "index.html").write_text("<html><body>MINE DATA SPA</body></html>", encoding="utf-8")
    (assets_dir / "app.js").write_text("console.log('ok');", encoding="utf-8")
    monkeypatch.setattr(config, "FRONTEND_DIST_DIR", dist_dir)

    root_resp = tc.get("/")
    assert root_resp.status_code == 200
    assert "MINE DATA SPA" in root_resp.text

    asset_resp = tc.get("/assets/app.js")
    assert asset_resp.status_code == 200
    assert "console.log('ok')" in asset_resp.text

    spa_fallback = tc.get("/some-client-route")
    assert spa_fallback.status_code == 200
    assert "MINE DATA SPA" in spa_fallback.text

    missing_api = tc.get("/api/nonexistent-endpoint")
    assert missing_api.status_code == 404


def test_dispatch_pdf_destination_receipt_and_gate_pass(client) -> None:
    import re
    import zlib

    tc, _, _ = client
    tc.post(
        "/api/customers",
        json={
            "name": "Apex Infra & Builders",
            "phone": "9876543210",
            "address": "Plot 12, Industrial Area",
            "gst_no": "29ABCDE1234F1Z5",
        },
    )
    created = tc.post(
        "/api/dispatch",
        json={
            "date": "2026-12-12",
            "challan_no": "CH-PDF-01",
            "customer_name": "Apex Infra & Builders",
            "vehicle_no": "KA01AB9999",
            "driver_name": "Ramesh",
            "product_grade": "20mm",
            "gross_wt_mt": 28.5,
            "tare_wt_mt": 10.0,
            "permitted_wt_mt": 18.0,
            "rate_per_mt_inr": 650.0,
            "agc_tax_amount_inr": 250.0,
            "royalty_permit_no": "RP-4455",
            "crusher_arrival_time": "09:15",
            "crusher_departure_time": "09:45",
            "destination": "Highway Site B",
            "destination_arrival_time": "11:10",
            "remarks": "Delivered safely",
        },
    )
    assert created.status_code == 201
    dispatch_id = created.json()["id"]

    expected_titles = {
        "destination_receipt": "DESTINATION RECEIPT",
        "gate_pass": "GATE PASS",
    }
    for doc_type, expected_title in expected_titles.items():
        resp = tc.get(f"/api/dispatch/{dispatch_id}/pdf/{doc_type}")
        assert resp.status_code == 200
        assert resp.headers["content-type"] == "application/pdf"
        assert f"{doc_type}_CH-PDF-01.pdf" in resp.headers.get("content-disposition", "")
        assert resp.content.startswith(b"%PDF-1.4")
        assert b"%%EOF" in resp.content

        match = re.search(rb"stream\n(.*?)\nendstream", resp.content, re.DOTALL)
        assert match is not None
        decompressed = zlib.decompress(match.group(1)).decode("latin-1")
        assert expected_title in decompressed
        assert "CH-PDF-01" in decompressed
        assert "KA01AB9999" in decompressed
        assert "Apex Infra & Builders" in decompressed
        assert "Highway Site B" in decompressed
        if doc_type == "destination_receipt":
            assert "29ABCDE1234F1Z5" in decompressed

    assert tc.get("/api/dispatch/NONEXISTENT/pdf/gate_pass").status_code == 404
    assert tc.get(f"/api/dispatch/{dispatch_id}/pdf/invalid_type").status_code == 422


def test_dashboard_four_expense_modules_and_breakdown_totals(client) -> None:
    tc, _, _ = client

    # Seed records across multiple dates (previous month, earlier in target month, and target date)
    assert tc.post(
        "/api/inward",
        json={
            "date": "2026-11-28",
            "shift": "Day",
            "vehicle_no": "KA01AA1001",
            "source_location": "North Pit",
            "material_name": "Boulders",
            "trips_count": 2,
            "gross_wt_mt": 50.0,
            "tare_wt_mt": 10.0,
        },
    ).status_code == 201
    assert tc.post(
        "/api/inward",
        json={
            "date": "2026-12-02",
            "shift": "Day",
            "vehicle_no": "KA01AA1001",
            "source_location": "South Pit",
            "material_name": "Boulders",
            "trips_count": 3,
            "gross_wt_mt": 70.0,
            "tare_wt_mt": 10.0,
        },
    ).status_code == 201
    assert tc.post(
        "/api/inward",
        json={
            "date": "2026-12-10",
            "shift": "Day",
            "vehicle_no": "KA01AA1002",
            "source_location": "North Pit",
            "material_name": "Gravel",
            "trips_count": 1,
            "gross_wt_mt": 35.5,
            "tare_wt_mt": 10.0,
        },
    ).status_code == 201

    assert tc.post(
        "/api/production/batch",
        json={
            "date": "2026-12-10",
            "shift": "Day",
            "crusher_unit": "Main Crusher",
            "raw_fed_mt": 50.0,
            "running_hours": 5.0,
            "downtime_hours": 0.5,
            "items": [
                {"product_grade": "20mm", "quantity_mt": 30.0},
                {"product_grade": "10mm", "quantity_mt": 20.0},
            ],
        },
    ).status_code == 201

    assert tc.post(
        "/api/dispatch",
        json={
            "date": "2026-12-02",
            "challan_no": "CH-M1",
            "customer_name": "Builder A",
            "vehicle_no": "KA01BB2001",
            "product_grade": "20mm",
            "gross_wt_mt": 20.0,
            "tare_wt_mt": 10.0,
            "permitted_wt_mt": 10.0,
            "rate_per_mt_inr": 600.0,
            "agc_tax_amount_inr": 250.0,
        },
    ).status_code == 201
    assert tc.post(
        "/api/dispatch",
        json={
            "date": "2026-12-10",
            "challan_no": "CH-D1",
            "customer_name": "Builder B",
            "vehicle_no": "KA01BB2002",
            "product_grade": "10mm",
            "gross_wt_mt": 25.0,
            "tare_wt_mt": 10.0,
            "permitted_wt_mt": 15.0,
            "rate_per_mt_inr": 500.0,
            "agc_tax_amount_inr": 400.0,
        },
    ).status_code == 201

    # All 4 expense modules across dates
    assert tc.post(
        "/api/expenses/site-transport",
        json={"date": "2026-11-28", "vehicle_no": "KA01AA1001", "expense_category": "Diesel", "amount_inr": 1000.0},
    ).status_code == 201
    assert tc.post(
        "/api/expenses/site-transport",
        json={"date": "2026-12-10", "vehicle_no": "KA01AA1002", "expense_category": "Diesel", "amount_inr": 1200.0},
    ).status_code == 201
    assert tc.post(
        "/api/expenses/production",
        json={"date": "2026-12-02", "crusher_unit": "Main Crusher", "expense_category": "Electricity", "amount_inr": 800.0},
    ).status_code == 201
    assert tc.post(
        "/api/expenses/production",
        json={"date": "2026-12-10", "crusher_unit": "Main Crusher", "expense_category": "Spares", "amount_inr": 500.0},
    ).status_code == 201
    assert tc.post(
        "/api/expenses/dispatch",
        json={"date": "2026-12-10", "challan_no": "CH-D1", "expense_category": "Weighbridge", "amount_inr": 300.0},
    ).status_code == 201
    assert tc.post(
        "/api/expenses/general",
        json={"date": "2026-11-28", "expense_type": "Office Tea", "amount_inr": 150.0, "employee_name": "Admin", "payment_mode": "Cash"},
    ).status_code == 201
    assert tc.post(
        "/api/expenses/general",
        json={"date": "2026-12-02", "expense_type": "Stationery", "amount_inr": 200.0, "employee_name": "Admin", "payment_mode": "Cash"},
    ).status_code == 201
    assert tc.post(
        "/api/expenses/general",
        json={"date": "2026-12-10", "expense_type": "Site Snacks", "amount_inr": 450.0, "employee_name": "Admin", "payment_mode": "Cash"},
    ).status_code == 201

    dash = tc.get("/api/dashboard", params={"target_date": "2026-12-10"}).json()

    # Check Selected Day (2026-12-10)
    today = dash["today"]
    assert today["expenses"]["site_transport_inr"] == 1200.0
    assert today["expenses"]["production_inr"] == 500.0
    assert today["expenses"]["dispatch_inr"] == 300.0
    assert today["expenses"]["general_inr"] == 450.0
    assert today["expenses"]["total_expenses_inr"] == 2450.0
    assert today["operating_margin_inr"] == round(today["sales_revenue_inr"] - 2450.0, 2)

    # Check Month to Date (2026-12-01..2026-12-10)
    mtd = dash["month_to_date"]
    assert mtd["expenses"]["site_transport_inr"] == 1200.0
    assert mtd["expenses"]["production_inr"] == 1300.0
    assert mtd["expenses"]["dispatch_inr"] == 300.0
    assert mtd["expenses"]["general_inr"] == 650.0
    assert mtd["expenses"]["total_expenses_inr"] == 3450.0
    assert mtd["operating_margin_inr"] == round(mtd["sales_revenue_inr"] - 3450.0, 2)

    # Check All Time
    overall = dash["overall"]
    assert overall["expenses"]["site_transport_inr"] == 2200.0
    assert overall["expenses"]["production_inr"] == 1300.0
    assert overall["expenses"]["dispatch_inr"] == 300.0
    assert overall["expenses"]["general_inr"] == 800.0
    assert overall["expenses"]["total_expenses_inr"] == 4600.0
    assert overall["operating_margin_inr"] == round(overall["sales_revenue_inr"] - 4600.0, 2)

    # Verify each KPI card total equals the sum of its breakdown list across all 3 periods
    for period_name in ("today", "month_to_date", "overall"):
        p = dash[period_name]
        assert round(sum(r["net_wt_mt"] for r in p["inward_breakdown"]), 3) == p["inward_net_mt"]
        assert sum(r["trips"] for r in p["inward_breakdown"]) == p["inward_trips"]
        assert round(sum(p["production_by_grade"].values()), 3) == p["production_mt"]
        assert round(sum(r["sales_revenue_inr"] for r in p["dispatch_breakdown"]), 2) == p["sales_revenue_inr"]
        assert round(sum(r["agc_tax_amount_inr"] for r in p["agc_tax_records"]), 2) == p["agc_tax_inr"]
        exp = p["expenses"]
        assert round(
            exp["site_transport_inr"] + exp["production_inr"] + exp["dispatch_inr"] + exp["general_inr"],
            2,
        ) == exp["total_expenses_inr"]
        assert round(p["sales_revenue_inr"] - exp["total_expenses_inr"], 2) == p["operating_margin_inr"]
