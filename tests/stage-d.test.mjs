import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {publishedSnapshot} from '../dist/core/data.mjs';
import {readJsonFile, sessionText, SESSION_LIMIT, DATA_LIMIT} from '../dist/core/files.mjs';
import {ask, queryData, keywordSearch} from '../dist/core/query.mjs';
import {reportClaims} from '../dist/core/report.mjs';
import {newVersion, verifyClaim, editClaim, createSession, putVersion, validateSession, confirmVersion, exportSnapshot} from '../dist/core/session.mjs';

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const alt = await read('./fixtures/alternate.json');
const input = () => structuredClone(alt);
const id = (data, key) => data.records.find(r => r.record_id === key);
const session = version => putVersion(createSession(version.dataset), version);

test('last eligible millisecond resolves the rejection; one millisecond later does not', () => {
  const d = input(), child = id(d,'ALT-RISC-007');
  child.approved_at = '2026-10-31T15:59:59.999Z';
  assert.deepEqual(queryData(d,'Q3').result.record_ids, []);
  assert.equal(queryData(d,'Q1').result.inspection_records, 6);
  child.approved_at = '2026-10-31T16:00:00.000Z';
  assert.deepEqual(queryData(d,'Q3').result.record_ids, ['ALT-RISC-004']);
  assert.equal(queryData(d,'Q1').result.inspection_records, 5);
});

test('failed reinspection counts as an event/rejection but cannot resolve the initial request', () => {
  const d = input(), child = id(d,'ALT-RISC-003');
  child.inspection_result = 'Rejected';
  assert.deepEqual(queryData(d,'Q2').result.record_ids, ['ALT-RISC-002','ALT-RISC-003','ALT-RISC-004']);
  assert.deepEqual(queryData(d,'Q3').result.record_ids, ['ALT-RISC-002','ALT-RISC-004']);
  assert.equal(queryData(d,'Q1').result.initial_requests,4);
});

test('month boundaries include both business endpoints and exclude previous month and future rows', () => {
  const d = input(), diary = id(d,'ALT-DIARY-001');
  for(const [date, counted] of [['2026-09-30',false],['2026-10-01',true],['2026-10-31',true],['2026-11-01',false]]){
    diary.date=date; diary.approved_at=date+'T00:01:00+08:00';
    assert.equal(publishedSnapshot(d).some(r=>r.record_id===diary.record_id),counted);
  }
});

test('next-month closure stays open at as_of; due today is not overdue and future closure text stays raw only', () => {
  const d = input(), r = id(d,'ALT-SAFE-002');
  Object.assign(r,{closed_date:'2026-11-02',due_date:'2026-10-31',description:'Rectification recorded on 2026-11-02.'});
  assert.deepEqual(queryData(d,'Q5').result.findings,[{record_id:r.record_id,due_date:'2026-10-31',overdue:false,overdue_days:0}]);
  assert.equal(queryData(d,'Q4').result.count,1);
  assert.equal(keywordSearch(d,'Rectification recorded on 2026-11-02').length,0);
  const row=publishedSnapshot(d).find(x=>x.record_id===r.record_id);
  assert.equal(row.closed_date,null); assert.equal(row.business_status,'Open'); assert.equal(row.description,r.finding);
  assert.equal(r.closed_date,'2026-11-02');
  r.due_date='2026-10-30';
  assert.equal(queryData(d,'Q5').result.findings[0].overdue_days,1);
  r.closed_date='2026-10-31';
  assert.equal(queryData(d,'Q5').result.count,0);
  assert.equal(queryData(d,'Q4').result.findings.find(x=>x.record_id===r.record_id).late_days,1);
});

test('out-of-scope filters, malformed fronts and mismatched years cannot fall back to whole-month answers', () => {
  for(const q of ['How many rejected RISC inspections on WF2?', 'What work was recorded on XWF1?', 'How many RISC records in October 2025?', 'What happened on 2026-11-01?'])
    assert.equal(ask(alt,q).supported,false,q);
});
test('no data gives explicit scope and no 0/0 rate', () => {
  const d=input(); d.records=[];
  for(const key of ['Q1','Q3','Q4','Q5']){
    const answer=queryData(d,key);
    assert.match(answer.text,/No eligible/); assert.doesNotMatch(answer.text,/0\/0/);
    assert.deepEqual(answer.source_ids,[]);
  }
});
test('template statistics are stable when the same input records are reordered', () => {
  const d=input(); d.records.reverse(); assert.deepEqual(reportClaims(d),reportClaims(alt));
});
test('promoting a fact without a metric never satisfies a statistic', async()=>{
  let v=newVersion(alt);const c=v.claims.find(x=>x.kind==='Fact');
  v=editClaim(v,c.claim_id,{text:c.text,source_ids:c.source_ids,kind:'Statistic'});
  assert.equal(v.claims.find(x=>x.claim_id===c.claim_id).review_status,'Blocked');
  await assert.rejects(verifyClaim(v,c.claim_id),/Metric/);
});

for(const [name, mutate] of [
  ['text', (v,c)=>{c.text+=' changed';}],
  ['source', (v,c)=>{c.source_ids=['ALT-DIARY-004'];}],
  ['underlying record with same ID', v=>{id(v.dataset,'ALT-DIARY-002').issues=['Changed'];}],
  ['reporting cutoff', v=>{v.dataset.meta.as_of='2026-10-30';v.dataset.meta.snapshot_cutoff='2026-10-30T23:59:59.999+08:00';}],
  ['version ID', v=>{v.version_id='V-new-id';}]
])test('restoring cannot retain a stale verification after changing '+name, async()=>{
  let v=newVersion(alt);const index=v.claims.findIndex(c=>c.kind==='Fact');
  v=await verifyClaim(v,v.claims[index].claim_id);
  mutate(v,v.claims[index]);
  await assert.rejects(validateSession(session(v)));
});

test('confirm guard also catches changed wording after the final review without going through import',async()=>{
  let v=newVersion(alt);for(const c of v.claims)v=await verifyClaim(v,c.claim_id);
  v.claims[0].text+=' changed';await assert.rejects(confirmVersion(v,'test'),/changed/);
});

test('legacy draft resets once, whereas an actual legacy confirmation keeps its original fingerprint',async()=>{
  const old=await read('./fixtures/C-0.1-review-session.json');
  const confirmed=(await validateSession(old)).versions[0];assert.equal((await exportSnapshot(confirmed)).fingerprint,'7b6d60d632432f988b760a1e3c5428d8e32259d71dda114b61a7d541c8772de0');
  const draft=structuredClone(confirmed);delete draft.confirmation;draft.status='Draft';draft.confirmed_at=null;draft.reviewer='';
  const restored=await validateSession(session(draft));assert.ok(restored.versions[0].claims.every(c=>c.review_status!=='Verified'));
  assert.deepEqual(await validateSession(restored),restored);
});

test('file chooser cancellation is distinct from JSON null, malformed JSON and an over-limit file', async()=>{
  assert.equal(await readJsonFile(undefined),undefined);
  assert.equal(await readJsonFile(new Blob(['null'])),null);
  await assert.rejects(readJsonFile(new Blob(['{'])),SyntaxError);
  await assert.rejects(readJsonFile({size:DATA_LIMIT+1}),/10 MB/);
});
test('restorable backup capacity exceeds the dataset cap; oversize sessions fail before live state replacement', async()=>{
  const large={value:'x'.repeat(DATA_LIMIT)};
  const backup=new Blob([sessionText(large)]);
  await assert.rejects(readJsonFile(backup),/10 MB/);
  assert.deepEqual(await readJsonFile(backup,SESSION_LIMIT),large);
  await assert.rejects(readJsonFile({size:SESSION_LIMIT+1},SESSION_LIMIT),/64 MB/);
  assert.throws(()=>sessionText({value:'x'.repeat(SESSION_LIMIT)}),/64 MB/);
});

test('a saved blocked draft can be restored and repaired, but cannot be promoted by relabeling',async()=>{
  const v=newVersion(alt),c=v.claims.find(c=>c.kind==='Fact');
  const blocked=editClaim(v,c.claim_id,{...c,source_ids:['ALT-RISC-006']});
  const backup=JSON.parse(sessionText(session(blocked)));
  const restored=(await validateSession(backup)).versions[0];
  await assert.rejects(verifyClaim(restored,c.claim_id));
  await assert.rejects(exportSnapshot(restored));
  const repaired=editClaim(restored,c.claim_id,c);
  assert.equal((await verifyClaim(repaired,c.claim_id)).claims.find(x=>x.claim_id===c.claim_id).review_status,'Verified');
  backup.versions[0].claims.find(x=>x.claim_id===c.claim_id).review_status='Verified';
  await assert.rejects(validateSession(backup));
});
