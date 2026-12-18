// Direct Workers Builds deployments bypass the verified artifact and rollback pipeline.
if (
  !/^[0-9a-f]{40}$/.test(process.env.GITHUB_SHA || "") ||
  process.env.WORKERS_CI ||
  process.env.WORKERS_CI_COMMIT_SHA
) {
  throw Error(
    "Deploy the verified artifact through HaqEngine CD. Use scripts/verify-worker.sh on a packaged candidate for local testing.",
  );
}
