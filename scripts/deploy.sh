#!/usr/bin/env bash
# Deploys the three contracts to Stellar testnet, registers both quests and
# writes web/.env. Run from the repo root: scripts/deploy.sh
#
# Needs: Stellar CLI (stellar), Rust with the wasm target, curl.
set -euo pipefail

NETWORK="${STELLAR_NETWORK:-testnet}"
IDENTITY="${STELLAR_IDENTITY:-realms-deployer}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/web/.env"

if ! command -v stellar >/dev/null 2>&1; then
  echo "The Stellar CLI is missing. Install it, then run this script again." >&2
  exit 1
fi

echo "==> Building contracts"
(cd "$ROOT" && stellar contract build)

echo "==> Deployer identity: $IDENTITY"
if ! stellar keys address "$IDENTITY" >/dev/null 2>&1; then
  stellar keys generate "$IDENTITY" --network "$NETWORK" --fund
fi
ADMIN="$(stellar keys address "$IDENTITY")"
echo "    $ADMIN"

WASM_DIR="$ROOT/target/wasm32v1-none/release"

echo "==> Native XLM asset contract (pay token)"
PAY_TOKEN="$(stellar contract id asset --asset native --network "$NETWORK")"
echo "    $PAY_TOKEN"

echo "==> Deploying registry"
REGISTRY_ID="$(
  stellar contract deploy \
    --wasm "$WASM_DIR/registry.wasm" \
    --network "$NETWORK" \
    --source "$IDENTITY" \
    -- \
    --admin "$ADMIN" \
    --pay_token "$PAY_TOKEN"
)"
echo "    $REGISTRY_ID"

echo "==> Deploying rules contracts"
BOSS_RULES_ID="$(
  stellar contract deploy \
    --wasm "$WASM_DIR/boss_rules.wasm" \
    --network "$NETWORK" \
    --source "$IDENTITY"
)"
PUZZLE_RULES_ID="$(
  stellar contract deploy \
    --wasm "$WASM_DIR/puzzle_rules.wasm" \
    --network "$NETWORK" \
    --source "$IDENTITY"
)"
echo "    boss:   $BOSS_RULES_ID"
echo "    puzzle: $PUZZLE_RULES_ID"

echo "==> Registering quests"
BOSS_QUEST_ID="$(
  stellar contract invoke \
    --id "$REGISTRY_ID" \
    --network "$NETWORK" \
    --source "$IDENTITY" \
    -- \
    register_quest \
    --creator "$ADMIN" \
    --rules "$BOSS_RULES_ID" \
    --title "Stellar Realms"
)"
PUZZLE_QUEST_ID="$(
  stellar contract invoke \
    --id "$REGISTRY_ID" \
    --network "$NETWORK" \
    --source "$IDENTITY" \
    -- \
    register_quest \
    --creator "$ADMIN" \
    --rules "$PUZZLE_RULES_ID" \
    --title "Rune Sum"
)"
echo "    boss quest:   $BOSS_QUEST_ID"
echo "    puzzle quest: $PUZZLE_QUEST_ID"

echo "==> Marking both quests verified"
stellar contract invoke --id "$REGISTRY_ID" --network "$NETWORK" --source "$IDENTITY" \
  -- set_verified --quest_id "$BOSS_QUEST_ID" --verified true >/dev/null
stellar contract invoke --id "$REGISTRY_ID" --network "$NETWORK" --source "$IDENTITY" \
  -- set_verified --quest_id "$PUZZLE_QUEST_ID" --verified true >/dev/null

echo "==> Writing $ENV_FILE"
cat >"$ENV_FILE" <<EOF
VITE_REGISTRY_ID=$REGISTRY_ID
VITE_BOSS_RULES_ID=$BOSS_RULES_ID
VITE_PUZZLE_RULES_ID=$PUZZLE_RULES_ID
VITE_BOSS_QUEST_ID=$BOSS_QUEST_ID
VITE_PUZZLE_QUEST_ID=$PUZZLE_QUEST_ID
EOF

echo
echo "Done. Contract IDs are in web/.env. Run 'npm run dev' in web/."
