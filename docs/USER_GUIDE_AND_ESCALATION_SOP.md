# Monthly reporting · Operator checklist

**Synthetic records only.** These are proposed handoffs for a demonstration. The workspace sends no alerts. Use the site's emergency procedure for immediate danger.

## Daily intake

1. Save the session JSON. Check the active dataset, period and UTC+8 cutoff. In **02 Data Quality & BI**, download the template. A valid CSV replaces the active dataset and inherits its period.
2. Keep all 24 headers once, use UTF-8 and separate diary items with a vertical bar. Check IDs, dates, approvals and reinspection links. Import and inspect any reported lines. A failed batch leaves active data unchanged.
3. Clear filters. Reconcile eligible plus excluded IDs to total rows. Inspect each flag and its source. Log ID, rule, owner, action and retest result separately. One ID may carry several flags.

## Escalation and closure

| Priority | Who checks and when | Close only when |
|---|---|---|
| High · invalid field, duplicate, chain/date error or late approval | Digital Engineer checks fields and IDs immediately. Site Agent checks links, dates and delays. Notify Project Manager before issue if totals are disputed. | Corrected batch passes preflight or late approval stays excluded with documented follow-up. Rerun affected queries. Never backdate. |
| Medium · WIP or outside period | Site Agent checks at intake. Raise unresolved coverage gaps to Project Manager at cutoff. | Recheck period and approval or record deferral. Confirm excluded IDs are absent from claims. |
| Info · later closure | Site Safety Officer compares raw dates with the snapshot at review. Escalate overdue exposure to Site Agent and Project Manager immediately. | Verify open status at cutoff and follow up closure in the later period. Clearing a data flag does not close a hazard. |

## Month-end release

Check first requests separately from repeat events. Compare due dates with closure or report date. In **03 Draft & Review**, inspect every citation and wording change. Reverify edited claims. Confirm only after review. Save Word and matching session JSON together. Retain the fingerprint and download all four BI files from the same dataset.

| Symptom | Recovery |
|---|---|
| Import stops | Check quotes at the first reported line, required fields, 10 MiB and 10,000-row limits. Retry the full batch. |
| Register and export differ | Clear filters. Downloads include excluded rows. Use snapshot eligibility for report counts. |
| Confirm or Word disabled | Exit the read-only sample. Resolve claim errors, verify again and select a confirmed version. |
| Fingerprint mismatch | Stop issue. Restore the matching session and version, then re-export and verify. |
