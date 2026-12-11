"""Compute expectations from raw fixtures. Node supplies only the actual results."""
import csv
import io
import json
import subprocess
import sys
from collections import Counter
from datetime import date, datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = """
import {auditDataset} from './dist/core/audit.mjs';
import {powerBIPack} from './dist/core/csv-import.mjs';
import {readFileSync} from 'node:fs';
const d=JSON.parse(readFileSync(0));
console.log(JSON.stringify({summary:auditDataset(d).summary,files:powerBIPack(d)}));
"""
LOCAL = timezone(timedelta(hours=8))
D = date.fromisoformat


def percent(n, total):
    return 100 * n / total if total else None


def metrics(records):
    eligible = sum(r['is_eligible_snapshot'] for r in records)
    lags = [r['approval_lag_days'] for r in records if r['approval_lag_days'] is not None]
    return dict(total=len(records), eligible=eligible, excluded=len(records)-eligible,
                eligible_rate_pct=percent(eligible, len(records)), approved=len(lags),
                avg_approval_lag_days=sum(lags)/len(lags) if lags else None)


def cell(v):
    if v is None:
        return ''
    if isinstance(v, bool):
        return str(v).lower()
    return str(v)


def verify(name, data, downloads=None):
    meta = data['meta']
    end = D(meta['as_of'])
    flags, expected = [], {}
    eligible = []
    for r in data['records']:
        rid = r['record_id']
        day = D(r['date'])
        timestamp = r['approved_at']
        at = datetime.fromisoformat(timestamp.replace('Z', '+00:00')).astimezone(LOCAL) if timestamp else None
        reasons = []
        closed = D(r['closed_date']) if r.get('closed_date') else None
        for hit, rule, severity, field in [
            (r['publication_status']=='WIP','WIP_UNPUBLISHED','Medium','publication_status'),
            (at and at > datetime.fromisoformat(meta['snapshot_cutoff']),'POST_CUTOFF_APPROVAL','High','approved_at'),
            (not D(meta['period_from']) <= day <= end,'OUT_OF_PERIOD_DATE','Medium','date'),
            (closed and closed>end,'POST_ASOF_CLOSURE','Info','closed_date')
        ]:
            if hit:
                flags.append((rid, r['module'], r['work_front'], rule, severity, field))
                if severity != 'Info':
                    reasons.append(rule)
        if not reasons:
            eligible.append(r)
        row = dict(module=r['module'],is_eligible_snapshot=not reasons,exclusion_reason='|'.join(reasons),
                   approval_lag_days=(at.date()-day).days if at else None,
                   is_initial_risc=r['module']=='RISC' and not r['reinspection_of'],
                   safety_late_days=None,safety_open_overdue_days=None)
        if r['module']=='Safety':
            done = closed and closed <= end
            row.update(business_status='Closed' if done else 'Open',closed_date=closed if done else None)
            if not reasons:
                key = 'safety_late_days' if done else 'safety_open_overdue_days'
                row[key] = max(0, ((closed if done else end)-D(r['due_date'])).days)
        expected[rid] = row

    rows = list(expected.values())
    summary = metrics(rows)
    summary['severity'] = {s:sum(f[4]==s for f in flags) for s in ('High','Medium','Info')}
    summary['modules'] = {m:metrics([r for r in rows if r['module']==m]) for m in ('RISC','SiteDiary','Safety')}
    actual = json.loads(subprocess.check_output(['node','--input-type=module','-e',JS],
                        input=json.dumps(data).encode(),cwd=ROOT))
    assert actual['summary']==summary, (name, actual['summary'], summary)

    def table(key):
        filename = 'dwss_'+key+'.csv'
        text = actual['files'][filename]
        assert text.startswith('\ufeff')
        if downloads:
            assert (downloads / filename).read_bytes()==text.encode(), filename
        return list(csv.DictReader(io.StringIO(text[1:], newline='')))

    clean = table('records_clean')
    assert Counter(r['record_id'] for r in clean)==Counter(expected.keys())
    for row in clean:
        for k,v in expected[row['record_id']].items():
            assert row[k]==cell(v), (name,row['record_id'],k,row[k],v)
    issues = table('quality_issues')
    keys = ('record_id','module','work_front','rule_code','severity','field')
    assert Counter(tuple(r[k] for k in keys) for r in issues)==Counter(flags)
    assert len(set(r['issue_id'] for r in issues))==len(flags)
    assert all(r['message'] and r['recommended_action'] and r['escalation_role'] for r in issues)
    events = [r for r in eligible if r['module']=='RISC']
    first = [r for r in events if not r['reinspection_of']]
    passed = [r for r in events if r['inspection_result']=='Approved']
    resolved = {r['reinspection_of'] for r in passed}
    kpi, = table('kpi_summary')
    assert kpi.pop('as_of')==meta['as_of']
    assert {k:float(v) if v else None for k,v in kpi.items()}==dict(
        risc_first_pass_pct=percent(sum(r in passed for r in first),len(first)),
        risc_event_pass_pct=percent(len(passed),len(events)),
        unresolved_rejections=sum(r not in passed and r['record_id'] not in resolved for r in first),
        safety_closed_late=sum(bool(r['safety_late_days']) for r in rows),
        safety_open_overdue=sum(bool(r['safety_open_overdue_days']) for r in rows),
        eligible_rate_pct=summary['eligible_rate_pct'])
    fronts = table('workfront_summary')
    assert Counter(r['work_front'] for r in fronts)==Counter(meta['work_fronts'].keys())
    for f in fronts:
        subset = [r for r in eligible if r['work_front']==f['work_front']]
        assert f['work_front_name']==meta['work_fronts'][f['work_front']]
        assert int(f['diary_records'])==sum(r['module']=='SiteDiary' for r in subset)
        assert int(f['risc_rejections'])==sum(r.get('inspection_result')=='Rejected' for r in subset)
        assert int(f['safety_findings'])==sum(r['module']=='Safety' for r in subset)
    print(name, json.dumps(summary), dict(Counter(f[3] for f in flags)), 'zero discrepancies')
    if downloads:
        print('Browser downloads match all four verified CSVs byte for byte.')


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Assertions must be enabled')
    demo = json.loads((ROOT/'dist/data/demo.json').read_text())
    verify('demo',demo,Path(sys.argv[1]) if len(sys.argv)>1 else None)
    verify('alternate',json.loads((ROOT/'tests/fixtures/alternate.json').read_text()))
    next(r for r in demo['records'] if r['module']=='Safety').update(
        closed_date='2026-11-01',business_status='Closed')
    verify('future closure',demo)
