#!/usr/bin/env bash
# setup-claude-code for Linux and macOS. Idempotent: a second run reports only `ok` / `skipped`.
# Report protocol: one line per item, `<status> <item>: <detail>`,
# status in ok | created | updated | skipped | failed. Exit 1 on the first `failed`.
set -euo pipefail

REPO_URL='https://github.com/emepetres/.claude-code.git'
REPO_PATTERN='github\.com[:/]emepetres/\.claude-code(\.git)?/?$'
CONFIG_DIR="$HOME/.claude-code"
BIN_DIR="$HOME/.local/bin"
SHORTCUT='ccc'
PATH_MARKER='# added by setup-claude-code'

report() { printf '%-8s %s: %s\n' "$1" "$2" "$3"; }
fail() { report failed "$1" "$2"; exit 1; }
cgit() { git -C "$CONFIG_DIR" "$@" || fail config "git $* exited $?"; }

# --- Prerequisites -----------------------------------------------------------

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) fail prereq 'this is Windows; run setup.ps1 instead' ;;
esac
command -v git >/dev/null || fail prereq 'git not found on PATH. Install it with your package manager.'
command -v claude >/dev/null || fail prereq 'claude not found on PATH. Install Claude Code: https://docs.claude.com/en/docs/claude-code/setup'

# --- Config clone ------------------------------------------------------------

if [ ! -e "$CONFIG_DIR" ]; then
  git clone --quiet "$REPO_URL" "$CONFIG_DIR" || fail config "git clone $REPO_URL failed"
  report created config "cloned $REPO_URL into $CONFIG_DIR"
else
  top="$(git -C "$CONFIG_DIR" rev-parse --show-toplevel 2>/dev/null || true)"
  if [ "$top" != "$(cd "$CONFIG_DIR" && pwd -P)" ]; then
    fail config "$CONFIG_DIR exists but is not a git clone. Move it aside and rerun."
  fi
  remote="$(git -C "$CONFIG_DIR" remote get-url origin 2>/dev/null || true)"
  if ! printf '%s' "$remote" | grep -Eq "$REPO_PATTERN"; then
    fail config "$CONFIG_DIR has origin '$remote', expected emepetres/.claude-code. Fix the remote or move the directory aside."
  fi
  dirty="$(git -C "$CONFIG_DIR" status --porcelain)" || fail config 'git status failed'
  if [ -n "$dirty" ]; then
    fail config "$CONFIG_DIR has uncommitted changes. Commit, push, or discard them, then rerun."
  fi
  cgit fetch --quiet origin
  counts="$(git -C "$CONFIG_DIR" rev-list --left-right --count 'HEAD...@{u}')" \
    || fail config "$CONFIG_DIR has no upstream branch to compare against."
  read -r ahead behind <<<"$counts"
  if [ "$ahead" -gt 0 ]; then
    fail config "$CONFIG_DIR has $ahead local commit(s) not on origin ($behind behind). Push or reconcile them, then rerun."
  fi
  if [ "$behind" -gt 0 ]; then
    cgit pull --quiet --ff-only
    report updated config "fast-forwarded $behind commit(s)"
  else
    report ok config 'up to date with origin'
  fi
fi

# --- Launchers ---------------------------------------------------------------

set_launcher() {
  local name="$1" content="$2" path="$BIN_DIR/$1"
  if [ -e "$path" ]; then
    if [ "$(cat "$path"; printf x)" = "${content}x" ]; then
      chmod +x "$path"
      report ok "$name" 'matches template'
      return
    fi
    local diff_out
    diff_out="$(diff -u "$path" <(printf '%s' "$content") || true)"
    printf '%s' "$content" > "$path"
    chmod +x "$path"
    report updated "$name" "rewritten from template ($path)"
    printf '%s\n' "$diff_out" | sed 's/^/           /'
    return
  fi
  printf '%s' "$content" > "$path"
  chmod +x "$path"
  report created "$name" "$path"
}

mkdir -p "$BIN_DIR"

LAUNCHER='#!/usr/bin/env bash
export CLAUDE_CONFIG_DIR="$HOME/.claude-code"
exec claude "$@"
'
SHORTCUT_SH='#!/usr/bin/env bash
exec "$(dirname "$0")/claude-code" "$@"
'

set_launcher claude-code "$LAUNCHER"

# --- Shortcut ----------------------------------------------------------------

# Ask the user's interactive shell, so aliases and functions from their rc files count as clashes.
found="$("${SHELL:-bash}" -ic "printf '__SETUP__%s\n' \"\$(command -v $SHORTCUT)\"" </dev/null 2>/dev/null \
  | sed -n 's/^__SETUP__//p' | tail -n 1 || true)"
if [ -z "$found" ]; then
  found="$(command -v "$SHORTCUT" || true)"
fi
if [ -n "$found" ] && [ "$found" != "$BIN_DIR/$SHORTCUT" ]; then
  report skipped "$SHORTCUT" "name already taken by '$found'; use claude-code instead"
else
  set_launcher "$SHORTCUT" "$SHORTCUT_SH"
fi

# --- PATH --------------------------------------------------------------------

case ":$PATH:" in
  *":$BIN_DIR:"*) report ok PATH "$BIN_DIR is on PATH" ;;
  *)
    case "${SHELL:-}" in
      *zsh) rc="$HOME/.zshrc" ;;
      *) rc="$HOME/.profile" ;;
    esac
    if [ -f "$rc" ] && grep -qF "$PATH_MARKER" "$rc"; then
      report ok PATH "$rc already adds $BIN_DIR; open a new terminal to pick it up"
    else
      printf '\nexport PATH="$HOME/.local/bin:$PATH" %s\n' "$PATH_MARKER" >> "$rc"
      report updated PATH "added $BIN_DIR to PATH in $rc; open a new terminal to pick it up"
    fi
    export PATH="$BIN_DIR:$PATH"
    ;;
esac

# --- Config dependencies -----------------------------------------------------

# The config clone owns its dependencies (ADR-0006): run its installer and pass its report through.
DEPS_SCRIPT="$CONFIG_DIR/install-deps.sh"
if [ -f "$DEPS_SCRIPT" ]; then
  bash "$DEPS_SCRIPT" || exit 1
else
  report skipped deps "$CONFIG_DIR ships no install-deps.sh"
fi

# --- Smoke test --------------------------------------------------------------

version="$("$BIN_DIR/claude-code" --version)" || fail smoke "claude-code --version exited $?"
report ok smoke "claude-code --version -> $version"
