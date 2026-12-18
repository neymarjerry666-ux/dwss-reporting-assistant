# Build a monthly progress and data quality dashboard

Use Power BI Desktop with one synthetic export at a time. The browser exports, independent CSV/SQLite totals, Power BI Desktop refresh, and DAX measures (full dataset and `Road widening` slicer) have been verified and reconciled. See the completed [16:9 Power BI Desktop capture](../evidence/p2/powerbi-dashboard.png).

## 1 · Load one reporting period

In **02 Data Quality & BI**, check the dataset and cutoff. Download all four files to an empty folder. Register filters do not limit the export. For a repeatable build, use the [saved baseline CSVs](VERIFICATION_SUMMARY.md#csv-reconciliation). Each file lists its columns in the first row. Do not append months. Record IDs are unique only within a dataset.

For each file choose **Get data → Text/CSV → Transform Data**. Select UTF-8, comma delimiter and quoted line breaks. Promote the first row once, remove automatic type inference and rename the queries exactly as below. Keep all columns. Convert empty numeric, logical and date cells to null before typing. Use a decimal-point locale.

| File → query | Grain and types |
|---|---|
| `dwss_records_clean.csv` → Records | One row per `record_id`, including exclusions. Date for `date`, `due_date`, `closed_date`. True/False for `is_eligible_snapshot`, `is_initial_risc`. Whole number for `revision`, `approval_lag_days`, `safety_late_days`, `safety_open_overdue_days`. |
| `dwss_quality_issues.csv` → Flags | One row per `issue_id`. All text. Keep `severity` separate from the finding severity in Records. |
| `dwss_kpi_summary.csv` → KPI | One row. Date for `as_of`, decimal for `risc_first_pass_pct`, `risc_event_pass_pct`, `eligible_rate_pct`, whole number for `unresolved_rejections`, `safety_closed_late`, `safety_open_overdue`. |
| `dwss_workfront_summary.csv` → Fronts | One row per `work_front`. Whole number for `diary_records`, `risc_rejections`, `safety_findings`. |

Keep remaining fields as text, including IDs, `reinspection_of`, `work_front_name` and the offset-bearing `approved_at`. Preserve protective apostrophes and pipe-separated `exclusion_reason` values. Expanding reasons duplicates records. Use the exported UTC+8 calendar-day differences. Zero means applicable and on time for safety measures. Null means inapplicable.

## 2 · Set filter direction

Close & Apply. In Model view remove inferred relationships and create these active single-direction paths.

```
Fronts[work_front] (1) → (*) Records[work_front]
Records[record_id] (1) → (*) Flags[record_id]
KPI                     disconnected snapshot control
```

Check key uniqueness and unmatched IDs. Avoid a second path to Flags. A flag count can exceed the number of excluded IDs. Invalid batches stop at preflight and never enter these tables. A later closure alone is informational. The export masks it and treats the finding as open at the report date.

Use only **Fronts[work_front_name]** as the page slicer. Disable cross-filtering from detail visuals to cards in **Edit interactions**. Leave all publication, eligibility, date and result filters off the page so denominators and reinspection chains remain intact. Use visual-level eligibility filters on progress detail only. Fronts counts describe that whole front. KPI stays fixed and its percentage columns already use 0–100.

## 3 · Add six card measures and a table filter

Choose **New measure** on Records for each block. Format the two rates as percentages with two decimals, lag as a decimal with two places and counts as integers. Empty denominators stay blank.

```dax
Eligible Published Records =
COALESCE (
    CALCULATE ( COUNTROWS ( Records ), Records[is_eligible_snapshot] = TRUE () ),
    0
)
```

```dax
Data Eligibility % =
DIVIDE ( [Eligible Published Records], COUNTROWS ( Records ) )
```

```dax
RISC First-Pass Rate =
VAR InitialRows =
    FILTER ( Records, Records[is_eligible_snapshot] = TRUE ()
        && Records[module] = "RISC" && Records[is_initial_risc] = TRUE () )
VAR PassedRows = FILTER ( InitialRows, Records[inspection_result] = "Approved" )
RETURN DIVIDE ( COALESCE ( COUNTROWS ( PassedRows ), 0 ), COUNTROWS ( InitialRows ) )
```

```dax
Unresolved RISC Rejections =
VAR EventsInScope =
    FILTER ( Records, Records[is_eligible_snapshot] = TRUE () && Records[module] = "RISC" )
VAR RejectedIDs =
    SELECTCOLUMNS (
        FILTER ( EventsInScope, Records[is_initial_risc] = TRUE ()
            && Records[inspection_result] = "Rejected" ),
        "ID", Records[record_id]
    )
VAR ClearedIDs =
    SELECTCOLUMNS (
        FILTER ( EventsInScope, Records[is_initial_risc] = FALSE ()
            && Records[inspection_result] = "Approved" ),
        "ID", Records[reinspection_of]
    )
RETURN COALESCE ( COUNTROWS ( EXCEPT ( RejectedIDs, ClearedIDs ) ), 0 )
```

```dax
Late Closed Safety Findings =
COALESCE (
    COUNTROWS ( FILTER ( Records, Records[is_eligible_snapshot] = TRUE ()
        && Records[module] = "Safety" && Records[safety_late_days] > 0 ) ),
    0
)
```

```dax
Avg Approval Lag (Days) =
AVERAGE ( Records[approval_lag_days] )
```

Add this helper measure for the safety table. It checks the records in the current filter context.

```dax
Safety Exception Flag =
VAR Exceptions =
    FILTER (
        Records,
        Records[is_eligible_snapshot] = TRUE ()
            && Records[module] = "Safety"
            && ( Records[safety_late_days] > 0 || Records[safety_open_overdue_days] > 0 )
    )
RETURN IF ( COUNTROWS ( Exceptions ) > 0, 1, BLANK () )
```

The gate requires Published status, an in-period business date and approval by cutoff. Only an eligible approved reinspection clears a rejected initial ID. Lag includes every dated approval, even late or out-of-period ones. A finding is late after any positive calendar-day difference under the [prototype definition](../data/field-map.md).

## 4 · Arrange and reconcile

Set the canvas to 16:9. Use a white background, deep teal `#0F4C5C` headings and green `#14594E` progress bars. Pair severity text with red `#A33232` for High, amber `#875300` for Medium and blue `#23577D` for Info.

```
┌ A  Report date (KPI.as_of) · work front · six cards ┐
├ B  Diary entries by front ┬ C  Safety exceptions   ┤
│    Fronts.diary_records   │    ID, due, close, days │
├ D  Quality register · severity, rule, ID, owner    ┤
└ Fixed disclaimer                                   ┘
```

In C include `Records[record_id]` so each row represents one finding. Show both day columns separately without summarization and set dates to plain Date. Drag the helper into **Filters on this visual**, set **Safety Exception Flag is 1** and apply. Remove any separate positive-day filters. Power BI combines those filters with AND, which hides both the late closures and the open overdue findings.

In D use Flags fields `severity`, `rule_code`, `record_id`, `escalation_role` and `recommended_action`. Keep excluded IDs visible.

Clear the slicer. Compare cards with the [baseline KPI row](../evidence/p2/dwss_kpi_summary.csv) and [audit totals](VERIFICATION_SUMMARY.md#csv-reconciliation).

| Eligible | Eligibility | First pass | Unresolved | Late closed | Lag |
|---:|---:|---:|---:|---:|---:|
| 78 of 81 | 96.30% | 35/38 ≈ 92.11% | 1 | 1 | 18/78 ≈ 0.23 days |

Event approval is separately 37/40 (92.50%). Check SAFE-003 closed five days late and SAFE-007 open three days overdue. Select Road widening and check 11 diary entries and three Medium flags. For the alternate pack expect 12 of 16 eligible, five flags across four excluded IDs and lag 45/14 ≈ 3.21 days. Stop on any mismatch. Check file provenance, types and filters before saving the report and capturing the full page.

**Fixed footer**

Synthetic demonstration dataset inspired by HK DEVB DWSS v1.2 workflows · For portfolio demonstration only.
