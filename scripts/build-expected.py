"""Independent reference calculation: stdlib only; imports no app/generator/query code.

The fixtures are inputs, not expected-answer templates. Assertions below encode the
guide's baseline and the alternate fixture's separately specified scenario.
Human review remains Pending; readable per-question reasons and complete IDs are saved.
"""
import argparse
import json
from datetime import date, datetime
from pathlib import Path

BASE=Path(__file__).resolve().parent.parent
def ids(rows): return sorted(r['record_id'] for r in rows)
def days(end,start): return (date.fromisoformat(end)-date.fromisoformat(start)).days
def oracle(data):
    m=data['meta']; cutoff=datetime.fromisoformat(m['snapshot_cutoff'])
    eligible=[];excluded=[]
    for r in data['records']:
        reasons=[]
        if r['publication_status']!='Published': reasons.append('WIP')
        if not m['period_from']<=r['date']<=m['as_of']: reasons.append('outside_business_period')
        if r['approved_at'] is not None and datetime.fromisoformat(r['approved_at'])>cutoff: reasons.append('approved_after_cutoff')
        if reasons: excluded.append({'record_id':r['record_id'],'reasons':reasons})
        else: eligible.append(r)
    risc=[r for r in eligible if r['module']=='RISC']
    initial=[r for r in risc if r['reinspection_of'] is None]
    rejected=[r for r in risc if r['inspection_result']=='Rejected']
    resolved={r['reinspection_of'] for r in risc if r['inspection_result']=='Approved' and r['reinspection_of'] is not None}
    unresolved=[r for r in initial if r['inspection_result']=='Rejected' and r['record_id'] not in resolved]
    safe=[r for r in eligible if r['module']=='Safety']
    late=[r for r in safe if r['closed_date'] is not None and r['closed_date']<=m['as_of'] and r['closed_date']>r['due_date']]
    opened=[r for r in safe if r['closed_date'] is None or r['closed_date']>m['as_of']]
    on14=[r for r in eligible if r['date']=='2026-10-14']
    wf1=[r for r in eligible if r['work_front']=='WF1']
    wf2=[r for r in eligible if r['work_front']=='WF2' and '2026-10-10'<=r['date']<='2026-10-20']
    questions=[]
    def q(key,prompt,result,sources,reason): questions.append({'question_id':key,'question':prompt,'expected_result':result,'source_ids':ids(sources),'reason':reason})
    q('Q1','How many RISC inspection records and initial requests were there in October?',{
        'inspection_records':len(risc),'initial_requests':len(initial),
        'inspection_record_source_ids':ids(risc),'initial_request_source_ids':ids(initial),
        'initial_approved':sum(r['inspection_result']=='Approved' for r in initial),
        'all_approved':sum(r['inspection_result']=='Approved' for r in risc)},risc,
        'Count eligible RISC rows; initial requests additionally require reinspection_of=null. A reinspection is a separate event, not a version deduplication rule.')
    q('Q2','Which RISC inspections were rejected?',{'record_ids':ids(rejected),'count':len(rejected)},rejected,
        'Eligible RISC with inspection_result=Rejected. Publication status is checked separately.')
    q('Q3','Which rejected RISC has no approved reinspection by month-end?',{'record_ids':ids(unresolved),'count':len(unresolved)},risc,
        'Start with rejected initial requests; remove any whose ID is referenced by an eligible Approved reinspection. The evidence set is ALL eligible RISC, including the search for absent resolutions. WIP and late approvals do not resolve a rejection at the cutoff.')
    q('Q4','Which closed safety findings exceeded their due dates, and by how many days?',{
        'findings':[{'record_id':r['record_id'],'due_date':r['due_date'],'closed_date':r['closed_date'],'late_days':days(r['closed_date'],r['due_date'])} for r in sorted(late,key=lambda r:r['record_id'])],
        'count':len(late)},safe,
        'Require closure on/before as_of and closed_date>due_date. Calendar-day difference; open-overdue findings are excluded from this answer. Source set includes every eligible Safety finding checked.')
    q('Q5','Which safety findings remained open at month-end?',{
        'findings':[{'record_id':r['record_id'],'due_date':r['due_date'],'overdue':r['due_date']<m['as_of'],'overdue_days':max(0,days(m['as_of'],r['due_date']))} for r in sorted(opened,key=lambda r:r['record_id'])],
        'count':len(opened)},safe,
        'No closure by as_of; due_date<as_of means overdue. Calendar-day differences use 2026-10-31, never the computer clock. Empty result still retains the full checked Safety evidence set.')
    q('Q6','What happened on 14 October, and which work front was affected?',{
        'date':'2026-10-14','records':[{'record_id':r['record_id'],'work_front':r['work_front'],'description':r['description'],'issues':r.get('issues',[])} for r in sorted(on14,key=lambda r:r['record_id'])]},on14,
        'Retrieve all eligible records dated 2026-10-14. The diary issues contain the fictional weather/heat interruption; other same-date records are listed without inventing causal links.')
    q('Q7','What work was recorded on WF1 this month?',{
        'work_front':'WF1','record_count':len(wf1),
        'records':[{'record_id':r['record_id'],'module':r['module'],'date':r['date'],'description':r['description'],'works_completed':r.get('works_completed',[])} for r in sorted(wf1,key=lambda r:r['record_id'])]},wf1,
        'All eligible WF1 records, grouped by module when presented. Daily works supply recorded activities; inspections and findings give context, not inferred physical quantities or percentage progress.')
    q('Q8','Show Published records for WF2 between 10 October and 20 October.',{
        'work_front':'WF2','from':'2026-10-10','to':'2026-10-20','count':len(wf2),'record_ids':ids(wf2)},wf2,
        'Apply WF2 and inclusive date boundaries 2026-10-10..2026-10-20 to the already cutoff-filtered Published snapshot.')
    return {'dataset_id':m['dataset_id'],'as_of':m['as_of'],'snapshot_cutoff':m['snapshot_cutoff'],
        'oracle_method':'Independent Python stdlib reference implementation; no imports from application or generator',
        'human_review':'Pending; machine checks are not human sign-off',
        'eligible_source_ids':ids(eligible),'excluded_records':sorted(excluded,key=lambda r:r['record_id']),
        'inventory':{'total':len(data['records']),'published':sum(r['publication_status']=='Published' for r in data['records']),
          'wip':sum(r['publication_status']=='WIP' for r in data['records']),'eligible':len(eligible),
          'eligible_modules':{module:sum(r['module']==module for r in eligible) for module in ['RISC','SiteDiary','Safety']},
          'safety_inspections':len({r['inspection_id'] for r in safe})},'questions':questions}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true',help='Compare with the frozen answers without changing any file.')
    args=parser.parse_args()
    pairs=[('dist/data/demo.json','data/expected-demo.json'),('tests/fixtures/alternate.json','data/expected-alternate.json')]
    for source,target in pairs:
        answer=oracle(json.loads((BASE/source).read_text(encoding='utf-8')))
        q={x['question_id']:x['expected_result'] for x in answer['questions']}
        baseline='BASE' in answer['dataset_id']
        assert (answer['inventory']['total'],answer['inventory']['published'],answer['inventory']['wip'])==((81,78,3) if baseline else (16,14,2))
        assert (q['Q1']['inspection_records'],q['Q1']['initial_requests'],q['Q1']['initial_approved'],q['Q1']['all_approved'])==((40,38,35,37) if baseline else (5,4,2,3))
        assert q['Q2']['record_ids']==(['RISC-036','RISC-037','RISC-038'] if baseline else ['ALT-RISC-002','ALT-RISC-004'])
        assert q['Q3']['record_ids']==(['RISC-038'] if baseline else ['ALT-RISC-004'])
        assert [(x['record_id'],x['late_days']) for x in q['Q4']['findings']]==([('SAFE-003',5)] if baseline else [('ALT-SAFE-001',3),('ALT-SAFE-002',5)])
        assert [x['record_id'] for x in q['Q5']['findings']]==(['SAFE-007'] if baseline else [])
        if baseline: assert q['Q5']['findings'][0]['overdue_days']==3
        if args.check:
            frozen=json.loads((BASE/target).read_text(encoding='utf-8'))
            if answer!=frozen: raise ValueError('Frozen answer differs: '+target)
        else: (BASE/target).write_text(json.dumps(answer,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
        print(json.dumps({'file':target,'inventory':answer['inventory'],'Q1':{k:v for k,v in q['Q1'].items() if not k.endswith('source_ids')},'Q4':q['Q4'],'Q5':q['Q5'],'Q6_source_ids':answer['questions'][5]['source_ids'],'Q7_records':q['Q7']['record_count'],'Q8_records':q['Q8']['count']},ensure_ascii=False))
if __name__=='__main__':main()
