from pathlib import Path

import pytest

from quantumshield.cbom.parser import CBOMParseError, parse_cbom_csv

SAMPLE = Path(__file__).resolve().parent.parent / "samples" / "cbom_sample.csv"
HEADER = "app_name,algorithm,use_case,data_sensitivity,retention_years,migration_estimate_years,business_criticality,owner_team,migration_status"
ROW = "Ledger,RSA-2048,Key Exchange,Restricted,10,4,Mission-Critical,Core,Not Started"


def test_sample_file_parses_cleanly():
    result = parse_cbom_csv(SAMPLE.read_bytes())
    assert result.total_rows == result.valid_rows == 11
    assert result.errors == []


def test_bom_semicolons_aliases_and_loose_enums():
    data = (
        "﻿Application; Algo; Use Case; Sensitivity; Retention; Migration Years; Criticality; Team; Status\n"
        "Ledger; RSA-2048; Key Exchange; restricted; 10; 4.0; mission critical; Core; poc\n"
    ).encode("utf-8")
    result = parse_cbom_csv(data)
    assert result.errors == []
    entry = result.entries[0]
    assert entry.data_sensitivity == "Restricted"
    assert entry.business_criticality == "Mission-Critical"
    assert entry.migration_status == "PoC Stage"
    assert entry.migration_estimate_years == 4


def test_row_errors_are_collected_with_line_numbers():
    data = "\n".join([
        HEADER,
        ROW,
        "Bad1,RSA-2048,Key Exchange,TopSecret,10,4,High,Core,Not Started",
        "Bad2,RSA-2048,Key Exchange,Internal,-1,4.5,High,Core,Not Started",
        "Bad3,RSA-2048,Key Exchange,Internal,10,4,High,Core",
        "",
        ROW,
    ])
    result = parse_cbom_csv(data)
    assert (result.total_rows, result.valid_rows, result.invalid_rows) == (5, 2, 3)
    by_line = {}
    for e in result.errors:
        by_line.setdefault(e.line, []).append(e)
    assert by_line[3][0].column == "data_sensitivity" and by_line[3][0].value == "TopSecret"
    assert {e.column for e in by_line[4]} == {"retention_years", "migration_estimate_years"}
    assert "field(s)" in by_line[5][0].message


def test_strict_mode_rejects_file_with_row_errors():
    with pytest.raises(CBOMParseError) as exc:
        parse_cbom_csv(f"{HEADER}\n{ROW}\nBad,RSA,KX,Nope,1,1,High,T,Migrated\n", strict=True)
    assert exc.value.errors and exc.value.errors[0].line == 3


@pytest.mark.parametrize(
    ("payload", "fragment"),
    [
        (b"", "empty"),
        (b"   \n\n", "no data"),
        (HEADER.encode(), "no data rows"),
        (b"app_name,algorithm\nx,y\n", "Missing required column"),
        ((HEADER + ",App Name\n" + ROW + ",x\n").encode(), "Duplicate column"),
        (b"PK\x03\x04\x00\x00binary", "NUL"),
        ("app_name,é\n".encode("latin-1"), "UTF-8"),
        ((HEADER + '\n"unterminated,RSA-2048,KX,Internal,1,1,High,T,Migrated\n').encode(), "Malformed CSV"),
    ],
)
def test_file_level_failures(payload, fragment):
    with pytest.raises(CBOMParseError, match=fragment):
        parse_cbom_csv(payload)


def test_unknown_columns_produce_warning():
    result = parse_cbom_csv(f"{HEADER},notes\n{ROW},hello\n")
    assert result.valid_rows == 1
    assert any("notes" in w for w in result.warnings)


def test_excel_sep_hint_line_is_honoured_and_line_numbers_stay_physical():
    data = "sep=;\n" + HEADER.replace(",", ";") + "\n" + ROW.replace(",", ";") + "\nBad;RSA;KX;Nope;1;1;High;T;Migrated\n"
    result = parse_cbom_csv(data)
    assert result.valid_rows == 1 and result.errors[0].line == 4


def test_oversized_field_is_a_row_error_not_a_file_error():
    huge = "x" * 10_001
    result = parse_cbom_csv(f"{HEADER}\n{ROW}\n{huge},RSA-2048,KX,Internal,1,1,High,T,Migrated\n")
    assert result.valid_rows == 1 and result.errors[0].column == "app_name"
