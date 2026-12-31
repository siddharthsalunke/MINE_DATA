"""Pydantic validation schemas for Salary Management (Office Staff & Labour)."""

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator


_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_MONTH_RE = re.compile(r"^\d{4}-\d{2}$")
_TIME_RE = re.compile(r"^\d{2}:\d{2}$")


def _clean_text(value: str | None) -> str:
    return (value or "").strip()


class SalaryEmployeePayload(BaseModel):
    emp_code: str = Field(..., min_length=1, max_length=32)
    full_name: str = Field(..., min_length=1, max_length=120)
    category: Literal["office_staff", "labour"]
    designation: str = Field(default="", max_length=80)
    mobile_no: str = Field(default="", max_length=20)
    monthly_salary_inr: float = Field(default=0.0, ge=0)
    daily_wage_inr: float = Field(default=0.0, ge=0)
    shift_start_time: str = Field(default="09:00", max_length=10)
    standard_hours: float = Field(default=8.0, gt=0, le=24)
    is_active: str = Field(default="true")

    @field_validator("emp_code", "full_name", "designation", "mobile_no", mode="before")
    @classmethod
    def _strip_fields(cls, v: str | None) -> str:
        return _clean_text(v)

    @field_validator("shift_start_time", mode="before")
    @classmethod
    def _validate_shift_start(cls, v: str | None) -> str:
        val = _clean_text(v) or "09:00"
        if not _TIME_RE.match(val):
            raise ValueError("shift_start_time must be in HH:MM format (e.g. 09:00)")
        hh, mm = map(int, val.split(":"))
        if hh > 23 or mm > 59:
            raise ValueError("shift_start_time must be a valid 24-hour time")
        return val

    @field_validator("is_active", mode="before")
    @classmethod
    def _normalize_active(cls, v: str | bool | None) -> str:
        if isinstance(v, bool):
            return "true" if v else "false"
        return "false" if str(v).strip().lower() == "false" else "true"


class OfficeAttendanceImportRow(BaseModel):
    employee_id: str = Field(..., min_length=1)
    emp_code: str = Field(..., min_length=1)
    employee_name: str = Field(..., min_length=1)
    date: str
    in_time: str
    out_time: str
    worked_hours: float = Field(ge=0, le=24)
    eligible_hours: float = Field(ge=0, le=24)
    late_minutes: int = Field(ge=0)
    short_hours: float = Field(ge=0, le=24)
    overtime_hours: float = Field(ge=0, le=24)
    status: Literal["present", "half_day", "absent", "corrected"] = "present"
    remarks: str = ""

    @field_validator("date")
    @classmethod
    def _check_date(cls, v: str) -> str:
        val = _clean_text(v)
        if not _DATE_RE.match(val):
            raise ValueError("date must be YYYY-MM-DD")
        return val


class OfficeAttendanceImportCommitPayload(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    file_type: str = Field(default="xlsx", max_length=16)
    month_filter: str = Field(default="", max_length=7)
    total_rows: int = Field(default=0, ge=0)
    duplicate_rows: int = Field(default=0, ge=0)
    invalid_rows: int = Field(default=0, ge=0)
    notes: str = Field(default="", max_length=500)
    rows: list[OfficeAttendanceImportRow] = Field(default_factory=list)


class OfficeAttendanceUpdatePayload(BaseModel):
    in_time: str
    out_time: str
    status: Literal["present", "half_day", "absent", "corrected"] = "corrected"
    correction_note: str = Field(..., min_length=2, max_length=300)
    remarks: str = Field(default="", max_length=300)

    @field_validator("in_time", "out_time", mode="before")
    @classmethod
    def _check_time(cls, v: str | None) -> str:
        val = _clean_text(v)
        if not _TIME_RE.match(val):
            raise ValueError("Time must be in HH:MM format")
        hh, mm = map(int, val.split(":"))
        if hh > 23 or mm > 59:
            raise ValueError("Invalid 24-hour time")
        return val


class OfficeSalaryPaymentPayload(BaseModel):
    employee_id: str = Field(..., min_length=1)
    month: str
    payment_date: str
    amount_inr: float = Field(..., gt=0)
    payment_mode: Literal["Cash", "Bank Transfer", "UPI", "Cheque"] = "Bank Transfer"
    reference_no: str = Field(default="", max_length=80)
    remarks: str = Field(default="", max_length=300)

    @field_validator("month")
    @classmethod
    def _check_month(cls, v: str) -> str:
        val = _clean_text(v)
        if not _MONTH_RE.match(val):
            raise ValueError("month must be YYYY-MM")
        return val

    @field_validator("payment_date")
    @classmethod
    def _check_payment_date(cls, v: str) -> str:
        val = _clean_text(v)
        if not _DATE_RE.match(val):
            raise ValueError("payment_date must be YYYY-MM-DD")
        return val


class LabourHajeriPayload(BaseModel):
    employee_id: str = Field(default="", max_length=40)
    labour_name: str = Field(..., min_length=1, max_length=120)
    mobile_no: str = Field(..., min_length=6, max_length=20)
    date: str
    attendance_type: Literal["full_day", "half_day", "absent"] = "full_day"
    work_performed: str = Field(..., min_length=1, max_length=200)
    daily_wage_inr: float = Field(..., ge=0)
    amount_paid_inr: float = Field(default=0.0, ge=0)
    payment_mode: Literal["Cash", "UPI", "Bank Transfer", "Cheque"] = "Cash"
    remarks: str = Field(default="", max_length=300)

    @field_validator("labour_name", "mobile_no", "work_performed", "remarks", mode="before")
    @classmethod
    def _strip_text(cls, v: str | None) -> str:
        return _clean_text(v)

    @field_validator("date")
    @classmethod
    def _check_date(cls, v: str) -> str:
        val = _clean_text(v)
        if not _DATE_RE.match(val):
            raise ValueError("date must be YYYY-MM-DD")
        return val


class LabourPaymentPayload(BaseModel):
    employee_id: str = Field(..., min_length=1)
    payment_date: str
    amount_inr: float = Field(..., gt=0)
    payment_mode: Literal["Cash", "UPI", "Bank Transfer", "Cheque"] = "Cash"
    reference_no: str = Field(default="", max_length=80)
    remarks: str = Field(default="", max_length=300)

    @field_validator("payment_date")
    @classmethod
    def _check_date(cls, v: str) -> str:
        val = _clean_text(v)
        if not _DATE_RE.match(val):
            raise ValueError("payment_date must be YYYY-MM-DD")
        return val
