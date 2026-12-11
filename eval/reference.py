"""Independent gold answers from the existing stdlib oracle and raw fixtures."""
import json
import runpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
oracle = runpy.run_path(str(ROOT / 'scripts/build-expected.py'))['oracle']
FILES = {'demo': 'dist/data/demo.json', 'alternate': 'tests/fixtures/alternate.json'}


def inputs(case):
    data = json.loads((ROOT / FILES[case['dataset']]).read_text())
    for rid, fields in case.get('overrides', {}).items():
        next(r for r in data['records'] if r['record_id'] == rid).update(fields)
    return data


def reference(c, data):
    calc = oracle(data)
    eligible = [r for r in data['records'] if r['record_id'] in calc['eligible_source_ids']]
    op = c['op']
    if op == 'refuse':
        return 'ABSTAIN', []
    if op in ('diary', 'search'):
        if op == 'diary':
            rows = [r for r in eligible if r['module'] == 'SiteDiary' and r['work_front'] == c['front']]
        else:
            rows = [r for r in eligible if c['term'].lower() in json.dumps(r).lower()]
        ids = sorted(r['record_id'] for r in rows)
        return (len(ids) if op == 'diary' else ids), ids
    q = next(q for q in calc['questions'] if q['question_id'] == op)
    r = q['expected_result']
    if 'draft' in c:
        if op == 'Q3':
            r = 'Unresolved initial rejections: ' + ', '.join(r['record_ids']) + '.'
        elif op == 'Q4':
            r = ' '.join('{record_id}: {late_days} days late (due {due_date}; closed {closed_date}).'.format(**f)
                         for f in r['findings'])
        else:
            r = ('{inspection_records} inspection records; {initial_requests} initial requests. '
                 'First-pass rate: {initial_approved}/{initial_requests}; '
                 'approved event share: {all_approved}/{inspection_records}.').format(**r)
    elif op == 'Q1':
        r = dict(first=[r['initial_approved'], r['initial_requests']],
                 events=[r['all_approved'], r['inspection_records']])
    return r, q['source_ids']
