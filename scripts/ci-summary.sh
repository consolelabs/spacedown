#!/usr/bin/env bash
# ci-summary.sh - the verdict of one CI run: the "CI summary" job of .github/workflows/ci.yml,
# which the ruleset on main requires. Exit 0 pass, 1 fail. It fails closed: a result it does
# not know, a missing answer or a failed lookup is a fail.
#
# Who runs the Mac checks (docs/dev/testing.md, "Merge checks"):
#
#   change                         Mac checks            what must be green here
#   docs only                      none                  the Linux jobs
#   a pull request from this repo  scripts/mac-check.sh  the Linux jobs, and the status "mac-check"
#                                                        on the exact head, posted by a person who
#                                                        may write to this repo
#   a fork, main, a manual run     the hosted Mac jobs   the Linux jobs, the tests and the build
#
# Environment, all set by the job:
#   CHANGES ACTIONLINT TEST BUILD   results of the jobs (success, failure, cancelled, skipped)
#   CODE       "true" when a file that is not documentation changed
#   OWN_PR     "true" for a pull request whose branch is in this repo
#   HEAD_SHA   the head of the pull request (not the merge commit GitHub makes)
#   REPO       owner/name
#   GH_TOKEN   for gh, read only
#
# ci-summary.sh --changed: the docs filter of the "Changed paths" job. It reads HEAD^1..HEAD (the
# merge commit of a pull request, or the squash commit on main) and prints two lines for the job
# output: code=, and hosted_mac= (whether the hosted Mac jobs run). A run by hand (EVENT is
# workflow_dispatch) or a commit with no parent counts as code.
set -uo pipefail

CONTEXT="mac-check"
pass() { echo "CI summary: pass ($1)"; exit 0; }
fail() { echo "CI summary: $1" >&2; exit 1; }

if [ "${1-}" = --changed ]; then
    code=false
    # --no-renames: a file moved into docs/ also names the place it left.
    if [ "${EVENT-}" = workflow_dispatch ] || ! files="$(git diff --no-renames --name-only HEAD^1 HEAD)"; then
        code=true
    else
        while IFS= read -r f; do
            case "$f" in # not here: README.md, the MCP test reads it, and site/, it has a build and a test
            "" | docs/* | AGENTS.md | CLAUDE.md | CONTRIBUTING.md | LICENSE | .github/ISSUE_TEMPLATE/* | .github/pull_request_template.md) ;;
            *) code=true ;;
            esac
        done <<<"$files"
    fi
    hosted_mac="$code"
    [ "${OWN_PR-}" != true ] || hosted_mac=false
    printf 'code=%s\nhosted_mac=%s\n' "$code" "$hosted_mac"
    exit 0
fi

echo "changes=${CHANGES-} actionlint=${ACTIONLINT-} test=${TEST-} build=${BUILD-} code=${CODE-} own_pr=${OWN_PR-}"
[ "${CHANGES-}" = success ] || fail "the job that reads the changed paths ended '${CHANGES-}'"
[ "${ACTIONLINT-}" = success ] || fail "the workflow lint ended '${ACTIONLINT-}'"

case "${CODE-}" in
false) pass "documentation only: no Mac check is needed" ;;
true) ;;
*) fail "no answer about the changed paths ('${CODE-}')" ;;
esac

if [ "${OWN_PR-}" != true ]; then
    [ "${TEST-}" = success ] || fail "the tests ended '${TEST-}'"
    [ "${BUILD-}" = success ] || fail "the app build ended '${BUILD-}'"
    pass "the hosted Mac jobs are green"
fi

[[ "${HEAD_SHA-}" =~ ^[0-9a-f]{40}$ ]] || fail "no head commit ('${HEAD_SHA-}')"
howto="a maintainer runs: bash scripts/mac-check.sh <number of the pull request>"

# Newest first, so the first line with our name is the one that counts.
found="$(gh api --paginate "repos/$REPO/commits/$HEAD_SHA/statuses?per_page=100" \
    --jq ".[] | select(.context == \"$CONTEXT\") | [.state, .creator.type, .creator.login] | @tsv")" ||
    fail "could not read the statuses of $HEAD_SHA"
[ -n "$found" ] || fail "no '$CONTEXT' status on $HEAD_SHA yet; $howto"
IFS=$'\t' read -r state type login <<<"${found%%$'\n'*}"

[ "$type" = User ] || fail "the '$CONTEXT' status is from '$login' ($type), not from a person who may write here"
right="$(gh api "repos/$REPO/collaborators/$login/permission" --jq .permission)" ||
    fail "could not read what $login may do in $REPO"
case "$right" in
admin | write) ;;
*) fail "the '$CONTEXT' status is from $login, who may not write here ('$right')" ;;
esac
[ "$state" = success ] || fail "the '$CONTEXT' status on $HEAD_SHA is '$state'; fix it, push, then $howto"
pass "'$CONTEXT' is green on $HEAD_SHA, posted by $login"
