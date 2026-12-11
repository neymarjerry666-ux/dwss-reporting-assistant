"""Independently check the downloaded docx, source-to-anchor mapping and session."""
import argparse
import hashlib
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree as ET

NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
W = '{' + NS['w'] + '}'
SECTIONS = ['Executive summary', 'Recorded works progress', 'RISC inspections', 'Site safety']

def normalized(x, key=None):
    if isinstance(x, list):
        if key == 'records':
            x = sorted(x, key=lambda r: r['record_id'].encode('utf-16be'))
        return [normalized(item) for item in x]
    if isinstance(x, dict):
        return {k: normalized(x[k], k) for k in sorted(x, key=lambda k:k.encode('utf-16be'))}
    return x

def sha(x):
    raw = json.dumps(normalized(x), ensure_ascii=False, separators=(',', ':'))
    return hashlib.sha256(raw.encode()).hexdigest()

def texts(node):
    return ''.join(n.text or '' for n in node.iter(W+'t'))

def field_value(value):
    if value is None: return 'null'
    if isinstance(value, list): return ' | '.join(value)
    return str(value)

def check_pair(docx, session):
    s = json.loads(session.read_text(encoding='utf-8'))
    version = next(v for v in s['versions'] if v['version_id']==s['current_version_id'])
    snap = version['confirmation']['snapshot']
    digest = version['confirmation']['fingerprint']
    meta, claims = snap['dataset']['meta'], snap['claims']
    checks = {}
    checks['session, selected version, fixed snapshot and SHA-256 agree'] = (
        snap['status']=='Confirmed' and s['dataset']==snap['dataset'] and
        {k:v for k,v in version.items() if k!='confirmation'} ==
        {k:v for k,v in snap.items() if k!='canonicalization_version'} and sha(snap)==digest)
    if snap['app_version'] in ('D-1.0','DWSS-2.0'):
        def matches_review(c):
            event = next(e for e in reversed(snap['events']) if e.get('claim_id')==c['claim_id'] and e['type'] in ('Edited','Verified','Reopened','Deleted'))
            content = {k:v for k,v in c.items() if k!='review_status'}
            return c['review_status']=='Verified' and event['type']=='Verified' and event['reviewed_sha256']==sha({
                'version_id':snap['version_id'], 'mode':snap['mode'], 'dataset':snap['dataset'], 'claim':content})
        checks['each last review binds exactly these words, sources, data and version'] = all(map(matches_review,claims))
    records = {r['record_id']:r for r in snap['dataset']['records']}
    used = {key for c in claims for key in c['source_ids']}
    checks['eligible publication, business date and approval instant for every used source'] = all(
        records[k]['publication_status']=='Published' and meta['period_from']<=records[k]['date']<=meta['as_of']
        and datetime.fromisoformat(records[k]['approved_at'])<=datetime.fromisoformat(meta['snapshot_cutoff']) for k in used)
    with zipfile.ZipFile(docx) as z:
        checks['OOXML package CRC and main parts'] = z.testzip() is None and all(
            n in z.namelist() for n in ['[Content_Types].xml','_rels/.rels','word/document.xml','word/styles.xml'])
        for n in z.namelist():
            if n.endswith(('.rels','.xml')): ET.fromstring(z.read(n))
        root = ET.fromstring(z.read('word/document.xml'))
        checks['internal relationships only'] = not any(e.get('TargetMode')=='External'
            for n in z.namelist() if n.endswith('.rels') for e in ET.fromstring(z.read(n)))
    paragraphs = root.findall('w:body/w:p',NS)
    lines = [texts(p) for p in paragraphs]
    start, annex_a, annex_b, appendix = map(lines.index,[SECTIONS[0],'Annex A Usage Summary','Annex B Source and Version Record','Embedded source records'])
    checks['four body sections, then usage and source annexes'] = [t for t in lines[start:annex_a] if t in SECTIONS]==SECTIONS and annex_a<annex_b<appendix
    checks['body project, period, Synthetic label and template mode'] = all(t in lines[:start] for t in [
        meta['project'], 'Synthetic data — fictional project records', meta['period_from']+' to '+meta['as_of']+' | '+snap['version_id'],
        'Template-generated from synthetic records · no live AI call'])
    expected_order = []
    original = []
    anchors = []
    for section in SECTIONS:
        expected_order.append(section)
        for c in (c for c in claims if c['section']==section):
            expected_order.append(c['claim_id']+' · '+c['kind']+' · '+c['generation_method']+': '+c['text']+' '+''.join('['+k+'] ' for k in c['source_ids']))
            original.extend(c['source_ids'])
    checks['exact claim paragraphs, claim order and displayed citation order in body'] = [t for t in lines[start:annex_a] if t] == expected_order
    for p in paragraphs[start:annex_a]:
        anchors.extend(e.get(W+'anchor') for e in p.findall('w:hyperlink',NS))
    bookmark_ids, end_ids, source_map, details = [], [], {}, {}
    for i,p in enumerate(paragraphs[appendix+1:],appendix+1):
        marks = p.findall('w:bookmarkStart',NS)
        if not marks: continue
        [mark] = marks
        bookmark_ids.append(mark.get(W+'id'))
        end_ids.extend(e.get(W+'id') for e in p.findall('w:bookmarkEnd',NS))
        source_map[mark.get(W+'name')] = lines[i]
        details[lines[i]] = lines[i+1]
    checks['every bookmark has one unique numeric start and matching local end'] = (
        len(set(bookmark_ids))==len(used)==len(bookmark_ids) and bookmark_ids==end_ids and
        all(k.isdecimal() for k in bookmark_ids) and len(root.findall('.//w:bookmarkEnd',NS))==len(used))
    checks['each body hyperlink resolves to the matching labeled source paragraph'] = (
        len(source_map)==len(used) and set(source_map.values())==used and [source_map.get(a) for a in anchors]==original)
    def detail(key):
        r=records[key].copy()
        if r.get('closed_date') and r['closed_date']>meta['as_of']:
            r.update(business_status='Open',closed_date=None,description=r['finding'])
        return '; '.join(k+': '+field_value(v) for k,v in r.items())
    checks['every embedded record has the exact eligible as-of fields and revision'] = set(details)==used and all(details[k]==detail(k) for k in used)
    table=root.find('w:body/w:tbl',NS)
    expected_table=[['Section','Actual content method','Review status']]
    for section in SECTIONS:
        rows=[c for c in claims if c['section']==section]
        methods=' + '.join(dict.fromkeys(c['generation_method'] for c in rows)) or 'No included claims'
        expected_table.append([section,methods,str(len(rows))+' verified claims'])
    checks['Annex A exact section methods, counts, reviewer, cutoff and runtime disclosure'] = (
        [[texts(cell) for cell in row.findall('w:tc',NS)] for row in table.findall('w:tr',NS)]==expected_table and
        any('Runtime model: none' in t for t in lines[annex_a:annex_b]) and
        ('Reviewed claims: %s. Edited included claims: %s. Self-reported reviewer: %s. Confirmed at: %s.' %
        (len(claims),sum(c['edited'] for c in claims),snap['reviewer'],snap['confirmed_at'])) in lines[annex_a:annex_b] and
        ('As-of date: '+meta['as_of']+'. Approval cutoff: '+meta['snapshot_cutoff']+'.') in lines[annex_a:annex_b])
    annex=lines[annex_b:appendix]
    checks['Annex B dataset, version, canonicalization, fingerprint and limits'] = (
        'Snapshot SHA-256: '+digest in annex and any('Dataset ID: '+meta['dataset_id']+'. Version ID: '+snap['version_id'] in t for t in annex)
        and any(snap['canonicalization_version'] in t for t in annex) and any('not an audit certificate' in t for t in annex))
    checks['Annex B metric definitions and complete ordered evidence'] = all(
        c['claim_id']+' · '+c['metric_key']+': '+c['formula']+' Evidence ('+str(len(c['source_ids']))+'): '+', '.join(c['source_ids']) in annex for c in claims if c['kind']=='Statistic')
    history=annex[annex.index('Change and review record')+1:]
    checks['every edit, deletion and review event reproduced in order'] = [json.loads(t) for t in history]==snap['events']
    if snap['app_version'] in ('D-1.0','DWSS-2.0'):
        checks['original wording and sources of edited claims present separately from events'] = all(
            c['claim_id']+' original ('+c['original_kind']+'): '+c['original_text'] in annex and 'Original sources: '+', '.join(c['original_source_ids']) in annex for c in claims if c['edited'])
    return dict(checked_at=datetime.now(timezone.utc).isoformat(), app=snap['app_version'], docx=docx.name,
        bytes=docx.stat().st_size, version=snap['version_id'], fingerprint=digest, claims=len(claims), links=len(anchors),
        embedded=len(used), distinct_numeric_bookmarks=len(set(bookmark_ids)),checks=checks,
        limit='OOXML structure only. Word appearance and navigation require manual checks.')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    for name in ('docx','session'): parser.add_argument(name,type=Path)
    parser.add_argument('report', type=Path, nargs='?')
    args=parser.parse_args()
    report=check_pair(args.docx,args.session)
    if args.report is not None:
        args.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))
    raise SystemExit(0 if all(report['checks'].values()) else 1)
