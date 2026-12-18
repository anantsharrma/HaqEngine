# Measuring scheme screening

Run python scripts/evaluate.py with JSON Lines on standard input. Keep real outcomes outside Git and CI. Use a random case_id, scheme slug, evidence (public rule URL), reviewed_on (ISO date), independent (true after independent adjudication), eligible (boolean) and prediction (possible, excluded, review or missing). Never include a real account ID, name, document, recording or household profile.

Freeze the revision and rule dates before sampling. Sample independently across states, language groups, schemes, thresholds and negative cases. Reviewers must determine eligibility from the applicable official rules without seeing predictions. Resolve disputed labels separately. Record a prediction for every sampled person and scheme, including missing results. Never train or tune against the held-out set.

The evaluator reports per-scheme and overall metrics. Abstentions count against accuracy. Unresolved eligible cases reduce recall. The Wilson interval assumes independent observations. For multiple cases from the same family or correlated schemes, use cluster-aware intervals before drawing conclusions.

This measures screening only. Measure discovery recall separately against a dated official list of notices. Portal uptime, page fingerprints, rule fixtures, document recognition and approval rates are different measurements. A passing synthetic test does not demonstrate a 99% field accuracy rate.
