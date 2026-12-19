#!/usr/bin/env bash
# Runs the Astra requests one after another. $1 = folder for results, rest = request names.
out="$1"; shift
cd "C:/Users/gusta/orca/projects/GameNew" || exit 1
for r in "$@"; do
  codex exec -m gpt-6.3-astra -c model_reasoning_effort="high" -s workspace-write --skip-git-repo-check \
    --cd "C:/Users/gusta/orca/projects/GameNew" -o "$out/$r.txt" - < "docs/pedidos/$r.md" > "$out/$r.log" 2>&1
  code=$?
  res="$(tr -d '\r' < "$out/$r.txt" 2>/dev/null | tail -n 1)"
  echo "$r exit=$code result=${res:-sem resposta}"
  [ "$code" = 0 ] || break # FALHA segue para o proximo; erro do comando (limite) para
done
