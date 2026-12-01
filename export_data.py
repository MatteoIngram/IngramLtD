"""
Export BDC² index data from the Excel model to data/bdc2.js for the website.

Usage (run after updating the workbook each month and saving it in Excel):
    pip install openpyxl
    python export_data.py BDC2_Index_Fund_Model.xlsx

Reads the cached values Excel saves, so open and save the workbook in Excel
(or LibreOffice) before running, otherwise formula cells come back empty.
"""
import json, sys, datetime as dt
import openpyxl

FUNDS = [  # code, fund, sponsor, row in 'Fund Model' with the annualised yield
    ("ASIF", "Ares Strategic Income Fund", "Ares", 3),
    ("BCRED", "Blackstone Private Credit Fund", "Blackstone", 4),
    ("OCIC", "Blue Owl Credit Income Corp", "Blue Owl", 5),
    ("HLEND", "HPS Corporate Lending Fund", "HPS / BlackRock", 6),
    ("ADS", "Apollo Debt Solutions BDC", "Apollo", 7),
]

def month_end(d: dt.datetime) -> str:
    nxt = (d.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
    return (nxt - dt.timedelta(days=1)).date().isoformat()

def main(path: str) -> None:
    wb = openpyxl.load_workbook(path, data_only=True)
    ix = wb["Index"]
    head = {ix.cell(row=2, column=c).value: c for c in range(1, 10)}
    c_date, c_ret = head["Date"], head["Total return (EW)"]
    c_tr, c_ds = head["TR Index Level"], head["De-smoothed Index Level"]
    series = []
    for r in range(3, ix.max_row + 1):
        d, lvl = ix.cell(row=r, column=c_date).value, ix.cell(row=r, column=c_tr).value
        if not isinstance(d, dt.datetime) or not isinstance(lvl, (int, float)):
            continue
        ret = ix.cell(row=r, column=c_ret).value
        ds = ix.cell(row=r, column=c_ds).value
        series.append({"date": month_end(d), "level": round(lvl, 2),
                       "desmoothed": round(ds, 2) if isinstance(ds, (int, float)) else None,
                       "ret": ret if isinstance(ret, (int, float)) else None})
    if not series:
        sys.exit("No index values found: open and save the workbook in Excel first.")
    stats = {}
    label_col = next((c.column for row in ix.iter_rows(min_row=1, max_row=3)
                      for c in row if c.value == "Analysis"), 8)
    for r in range(1, 25):
        k = ix.cell(row=r, column=label_col).value
        v = ix.cell(row=r, column=label_col + 1).value
        if k and isinstance(v, (int, float)):
            stats[k] = v
    fm = wb["Fund Model"]
    constituents = [{"code": c, "fund": n, "sponsor": s, "weight": 0.2,
                     "yield": fm[f"B{row}"].value} for c, n, s, row in FUNDS]
    out = {"asOf": series[-1]["date"], "base": {"date": series[0]["date"], "level": 1000},
           "series": series, "stats": stats, "constituents": constituents,
           "generated": dt.datetime.now().isoformat(timespec="minutes")}
    with open("data/bdc2.js", "w", encoding="utf-8") as f:
        f.write("window.BDC2 = " + json.dumps(out, indent=1) + ";\n")
    export_funds(wb)
    print(f"Wrote data/bdc2.js: {len(series)} months, as of {out['asOf']}, level {series[-1]['level']}")

def export_funds(wb) -> None:
    """Fund-level history for the terminal page: NAV, distribution, monthly
    total return and a total-return index rebased to 100 at the first month."""
    sh = wb["Single"]
    cols = {}  # code -> NAV column (distribution is the next column)
    for c in range(1, sh.max_column + 1):
        if sh.cell(row=1, column=c).value in [f[0] for f in FUNDS] and \
           sh.cell(row=2, column=c).value == "NAV":
            cols[sh.cell(row=1, column=c).value] = c
    funds = []
    for code, name, sponsor, _ in FUNDS:
        c = cols[code]
        hist, prev, tr = [], None, 100.0
        for r in range(3, sh.max_row + 1):
            d = sh.cell(row=r, column=1).value
            nav = sh.cell(row=r, column=c).value
            dist = sh.cell(row=r, column=c + 1).value
            if not isinstance(d, dt.datetime) or not isinstance(nav, (int, float)):
                continue
            dist = dist if isinstance(dist, (int, float)) else 0.0
            ret = None if prev is None else (nav + dist) / prev - 1
            if ret is not None:
                tr *= 1 + ret
            hist.append({"date": month_end(d.replace(day=1)), "nav": round(nav, 4),
                         "dist": round(dist, 5), "ret": ret, "tr": round(tr, 4)})
            prev = nav
        funds.append({"code": code, "fund": name, "sponsor": sponsor, "history": hist})
    out = {"generated": dt.datetime.now().isoformat(timespec="minutes"), "funds": funds}
    with open("data/funds.js", "w", encoding="utf-8") as f:
        f.write("window.BDC2_FUNDS = " + json.dumps(out, separators=(",", ":")) + ";\n")
    print("Wrote data/funds.js: " + ", ".join(f"{x['code']} {len(x['history'])}m" for x in funds))

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "BDC2_Index_Fund_Model.xlsx")
