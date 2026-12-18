#!/usr/bin/env bash
# Installa SpecCheck nella configurazione di OpenCode di un progetto, cioè nella sua cartella .opencode/:
# la logica di src/ con il punto d'ingresso del plugin, le dipendenze a runtime, le skill e i comandi di SpecCheck.
# Rieseguito, sostituisce solo i file di SpecCheck: quelli in .opencode/speccheck/ e .opencode/plugins/speccheck/,
# e le skill e i comandi il cui nome comincia con "speccheck". Non tocca altri file del progetto.
#
#   bash installa.sh <cartella-del-progetto>
set -euo pipefail
shopt -s nullglob

# Percorsi fisici (pwd -P): con un link nel percorso, come /var su macOS, il confronto con il progetto deve reggere.
SORGENTE="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"

if [ "$#" -ne 1 ]; then
  echo "Uso: $0 <cartella-del-progetto>" >&2
  exit 2
fi
if [ ! -e "$1" ]; then
  echo "La cartella $1 non esiste." >&2
  exit 1
fi
if [ ! -d "$1" ]; then
  echo "$1 non è una cartella: indica la cartella del progetto da verificare." >&2
  exit 1
fi
# "--": una cartella il cui nome comincia con "-" non è un'opzione di cd
PROGETTO="$(cd -- "$1" && pwd -P)"
if [ "$PROGETTO" = "$SORGENTE" ]; then
  echo "La cartella $1 è il repository di SpecCheck: indica la cartella del progetto da verificare." >&2
  exit 1
fi
DESTINAZIONE="$PROGETTO/.opencode"
VERSIONE="$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' "$SORGENTE/package.json" | head -n 1)"

# Prima prepara la nuova installazione in una cartella temporanea dentro .opencode/ (stesso disco: lo spostamento
# finale è immediato) ed esegue npm ci lì: se npm ci non riesce, l'installazione precedente resta com'era.
# La cartella temporanea si toglie sempre all'uscita, e anche .opencode/ se lo script l'ha creata ed è rimasta vuota.
OPENCODE_ESISTEVA=""
if [ -d "$DESTINAZIONE" ]; then OPENCODE_ESISTEVA=1; fi
mkdir -p "$DESTINAZIONE"
NUOVO="$(mktemp -d "$DESTINAZIONE/.speccheck-nuovo.XXXXXX")"
pulisci() {
  rm -rf "$NUOVO"
  if [ -z "$OPENCODE_ESISTEVA" ]; then rmdir "$DESTINAZIONE" 2>/dev/null || true; fi
}
trap pulisci EXIT

# Logica e dipendenze a runtime, con le versioni esatte di package-lock.json; git del progetto non vede node_modules/.
mkdir -p "$NUOVO/speccheck"
cp "$SORGENTE"/src/*.ts "$NUOVO/speccheck/"
cp "$SORGENTE/package.json" "$SORGENTE/package-lock.json" "$NUOVO/speccheck/"
echo "node_modules/" >"$NUOVO/speccheck/.gitignore"
if ! (cd "$NUOVO/speccheck" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error >&2); then
  echo "Installazione delle dipendenze non riuscita (npm ci): SpecCheck non è installato e l'eventuale installazione precedente resta com'era." >&2
  exit 1
fi

# Solo ora toglie l'installazione precedente, solo nei file di SpecCheck, e attiva la nuova.
rm -rf "$DESTINAZIONE/speccheck" "$DESTINAZIONE/plugins/speccheck"
for vecchio in "$DESTINAZIONE"/skills/speccheck* "$DESTINAZIONE"/commands/speccheck*.md; do rm -rf "$vecchio"; done
mv "$NUOVO/speccheck" "$DESTINAZIONE/speccheck"

# Plugin: OpenCode carica .opencode/plugins/<id>/index.ts, che rimanda alla logica copiata.
mkdir -p "$DESTINAZIONE/plugins/speccheck"
cat >"$DESTINAZIONE/plugins/speccheck/index.ts" <<'FINE'
// Scritto dallo script di installazione di SpecCheck: rimanda alla logica in .opencode/speccheck/.
export { default } from "../../speccheck/plugin.ts";
FINE

SKILL=()
for cartella in "$SORGENTE"/.opencode/skills/speccheck*/; do
  mkdir -p "$DESTINAZIONE/skills"
  cp -R "${cartella%/}" "$DESTINAZIONE/skills/"
  SKILL+=("$(basename "$cartella")")
done
COMANDI=()
for file in "$SORGENTE"/.opencode/commands/speccheck*.md; do
  mkdir -p "$DESTINAZIONE/commands"
  cp "$file" "$DESTINAZIONE/commands/"
  nome="$(basename "$file")"
  COMANDI+=("/${nome%.md}")
done
# RF-5: anche i comandi che registra il plugin (RV-35), il cui nome sta in una costante COMANDO_* di src/;
# un comando che ha anche il suo file compare una volta sola
COMANDI=($({ printf '%s\n' ${COMANDI[@]+"${COMANDI[@]}"}
  grep -ho 'COMANDO_[A-Z_]* = "speccheck[a-z0-9-]*"' "$SORGENTE"/src/*.ts | sed 's/.*"\(.*\)"/\/\1/' || true
} | LC_ALL=C sort -u))
TOOL=($(grep -ho 'name: "speccheck_[a-z_]*"' "$SORGENTE"/src/*.ts | sed 's/name: "\(.*\)"/\1/' | sort -u || true))

elenco() {  # <parola per l'elenco vuoto> <voci...>
  local vuoto="$1"
  shift
  if [ "$#" -eq 0 ]; then echo "$vuoto"; else (IFS=,; echo "$*" | sed 's/,/, /g'); fi
}
echo "SpecCheck $VERSIONE installato in $DESTINAZIONE"
# ${A[@]+"${A[@]}"}: con set -u, bash 3.2 (quello di macOS) rifiuta un array vuoto scritto come "${A[@]}"
echo "Comandi di SpecCheck in OpenCode: $(elenco nessuno ${COMANDI[@]+"${COMANDI[@]}"})"
echo "Skill: $(elenco nessuna ${SKILL[@]+"${SKILL[@]}"})"
echo "Tool: $(elenco nessuno ${TOOL[@]+"${TOOL[@]}"})"
