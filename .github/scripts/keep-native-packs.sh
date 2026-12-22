#!/usr/bin/env bash
# Stops a rerun from replacing the native packages its run has collected.
#
# A release publishes the packages of the `native-packs-<run id>` artifact, and
# a release that failed halfway is retried with the same ones. Building them
# again would put different bytes next to those npm already serves. A run with
# no such artifact has nothing to protect: its earlier attempts waited for an
# approval, were cancelled, or failed before the packages were collected.
#
# Environment: GH_TOKEN, and GITHUB_REPOSITORY, GITHUB_RUN_ID and
# GITHUB_RUN_ATTEMPT as GitHub Actions sets them. Fails when it cannot tell.
set -euo pipefail

if [ "$GITHUB_RUN_ATTEMPT" = 1 ]; then
  exit 0
fi

name="native-packs-$GITHUB_RUN_ID"
count="$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/artifacts?name=$name" --jq .total_count)"
case "$count" in
  0)
    echo "No $name yet: attempt $GITHUB_RUN_ATTEMPT builds the native packages."
    ;;
  '' | *[!0-9]*)
    echo "::error title=Native packages unknown::GitHub did not say whether this run has $name already."
    exit 1
    ;;
  *)
    echo "::error title=Native packages already collected::An earlier attempt of this run collected $name, and a rerun must not replace them. Rerun only the failed jobs, or start a new run with a new commit."
    exit 1
    ;;
esac
