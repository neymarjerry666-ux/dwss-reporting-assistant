"""Third calculation directly over the raw JSON using SQLite sets and joins."""
import json
import sqlite3
from pathlib import Path

root=Path(__file__).resolve().parents[1]
q="""
WITH eligible AS (
  SELECT * FROM raw WHERE publication_status='Published' AND date BETWEEN ? AND ?
  AND julianday(approved_at)<=julianday(?)
), r AS (SELECT * FROM eligible WHERE module='RISC'),
s AS (SELECT * FROM eligible WHERE module='Safety')
SELECT (SELECT count(*) FROM eligible),
(SELECT count(*) FROM r), (SELECT count(*) FROM r WHERE reinspection_of IS NULL),
(SELECT count(*) FROM r WHERE reinspection_of IS NULL AND inspection_result='Approved'),
(SELECT count(*) FROM r WHERE inspection_result='Approved'),
(SELECT group_concat(record_id) FROM r parent WHERE parent.reinspection_of IS NULL
 AND inspection_result='Rejected' AND NOT EXISTS
 (SELECT 1 FROM r child WHERE child.reinspection_of=parent.record_id AND child.inspection_result='Approved')),
(SELECT count(*) FROM s), (SELECT count(DISTINCT inspection_id) FROM s),
(SELECT group_concat(record_id || '/' || CAST(julianday(closed_date)-julianday(due_date) AS INTEGER))
 FROM s WHERE closed_date BETWEEN due_date AND ? AND closed_date>due_date),
(SELECT group_concat(record_id || '/' || CAST(julianday(?)-julianday(due_date) AS INTEGER))
 FROM s WHERE (closed_date IS NULL OR closed_date>?) AND due_date<?)
"""
fields='record_id module publication_status date approved_at reinspection_of inspection_result inspection_id due_date closed_date'.split()
for name, expected in [
    ('dist/data/demo.json',(78,40,38,35,37,'RISC-038',7,5,'SAFE-003/5','SAFE-007/3')),
    ('tests/fixtures/alternate.json',(12,5,4,2,3,'ALT-RISC-004',3,2,'ALT-SAFE-001/3,ALT-SAFE-002/5',None))
]:
    db=sqlite3.connect(':memory:')
    data=json.loads((root/name).read_text(encoding='utf-8'))
    m=data['meta']
    db.execute('CREATE TABLE raw ('+', '.join(fields)+')')
    db.executemany('INSERT INTO raw VALUES ('+','.join('?' for _ in fields)+')',
                   ([r.get(f) for f in fields] for r in sorted(data['records'],key=lambda r:r['record_id'])))
    actual=db.execute(q,[m['period_from'],m['as_of'],m['snapshot_cutoff']]+[m['as_of']]*4).fetchone()
    db.close()
    if actual!=expected: raise ValueError((name,actual,expected))
    print(json.dumps({'input':name,'eligible_risc_initial_firstPass_eventPass_unresolved_findings_inspections_late_openOverdue':actual}))
