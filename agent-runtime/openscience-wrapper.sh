#!/bin/bash
# Thin wrapper: platform → OpenScience CLI → platform LLM gateway
# Prefer adapter.ts spawning bun directly; this script is a fallback.

set -euo pipefail

MODEL="${OPENSCIENCE_MODEL:-platform/claude-sonnet-4.5}"
AGENT="${OPENSCIENCE_AGENT:-research}"
PROMPT=""
BARE="${OPENSCIENCE_BARE:-0}"
CONFIG_DIR="${OPENSCIENCE_CONFIG_DIR:-/app/openscience-config}"
CLI_ENTRY="${OPENSCIENCE_CLI:-/openscience/backend/cli/src/index.ts}"

while [[ $# -gt 0 ]]; do
  case $1 in
    --model) MODEL="$2"; shift 2 ;;
    --agent) AGENT="$2"; shift 2 ;;
    --prompt-file) PROMPT="$(cat "$2")"; shift 2 ;;
    --bare) BARE=1; shift ;;
    run) shift ;;
    *) shift ;;
  esac
done

# Normalize model to platform/<id>
if [[ "$MODEL" != platform/* ]]; then
  MODEL="platform/${MODEL#*/}"
fi

export OPENSCIENCE_CONFIG="${OPENSCIENCE_CONFIG:-$CONFIG_DIR/openscience.json}"
export OPENSCIENCE_PERMISSION='{"*":"allow"}'
export CI=1
export NO_COLOR=1

ARGS=( "$CLI_ENTRY" run "$PROMPT" --model "$MODEL" --agent "$AGENT" --format json )
if [[ "$BARE" == "1" ]]; then
  ARGS+=( --bare )
fi

exec bun "${ARGS[@]}"
