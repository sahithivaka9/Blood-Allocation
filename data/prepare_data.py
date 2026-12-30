"""Builds blood_banks.csv from the raw 2018 directory.

Usage: python data/prepare_data.py path/to/blood-banks_raw.csv
Source: https://github.com/atmajitg/bloodbanks (blood-banks_raw.csv, 5 April 2018),
a copy of data.gov.in "Blood Bank Directory (updated till last month)".

Bad coordinates, PIN codes and duplicates are deliberately left in place: the
import script handles and reports them.
"""
import csv
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent
COLUMNS = {"source_id": "Sr No", "name": "Blood Bank Name", "state": "State",
           "district": "District", "city": "City", "address": "Address",
           "pincode": "Pincode", "phone": "Contact No", "mobile": "Mobile",
           "helpline": "Helpline", "category": "Category",
           "components_available": "Blood Component Available",
           "service_time": "Service Time", "latitude": "Latitude",
           "longitude": "Longitude"}


def clean(value):
    value = re.sub(r"\s+", " ", value).strip()
    return "" if value.upper() in {"NA", "N/A", "NULL", "-"} else value


def main(source):
    text = Path(source).read_bytes().decode("cp1252", "replace")
    rows = list(csv.reader(text.splitlines(True)))
    header = [h.strip() for h in rows[0]]
    banks = []
    for row in rows[1:]:
        raw = dict(zip(header, row))
        bank = {new: clean(raw[old]) for new, old in COLUMNS.items()}
        # Mobiles are often a named officer's own: keep only as a last resort.
        if any(re.search(r"\d{6}", bank[k]) for k in ("phone", "helpline")):
            bank["mobile"] = ""
        banks.append(bank)

    for name, data in (("blood_banks.csv", banks),):
        with open(OUT / name, "w", newline="", encoding="utf-8") as fh:
            writer = csv.DictWriter(fh, fieldnames=list(data[0]))
            writer.writeheader()
            writer.writerows(data)
        print(f"{name}: {len(data)} rows")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
