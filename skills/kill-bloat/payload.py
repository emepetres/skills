#!/usr/bin/env python3
"""Measure the initial-context payload of a Claude Code profile from a native OTEL capture.

Subcommands:
  where  [--profile DIR]                       print the capture directory for this profile
  report [--profile DIR] [--settings FILE...] [--cwd DIR]
                                               check the latest capture and itemise its payload
  check  [--profile DIR] [--settings FILE...]  before/after for every target with applied switches, nothing else
  mark   [--profile DIR] [--cwd DIR] [--applied S...] [--declined "S | reason"...]
                                               record the latest capture as the baseline for the next report
  prune  [--profile DIR]                       delete every capture except the latest session's and baselines

--profile defaults to CLAUDE_CONFIG_DIR, else ~/.claude. Captures live in the OS temp
directory, in a folder keyed by the profile path.

Captures are written by Claude Code itself when launched with
CLAUDE_CODE_ENABLE_TELEMETRY=1 and OTEL_LOG_RAW_API_BODIES=file:<capture dir>.
Python 3.9+, standard library only.
"""

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys
import tempfile

MAIN_QUERY_SOURCES = ("repl_main_thread", "sdk")
OLD_AFTER_HOURS = 24

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


# ---------------------------------------------------------------- capture dir

def capture_dir(profile):
    profile = os.path.abspath(os.path.expanduser(profile))
    base = re.sub(r"[^A-Za-z0-9._-]", "_", os.path.basename(profile.rstrip("\\/")) or "profile")
    digest = hashlib.sha1(profile.lower().encode("utf-8")).hexdigest()[:8]
    return os.path.join(tempfile.gettempdir(), "kill-bloat", "%s-%s" % (base, digest))


# ---------------------------------------------------------------- index

def read_index(cdir):
    path = os.path.join(cdir, "index.jsonl")
    if not os.path.isfile(path):
        return []
    entries = []
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                e = json.loads(line)
            except ValueError:
                continue
            req = e.get("request_file")
            res = e.get("response_file")
            if req and res and os.path.isfile(os.path.join(cdir, req)) and os.path.isfile(os.path.join(cdir, res)):
                entries.append(e)
    return entries


def sessions(entries):
    """Session ids in chronological order, each with its entries."""
    order, by_id = [], {}
    for e in sorted(entries, key=lambda x: x.get("timestamp", "")):
        sid = e.get("session_id", "?")
        if sid not in by_id:
            by_id[sid] = []
            order.append(sid)
        by_id[sid].append(e)
    return [(sid, by_id[sid]) for sid in order]


def load(cdir, name):
    with open(os.path.join(cdir, name), encoding="utf-8") as fh:
        return json.load(fh)


CWD = re.compile(r"Primary working directory:[ \t]*([^\n]+)")


def capture_cwd(cdir, entry):
    """The directory the captured session started in, from its Environment section."""
    try:
        req = load(cdir, entry["request_file"])
    except (OSError, ValueError):
        return None
    texts = [b.get("text", "") for b in blocks(req.get("system"))]
    for m in req.get("messages") or []:
        texts += [b.get("text", "") for b in blocks(m.get("content")) if b.get("type") == "text"]
    for t in texts:
        found = CWD.search(t)
        if found:
            return found.group(1).strip()
    return None


def same_dir(a, b):
    def norm(p):
        return os.path.normcase(os.path.abspath(os.path.expanduser(p))).rstrip("\\/")
    return bool(a and b) and norm(a) == norm(b)


def main_entry(cdir, entries):
    """The session's first main-thread request; else the earliest one carrying the most tools."""
    for e in entries:
        qs = e.get("query_source") or ""
        if any(qs.startswith(m) for m in MAIN_QUERY_SOURCES):
            return e
    best, best_tools = None, -1
    for e in entries:
        try:
            n = len(load(cdir, e["request_file"]).get("tools") or [])
        except (OSError, ValueError):
            continue
        if n > best_tools:
            best, best_tools = e, n
    return best


# ---------------------------------------------------------------- itemising

REMINDER = re.compile(r"<system-reminder>(.*?)</system-reminder>", re.S)
MEMORY = re.compile(r"^Contents of (.+?)(?: \([^)]*\))?:\s*$", re.M)
HEADING1 = re.compile(r"^# (.+)$")
HEADING2 = re.compile(r"^## (.+)$")


def first_line(text, width=60):
    for line in text.splitlines():
        line = line.strip()
        if line:
            return line if len(line) <= width else line[: width - 1] + "…"
    return "(empty)"


def mcp_group(name):
    if name.startswith("mcp__"):
        parts = name.split("__")
        if len(parts) >= 3:
            return "mcp:" + parts[1]
    return None


class Items(object):
    def __init__(self):
        self.rows = []  # dicts: kind, group, name, chars

    def add(self, kind, group, name, chars):
        if chars > 0:
            self.rows.append({"kind": kind, "group": group, "name": name, "chars": chars})


def split_reminder(body, items):
    marks = list(MEMORY.finditer(body))
    head = body[: marks[0].start()] if marks else body
    if head.strip():
        items.add("reminder", "reminder", first_line(head), len(head))
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(body)
        items.add("memory", "memory", m.group(1).strip(), end - m.start())


def split_prose(text, items, origin, user_text=False):
    """Split prompt text into sections, catalogues (deferred tools, agents, skills) and MCP instructions."""
    for m in REMINDER.finditer(text):
        split_reminder(m.group(1), items)
    rest = REMINDER.sub("", text)
    if user_text:
        items.add("user-message", "user", first_line(rest), len(rest.strip()))
        return

    mode = "prose"  # prose | deferred | agents | skills | mcp
    cur = None  # [kind, group, name, chars]
    seen_list_item = False

    def flush():
        if cur and cur[3] > 0:
            items.add(cur[0], cur[1], cur[2], cur[3])

    for raw in rest.split("\n"):
        line = raw.rstrip()
        size = len(raw) + 1
        h1 = HEADING1.match(line)
        if h1:
            flush()
            title = h1.group(1).strip()
            mode = "mcp" if title.lower().startswith("mcp server instructions") else "prose"
            cur = ["prompt", origin, title, size]
            continue
        lower = line.lower()
        if "deferred tools" in lower and mode != "skills":
            flush()
            mode, seen_list_item = "deferred", False
            cur = ["deferred-tool", "deferred", "(list header)", size]
            continue
        if "agent types" in lower and line.endswith(":"):
            flush()
            mode, seen_list_item = "agents", False
            cur = ["agent-type", "agents", "(list header)", size]
            continue
        if "skills are available" in lower:
            flush()
            mode, seen_list_item = "skills", False
            cur = ["skill", "skills", "(list header)", size]
            continue

        if mode == "mcp":
            h2 = HEADING2.match(line)
            if h2:
                flush()
                name = h2.group(1).strip()
                cur = ["mcp-instructions", "mcp:" + name, name, size]
                continue
        elif mode == "deferred":
            if not line.strip():
                if seen_list_item:
                    flush()
                    mode, cur = "prose", None
                elif cur:
                    cur[3] += size
                continue
            flush()
            name = line.split(": ", 1)[0].strip()
            seen_list_item = True
            cur = ["deferred-tool", mcp_group(name) or "deferred", name, size]
            continue
        elif mode in ("agents", "skills"):
            if not line.strip():
                if seen_list_item:
                    flush()
                    mode, cur = "prose", None
                elif cur:
                    cur[3] += size
                continue
            if line.startswith("- "):
                flush()
                name = line[2:].split(": ", 1)[0].strip()
                if mode == "skills":
                    name = re.sub(r" \([^)]*\)$", "", name)  # "ship-local (ship)": keep the real name
                seen_list_item = True
                if mode == "agents":
                    cur = ["agent-type", "agents", name, size]
                else:
                    group = name.split(":", 1)[0] if ":" in name else "(no plugin)"
                    cur = ["skill", "plugin:" + group if ":" in name else group, name, size]
                continue
            if cur:
                cur[3] += size  # continuation line of the current entry
            continue

        if cur is None:
            if not line.strip():
                continue
            # "x-...-header: <per-session values>" keeps only its key, so captures compare cleanly
            name = line.split(": ", 1)[0] if line.startswith("x-") else first_line(line)
            cur = ["prompt", origin, name, 0]
        cur[3] += size
    flush()


def blocks(content):
    if isinstance(content, str):
        return [{"type": "text", "text": content}]
    return content or []


def itemise(req):
    items = Items()
    for tool in req.get("tools") or []:
        name = tool.get("name", "?")
        items.add("tool", mcp_group(name) or "built-in", name, len(json.dumps(tool, ensure_ascii=False)))
    system = req.get("system")
    for b in blocks(system):
        if b.get("type") == "text":
            split_prose(b.get("text", ""), items, "system prompt")
    messages = req.get("messages") or []
    last_user = max([i for i, m in enumerate(messages) if m.get("role") == "user"] or [-1])
    for i, m in enumerate(messages):
        bl = blocks(m.get("content"))
        texts = [b for b in bl if b.get("type") == "text"]
        for b in bl:
            if b.get("type") == "tool_addition":
                # a tool announced mid-request (e.g. an MCP connector that finished connecting)
                tool = b.get("tool") or {}
                name = (tool.get("definition") or tool).get("name", "?")
                items.add("tool", mcp_group(name) or "built-in", name, len(json.dumps(b, ensure_ascii=False)))
            elif b.get("type") != "text":
                items.add("other", "message", "%s block" % b.get("type", "?"), len(json.dumps(b, ensure_ascii=False)))
        for j, b in enumerate(texts):
            text = b.get("text", "")
            is_user = m.get("role") == "user" and i == last_user and "<system-reminder>" not in text
            split_prose(text, items, "%s message" % m.get("role", "?"), user_text=is_user)
    return items.rows


def total_tokens(res):
    u = res.get("usage") or {}
    return sum(int(u.get(k) or 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))


def apportion(rows, total):
    chars = sum(r["chars"] for r in rows) or 1
    for r in rows:
        r["tokens"] = int(round(total * r["chars"] / float(chars)))
    return rows


def measure(cdir, entry):
    req = load(cdir, entry["request_file"])
    res = load(cdir, entry["response_file"])
    total = total_tokens(res)
    return total, apportion(itemise(req), total)


# ---------------------------------------------------------------- output

def parse_ts(s):
    try:
        return dt.datetime.strptime(s[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=dt.timezone.utc)
    except (TypeError, ValueError):
        return None


def fmt(n):
    return "{:,}".format(n)


def print_table(header, rows):
    widths = [max(len(str(x)) for x in col) for col in zip(header, *rows)] if rows else [len(h) for h in header]
    print("  " + "  ".join(str(h).ljust(w) for h, w in zip(header, widths)))
    for r in rows:
        print("  " + "  ".join(str(c).ljust(w) for c, w in zip(r, widths)))


KIND_ORDER = ("tool", "deferred-tool", "skill", "mcp-instructions", "agent-type",
              "prompt", "reminder", "memory", "other", "user-message")


def kind_rank(kind):
    return KIND_ORDER.index(kind) if kind in KIND_ORDER else len(KIND_ORDER)


def item_key(r):
    return "%s|%s" % (r["kind"], r["name"])


def target_key(cwd):
    return os.path.normcase(os.path.abspath(cwd)).rstrip("\\/") if cwd else "profile"


def state_path(cdir):
    return os.path.join(cdir, "state.json")


def load_state(cdir):
    try:
        with open(state_path(cdir), encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {}


def pick(cdir, cwd):
    """Each session's main request, oldest first, keeping only sessions started in cwd when given."""
    picked = []
    for sid, entries in sessions(read_index(cdir)):
        e = main_entry(cdir, entries)
        if e and (not cwd or same_dir(capture_cwd(cdir, e), cwd)):
            picked.append(e)
    return picked


def print_items(rows, min_tokens):
    """Items at or above min_tokens one per line, largest first; smaller ones folded into one line per group."""
    big = sorted((r for r in rows if r["tokens"] >= min_tokens), key=lambda r: -r["tokens"])
    small = {}
    for r in rows:
        if r["tokens"] < min_tokens:
            small.setdefault((r["kind"], r["group"]), []).append(r)
    if big:
        print_table(["tokens", "kind", "group", "name"], [[fmt(r["tokens"]), r["kind"], r["group"], r["name"]] for r in big])
    for (kind, group), rs in sorted(small.items(), key=lambda kv: -sum(r["tokens"] for r in kv[1])):
        prefix = "mcp__" + group[4:] + "__" if group.startswith("mcp:") else ""
        names = ", ".join(r["name"][len(prefix):] if prefix and r["name"].startswith(prefix) else r["name"] for r in rs)
        print("  %s  %s  %s (each < %d): %s" % (fmt(sum(r["tokens"] for r in rs)), kind, group, min_tokens, names))


def cmd_where(args):
    print(capture_dir(args.profile))


def capture_status(cur, settings):
    """Return (status, age in hours, settings files changed after the capture)."""
    ts = parse_ts(cur.get("timestamp", ""))
    now = dt.datetime.now(dt.timezone.utc)
    newer = []
    for path in settings or []:
        if os.path.isfile(path):
            mtime = dt.datetime.fromtimestamp(os.path.getmtime(path), dt.timezone.utc)
            if ts is None or mtime > ts:
                newer.append(path)
    age_h = (now - ts).total_seconds() / 3600.0 if ts else None
    if newer:
        status = "stale"
    elif age_h is None or age_h > OLD_AFTER_HOURS:
        status = "old"
    else:
        status = "ok"
    return status, age_h, newer


def print_header(cdir, cur, status, age_h, newer):
    print("status: %s" % status)
    for path in newer:
        print("changed_after_capture: %s" % path)
    print("capture: %s (%s h ago), session %s, query_source %s, model %s" % (
        cur.get("timestamp"), "%.1f" % age_h if age_h is not None else "?",
        cur.get("session_id"), cur.get("query_source"), cur.get("model")))
    print("cwd: %s" % (capture_cwd(cdir, cur) or "?"))
    print("request: %s" % os.path.join(cdir, cur["request_file"]))


def print_compare(cdir, picked, cur, total, rows, st, min_tokens):
    """Print the before/after against the baseline; return the item keys it already showed."""
    user = sum(r["tokens"] for r in rows if r["kind"] == "user-message")
    base = None
    if st.get("baseline"):
        base = next((e for e in picked if e.get("session_id") == st["baseline"]), None)
        if base is None:
            print("\nbaseline: session %s is no longer on disk; comparing with the previous capture" % st["baseline"])
    label = "baseline (the capture the last applied change was proposed from)"
    if base is None and len(picked) > 1:
        base, label = picked[-2], "previous capture (no baseline recorded)"
    shown = set()
    if base is not None and base is not cur:
        btotal, brows = measure(cdir, base)
        # the user's message differs between sessions and is not part of the payload
        bkeys = dict((item_key(r), r) for r in brows if r["kind"] != "user-message")
        ckeys = dict((item_key(r), r) for r in rows if r["kind"] != "user-message")
        bpay = btotal - sum(r["tokens"] for r in brows if r["kind"] == "user-message")
        cpay = total - user
        print("\ncompare against %s, %s:" % (label, base.get("timestamp")))
        print("  payload without the user message: %s -> %s tokens (%+d)" % (fmt(bpay), fmt(cpay), cpay - bpay))
        gone = sorted((r for k, r in bkeys.items() if k not in ckeys), key=lambda r: -r["tokens"])
        new = sorted((r for k, r in ckeys.items() if k not in bkeys), key=lambda r: -r["tokens"])
        if gone:
            print("removed:")
            print_items(gone, min_tokens)
        if new:
            print("added:")
            print_items(new, min_tokens)
        shown = set(bkeys)
    elif base is cur:
        print("\nno capture since the baseline: the before/after needs a new session")
    if st.get("applied"):
        print("\napplied after the baseline (verify each against removed/added):")
        for s in st["applied"]:
            print("  %s" % s)
    return shown


def cmd_check(args):
    """Before/after for every target with switches applied and not yet verified."""
    cdir = capture_dir(args.profile)
    print("capture_dir: %s" % cdir)
    pending = [(k, st) for k, st in sorted(load_state(cdir).items()) if st.get("applied")]
    if not pending:
        print("nothing to check: no target has switches applied since its baseline")
        return
    for key, st in pending:
        cwd = None if key == "profile" else key
        print("\n== target: %s" % key)
        picked = pick(cdir, cwd)
        if not picked:
            print("status: missing")
            continue
        cur = picked[-1]
        status, age_h, newer = capture_status(cur, args.settings)
        print_header(cdir, cur, status, age_h, newer)
        if status == "stale":
            continue
        total, rows = measure(cdir, cur)
        print_compare(cdir, picked, cur, total, rows, st, args.min_tokens)


def cmd_report(args):
    cdir = capture_dir(args.profile)
    print("capture_dir: %s" % cdir)
    picked = pick(cdir, args.cwd)
    if not picked:
        print("status: missing")
        if args.cwd:
            print("no capture taken from %s" % args.cwd)
        return
    cur = picked[-1]
    status, age_h, newer = capture_status(cur, args.settings)
    print_header(cdir, cur, status, age_h, newer)
    if status == "stale":
        return

    total, rows = measure(cdir, cur)
    user = sum(r["tokens"] for r in rows if r["kind"] == "user-message")
    print("total: %s tokens (input + cache, from usage); payload without the user message: ~%s" % (fmt(total), fmt(total - user)))

    groups = {}
    for r in rows:
        key = (r["kind"], r["group"])
        g = groups.setdefault(key, [0, 0])
        g[0] += r["tokens"]
        g[1] += 1
    print("\ngroups:")
    print_table(["tokens", "kind", "group", "items"],
                [[fmt(v[0]), k[0], k[1], v[1]]
                 for k, v in sorted(groups.items(), key=lambda kv: (kind_rank(kv[0][0]), -kv[1][0]))])
    print("\nitems (>= %d tokens; smaller ones one line per group):" % args.min_tokens)
    print_items(rows, args.min_tokens)

    st = load_state(cdir).get(target_key(args.cwd), {})
    ckeys = set(item_key(r) for r in rows if r["kind"] != "user-message")
    shown = print_compare(cdir, picked, cur, total, rows, st, args.min_tokens)
    off = [r for k, r in (st.get("costs") or {}).items() if k not in ckeys and k not in shown]
    if off:
        print("\nabsent since earlier captures, last measured cost:")
        print_items(off, args.min_tokens)
    if st.get("declined"):
        print("\ndeclined before:")
        for s, d in sorted(st["declined"].items()):
            print("  %s  (%s: %s)" % (s, d.get("date", "?"), d.get("reason", "")))


def cmd_mark(args):
    """Record the current capture as the baseline, with the switches applied from it and the ones declined."""
    cdir = capture_dir(args.profile)
    picked = pick(cdir, args.cwd)
    if not picked:
        print("no capture to mark")
        return 1
    cur = picked[-1]
    if args.session:
        cur = next((e for e in picked if e.get("session_id", "").startswith(args.session)), None)
        if cur is None:
            print("no capture of session %s" % args.session)
            return 1
    _, rows = measure(cdir, cur)
    state = load_state(cdir)
    st = state.setdefault(target_key(args.cwd), {})
    st["baseline"] = cur.get("session_id")
    st["applied"] = list(args.applied or [])
    today = dt.date.today().isoformat()
    declined = st.setdefault("declined", {})
    for s in args.applied or []:
        declined.pop(s, None)
    for d in args.declined or []:
        switch, _, reason = d.partition(" | ")
        declined[switch.strip()] = {"reason": reason.strip(), "date": today}
    costs = st.setdefault("costs", {})
    for r in rows:
        if r["kind"] != "user-message":
            costs[item_key(r)] = dict((k, r[k]) for k in ("kind", "group", "name", "tokens"))
    with open(state_path(cdir), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(state, fh, ensure_ascii=False, indent=1)
    print("baseline: session %s; %d applied, %d declined on record" % (st["baseline"], len(st["applied"]), len(declined)))


def cmd_prune(args):
    cdir = capture_dir(args.profile)
    sess = sessions(read_index(cdir))
    if not sess:
        print("nothing to prune in %s" % cdir)
        return
    keep_sid, keep = sess[-1]
    baselines = set(st.get("baseline") for st in load_state(cdir).values())
    for sid, entries in sess[:-1]:
        if sid in baselines:
            keep = keep + entries
    keep_files = set(["index.jsonl", "state.json"])
    for e in keep:
        keep_files.update([e["request_file"], e["response_file"]])
    removed = 0
    for name in os.listdir(cdir):
        if name not in keep_files and name.endswith(".json"):
            os.remove(os.path.join(cdir, name))
            removed += 1
    with open(os.path.join(cdir, "index.jsonl"), "w", encoding="utf-8", newline="\n") as fh:
        for e in keep:
            fh.write(json.dumps(e, ensure_ascii=False) + "\n")
    print("kept session %s, removed %d files" % (keep_sid, removed))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd")
    for name in ("where", "report", "check", "mark", "prune"):
        s = sub.add_parser(name)
        s.add_argument("--profile", default=os.environ.get("CLAUDE_CONFIG_DIR") or "~/.claude",
                       help="the profile directory (default: CLAUDE_CONFIG_DIR, else ~/.claude)")
        if name in ("report", "mark"):
            s.add_argument("--cwd", help="use only captures whose session started in this directory")
        if name in ("report", "check"):
            s.add_argument("--settings", nargs="*", help="settings files; a capture older than any of them is stale")
            s.add_argument("--min-tokens", type=int, default=50,
                           help="items below this are listed by name only, one line per group (default 50)")
        if name == "mark":
            s.add_argument("--session", help="mark this session's capture (id or prefix) instead of the latest")
            s.add_argument("--applied", nargs="*", help="each switch applied from this capture, as written to the file")
            s.add_argument("--declined", nargs="*", help='each switch the user declined, as "switch | reason"')
    args = p.parse_args()
    if not args.cmd:
        p.print_help()
        return 2
    return {"where": cmd_where, "report": cmd_report, "check": cmd_check, "mark": cmd_mark, "prune": cmd_prune}[args.cmd](args) or 0


if __name__ == "__main__":
    sys.exit(main())
