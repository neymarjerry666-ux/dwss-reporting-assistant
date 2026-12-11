import { newVersion, editClaim } from "./core/session.mjs";

export function guardPreview(data, sample) {
  const draft = newVersion(data);
  const original = draft.claims.find(c => c.metric_key === sample.metric_key);
  if (!original) throw new Error("Unknown sample metric.");
  const version = editClaim(draft, original.claim_id, {
    text: sample.text, source_ids: sample.source_ids, kind: "Statistic"
  });
  const claim = version.claims.find(c => c.claim_id === original.claim_id);
  return { version, claim, problems: version.events.at(-1).problems };
}
