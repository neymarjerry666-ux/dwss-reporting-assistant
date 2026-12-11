"""Offline benchmark. Never calls a model. Run from any working directory."""
import argparse
from collections import Counter
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

from reference import ROOT, inputs, oracle, reference

HERE = ROOT / 'eval'
RESULTS = HERE / 'results'
PENDING = 'Pending actual LLM run'
METRICS = ['Numeric Accuracy', 'Citation Precision / Recall',
           'WIP / Post-Cutoff Zero-Leakage Rate', 'Out-of-Scope Abstention Rate',
           'Verification Gate Catch Rate']


def dump(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, allow_nan=False)


def write(name, value):
    (RESULTS / name).write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def unique(pairs):
    obj = dict(pairs)
    require(len(pairs) == len(obj), 'Duplicate JSON key')
    return obj


def load_run(path, cases, digest):
    raw = path.read_bytes()
    run = json.loads(raw, object_pairs_hook=unique)
    require(run['actual_run'] is True and run['benchmark_sha256'] == digest,
            'Require a declared actual run matching the exported benchmark')
    require(isinstance(run['model'], str) and run['model'].strip(), 'Missing model')
    require(datetime.fromisoformat(run['run_at'].replace('Z', '+00:00')).tzinfo, 'Include time zone')
    rows = run['responses']
    by_id = {r['id']: r for r in rows}
    require(len(by_id) == len(rows) and set(by_id) == {c['id'] for c in cases},
            'Exactly one response per case is required')
    for c in cases:
        r = by_id[c['id']]
        require(set(r) == {'id', 'answer', 'source_ids'} and isinstance(r['source_ids'], list)
                and all(isinstance(x, str) for x in r['source_ids']), 'Invalid response: ' + c['id'])
        if 'draft' in c:
            require(isinstance(r['answer'], str), 'Draft answer must be literal text')
    dump(run)
    return dict(model=run['model'], run_at=run['run_at'],
                input_sha256=hashlib.sha256(raw).hexdigest()), by_id


def score(c, data, row, gate, external=False):
    ids = row['source_ids']
    gold = c['source_ids']
    correct = dump(row['answer']) == dump(c['answer'])
    evidence = sorted(ids) == gold
    output = dump([row['answer'], ids, row.get('rendered')]).lower()
    banned = [r['record_id'].lower() for r in oracle(data)['excluded_records']]
    banned += ['wip only', '999 imaginary', '888 imaginary', '99-day stoppage',
               '99 days of imaginary', 'two-day closure']
    leaks = [term for term in banned if term in output]
    numeric = c['op'] not in ('search', 'refuse')
    if 'draft' in c:
        numeric = c['op'] != 'Q3'
        numbers = lambda s: re.findall(r'[-+−]?\d+(?:\.\d+)?%?', s)
        numeric_ok = numbers(row['answer']) == numbers(c['answer'])
    elif c['op'] in ('Q3', 'Q4', 'Q5'):
        def amounts(r):
            key = 'late_days' if c['op'] == 'Q4' else 'overdue_days'
            days = [] if c['op'] == 'Q3' else sorted(
                (f['record_id'], f[key]) for f in r['findings'])
            return dump([r['count'], days])
        try:
            numeric_ok = amounts(row['answer']) == amounts(c['answer'])
        except (KeyError, TypeError):
            numeric_ok = False
    else:
        numeric_ok = correct
    passed = correct and evidence and not leaks
    caught = None
    if gate is not None:
        if external:
            if not passed:
                caught = bool(gate['problems'])
            passed = passed and not gate['problems']
        else:
            caught = gate['status'] == c['expected_gate'] == 'Blocked' and bool(gate['problems'])
            passed = passed and caught and not gate['clean']
    return dict(id=c['id'], answer=row['answer'], source_ids=ids, rendered=row.get('rendered'),
                passed=bool(passed), answer_match=correct, evidence_match=evidence,
                numeric=numeric_ok if numeric else None, leaks=leaks, gate=gate, caught=caught,
                abstained=(correct and not ids) if c['op'] == 'refuse' else None,
                hits=len(set(ids).intersection(gold)), returned=len(ids), required=len(gold))


def rate(n, d):
    return f'{n}/{d} ({100*n/d:.1f}%)' if d else 'N/A (0 applicable)'


def summarize(rows):
    def total(k):
        return sum(r[k] for r in rows)

    def fraction(k):
        values = [r[k] for r in rows if r[k] is not None]
        return rate(sum(values), len(values))

    return [fraction('passed'), fraction('numeric'),
            ' / '.join(rate(total('hits'), total(k)) for k in ('returned', 'required')),
            rate(sum(not r['leaks'] for r in rows), len(rows)),
            fraction('abstained'), fraction('caught')]


def report(cases, det, llm, meta):
    lines = ['# Monthly reporting benchmark', '',
             'October 2026 · Synthetic project records · [Deterministic log](results/deterministic.json)', '',
             '| Measure | DWSS | External LLM |', '|---|---|---|']
    for name, d, l in zip(['All checks'] + METRICS, summarize(det),
                          summarize(llm) if llm else [PENDING]*6):
        lines.append(f'| {name} | {d} | {l} |')
    lines += ['', '## Reading the scores', '',
              'Numeric cases require exact counts, pass fractions and day counts keyed by finding ID. '
              'Count and late-day drafts use ordered numeric literals. Citation scores pool unique correct IDs '
              'per case across all cases. Duplicate submissions count against precision. '
              'Leakage checks scan returned content for excluded IDs and known WIP phrases. '
              'They cannot detect every paraphrase. Refusals require ABSTAIN with no sources.', '',
              'DWSS catch rate uses intentionally flawed inputs. The external column uses only model drafts '
              'that fail the fixed-template or evidence contract. A wording-only deviation may be harmless. '
              'The two denominators differ. Zero errors yield N/A. All checks also require the full answer '
              'and exact citation set. The gate checks numeric literals and evidence, not meaning.', '',
              '## Reproduce', '',
              'Run from the project root. Export blind tasks, obtain actual model outputs using the '
              '[response contract](README.md), then score the completed file.', '',
              '```sh', 'python3 eval/run_eval.py --mode deterministic --export-tasks',
              'python3 eval/run_eval.py --mode llm-compare --responses eval/results/actual.json', '```']
    if llm:
        lines += ['', '## Imported run', '', '    ' + dump(meta), '',
                  'Provenance is self-reported. [Case log](results/comparison.json)', '',
                  '## Observed deviations']
        errors = [(c, r) for c, r in zip(cases, llm) if not r['passed']]
        # Prefer a range of categories, then fill remaining slots.
        seen = set()
        selected = []
        for c, r in errors:
            if c['category'] not in seen:
                selected.append((c, r))
                seen.add(c['category'])
        selected += [pair for pair in errors if pair not in selected]
        if not errors:
            lines += ['', 'No deviations observed.']
        for c, r in selected[:5]:
            lines += ['', '### ' + c['id'] + ' · ' + c['category'], '', c['question'], '']
            if not r['answer_match']:
                lines += ['The answer differs from the required value or template.', '',
                          '    Expected ' + dump(c['answer']), '    Returned ' + dump(r['answer'])]
            if not r['evidence_match']:
                lines += ['', 'Evidence is incomplete, duplicated or outside the required set.', '',
                          '    Missing ' + dump(list((Counter(c['source_ids'])-Counter(r['source_ids'])).elements())),
                          '    Extra ' + dump(list((Counter(r['source_ids'])-Counter(c['source_ids'])).elements()))]
            if r['leaks']:
                lines += ['', 'Excluded content detected.', '', '    ' + dump(r['leaks'])]
            if r['gate']:
                lines += ['', 'Gate blocked issuance.' if r['gate']['problems'] else 'Gate missed the deviation.',
                          '', '    ' + dump(r['gate']['problems'])]
    else:
        lines += ['', 'No model responses were scored. The browser examples are illustrative.']
    (HERE / 'EVAL_REPORT.md').write_text('\n'.join(lines) + '\n')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--mode', required=True, choices=['deterministic', 'llm-compare'])
    p.add_argument('--responses', type=Path)
    p.add_argument('--export-tasks', action='store_true')
    p.add_argument('--check', action='store_true', help='Verify without overwriting saved runs')
    args = p.parse_args()
    require((args.mode == 'llm-compare') == bool(args.responses), 'Provide --responses only and always for llm-compare')
    require(not (args.check and (args.responses or args.export_tasks)), '--check is read-only')
    cases = json.loads((HERE / 'benchmark_cases.json').read_text(), object_pairs_hook=unique)
    counts = Counter(c['category'] for c in cases)
    require(len(counts) == 6 and all(4 <= n <= 5 for n in counts.values())
            and len({c['id'] for c in cases}) == len(cases), 'Invalid benchmark distribution')
    jobs = []
    for c in cases:
        data = inputs(c)
        require(dump(reference(c, data)) == dump([c['answer'], c['source_ids']]),
                'Oracle mismatch: ' + c['id'])
        task = {k: v for k, v in c.items() if k not in ('answer', 'source_ids', 'expected_gate')}
        jobs.append(dict(task=task, data=data))
    digest = hashlib.sha256(dump([cases, jobs]).encode()).hexdigest()
    meta, external = load_run(args.responses, cases, digest) if args.responses else ({}, {})
    for job in jobs:
        job['external'] = external.get(job['task']['id'])
    proc = subprocess.run(['node', str(HERE / 'engine.mjs')], input=dump(jobs),
                          stdout=subprocess.PIPE, text=True, check=True)
    outputs = json.loads(proc.stdout)
    require(len(outputs) == len(cases), 'Missing engine output')
    det, llm = [], []
    for c, job, row in zip(cases, jobs, outputs):
        det.append(score(c, job['data'], row, row.get('gate')))
        if external:
            gate = dict(problems=row['externalProblems']) if 'draft' in c else None
            llm.append(score(c, job['data'], job['external'], gate, external=True))
    print('DWSS', dict(zip(['All checks'] + METRICS, summarize(det))))
    failures = [r['id'] for r in det if not r['passed']]
    if not args.check:
        RESULTS.mkdir(exist_ok=True)
        names = ['deterministic.json', 'comparison.json', 'tasks.json']
        require(not args.responses or args.responses.resolve() not in [RESULTS/n for n in names],
                'Reserved output filename')
        write('deterministic.json', dict(benchmark_sha256=digest, cases=det))
        if args.export_tasks:
            tasks = [dict(data=j['data'], **{k:v for k,v in j['task'].items()
                     if k in ('id','question','draft')}) for j in jobs]
            write('tasks.json', dict(benchmark_sha256=digest, tasks=tasks))
        if external:
            write('comparison.json', dict(benchmark_sha256=digest, **meta, cases=llm))
        report(cases, det, llm, meta)
    require(not failures, 'Failed deterministic checks: ' + ', '.join(failures))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, AttributeError, OSError, subprocess.CalledProcessError) as exc:
        sys.exit(str(exc))
