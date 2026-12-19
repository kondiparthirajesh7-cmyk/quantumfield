"""Defensive CSV ingestion for CBOM inventories.

Two classes of failure are distinguished:

* **File-level** problems (wrong encoding, oversize, missing/duplicate columns,
  broken CSV quoting) make the whole file unusable and raise ``CBOMParseError``.
* **Row-level** problems (bad enum value, non-numeric years, ragged rows) are
  collected as ``RowError`` so one bad row does not discard a 10k-row inventory.
  In ``strict`` mode any row error escalates to ``CBOMParseError``.
"""

from __future__ import annotations

import csv
import io
import re
from typing import Any

from pydantic import ValidationError

from quantumshield.config import get_settings
from quantumshield.schemas.cbom import CBOM_FIELDS, CBOMEntry, ParseResult, RowError

_MAX_FIELD_CHARS = 10_000
_MAX_REPORTED_ERRORS = 1_000

# Common spellings seen in exported spreadsheets -> canonical field name.
_HEADER_ALIASES: dict[str, str] = {
    "application": "app_name",
    "application_name": "app_name",
    "app": "app_name",
    "system": "app_name",
    "algo": "algorithm",
    "cipher": "algorithm",
    "usecase": "use_case",
    "usage": "use_case",
    "sensitivity": "data_sensitivity",
    "data_classification": "data_sensitivity",
    "classification": "data_sensitivity",
    "retention": "retention_years",
    "retention_period_years": "retention_years",
    "migration_years": "migration_estimate_years",
    "migration_estimate": "migration_estimate_years",
    "migration_time_years": "migration_estimate_years",
    "criticality": "business_criticality",
    "owner": "owner_team",
    "team": "owner_team",
    "status": "migration_status",
}


class CBOMParseError(ValueError):
    """The CSV cannot be processed. ``errors`` carries row detail in strict mode."""

    def __init__(self, message: str, errors: list[RowError] | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.errors = errors or []


def _normalise_header(raw: str) -> str:
    key = re.sub(r"[\s\-./]+", "_", raw.strip().lower()).strip("_")
    return _HEADER_ALIASES.get(key, key)


def _decode(data: bytes) -> str:
    if b"\x00" in data:
        raise CBOMParseError("File contains NUL bytes; it looks binary (is it an .xlsx?). Export as CSV (UTF-8).")
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise CBOMParseError(
            f"File is not valid UTF-8 (invalid byte at offset {exc.start}). Re-export the CSV as UTF-8."
        ) from None


def _detect_dialect(sample: str) -> type[csv.Dialect] | csv.Dialect:
    try:
        return csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except csv.Error:
        return csv.excel


def parse_cbom_csv(data: bytes | str, *, strict: bool = False) -> ParseResult:
    settings = get_settings()

    raw_size = len(data.encode("utf-8") if isinstance(data, str) else data)
    if raw_size == 0:
        raise CBOMParseError("File is empty.")
    if raw_size > settings.max_csv_bytes:
        raise CBOMParseError(f"File is {raw_size} bytes; the limit is {settings.max_csv_bytes} bytes.")

    text = data if isinstance(data, str) else _decode(data)
    if not text.strip():
        raise CBOMParseError("File contains no data.")

    # Excel writes a "sep=;" hint as the first line; honour it and skip that line.
    excel_sep = re.match(r"sep=(.)\s*(?:\r\n|\n|\r)", text)
    dialect: Any
    if excel_sep:
        dialect = csv.excel
        reader = csv.reader(io.StringIO(text, newline=""), dialect, delimiter=excel_sep.group(1), strict=True)
        next(reader, None)
    else:
        dialect = _detect_dialect(text[:8192])
        reader = csv.reader(io.StringIO(text, newline=""), dialect, strict=True)

    try:
        return _parse_rows(reader, strict=strict, max_rows=settings.max_csv_rows)
    except csv.Error as exc:
        raise CBOMParseError(f"Malformed CSV near line {reader.line_num}: {exc}") from None


def _parse_rows(reader: Any, *, strict: bool, max_rows: int) -> ParseResult:
    header_row = next(reader, None)
    while header_row is not None and not any(cell.strip() for cell in header_row):
        header_row = next(reader, None)
    if header_row is None:
        raise CBOMParseError("File has no header row.")

    header = [_normalise_header(h) for h in header_row]
    duplicates = sorted({h for h in header if h and header.count(h) > 1})
    if duplicates:
        raise CBOMParseError(f"Duplicate column(s) after normalisation: {', '.join(duplicates)}.")
    missing = [f for f in CBOM_FIELDS if f not in header]
    if missing:
        raise CBOMParseError(
            f"Missing required column(s): {', '.join(missing)}. Expected header: {','.join(CBOM_FIELDS)}."
        )

    warnings: list[str] = []
    unknown = [raw for raw, norm in zip(header_row, header) if norm and norm not in CBOM_FIELDS]
    if unknown:
        warnings.append(f"Ignored unrecognised column(s): {', '.join(unknown)}.")

    index = {name: header.index(name) for name in CBOM_FIELDS}
    entries: list[CBOMEntry] = []
    errors: list[RowError] = []
    total = invalid = 0

    for row in reader:
        if not any(cell.strip() for cell in row):
            continue
        total += 1
        if total > max_rows:
            raise CBOMParseError(f"File exceeds the limit of {max_rows} data rows.")
        line = reader.line_num

        result = _validate_row(row, header, index, line)
        if isinstance(result, CBOMEntry):
            entries.append(result)
            continue
        invalid += 1
        if len(errors) < _MAX_REPORTED_ERRORS:
            errors.extend(result)

    if total == 0:
        raise CBOMParseError("File has a header but no data rows.")
    if len(errors) >= _MAX_REPORTED_ERRORS:
        warnings.append(f"Error list truncated to the first {_MAX_REPORTED_ERRORS} errors.")
    if strict and invalid:
        raise CBOMParseError(f"{invalid} of {total} row(s) failed validation (strict mode).", errors)

    return ParseResult(
        entries=entries,
        errors=errors,
        warnings=warnings,
        total_rows=total,
        valid_rows=len(entries),
        invalid_rows=invalid,
    )


def _validate_row(
    row: list[str], header: list[str], index: dict[str, int], line: int
) -> CBOMEntry | list[RowError]:
    oversized = next((i for i, cell in enumerate(row) if len(cell) > _MAX_FIELD_CHARS), None)
    if oversized is not None:
        column = header[oversized] if oversized < len(header) else None
        return [RowError(line=line, column=column, message=f"Field exceeds {_MAX_FIELD_CHARS} characters.")]
    if len(row) != len(header):
        return [
            RowError(
                line=line,
                message=f"Row has {len(row)} field(s) but the header has {len(header)}; check for unquoted commas.",
            )
        ]

    record = {name: row[i] for name, i in index.items()}
    try:
        return CBOMEntry.model_validate(record)
    except ValidationError as exc:
        out: list[RowError] = []
        for err in exc.errors(include_url=False):
            column = str(err["loc"][0]) if err["loc"] else None
            value = record.get(column) if column else None
            out.append(RowError(line=line, column=column, value=value, message=_clean_message(err["msg"])))
        return out


def _clean_message(msg: str) -> str:
    # Pydantic prefixes custom ValueErrors with "Value error, ".
    return msg.removeprefix("Value error, ")
