"""PostToolUse hook: tidy the report that /status-report saves.

Fires after Claude writes a file under docs/status-reports/. It:
  1. adds a status icon to release statuses (Done / On track / At risk / Not started),
  2. pads every Markdown table so its columns line up in plain text,
  3. normalises blank lines and trailing whitespace,
then prints a one-line summary for the user.

It never blocks Claude: on any error it exits 0 and changes nothing.
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

STATUS_ICONS = {
    "done": "✅",
    "on track": "🟢",
    "at risk": "🟠",
    "not started": "⚪",
}
ICON_CHARS = set(STATUS_ICONS.values())


def display_width(text):
    """Terminal columns: wide characters such as emoji count as 2."""
    return sum(2 if unicodedata.east_asian_width(c) in ("W", "F") else 1 for c in text)


def add_icon(cell):
    stripped = cell.strip()
    if stripped[:1] in ICON_CHARS:  # already has one, so running twice is safe
        return stripped
    icon = STATUS_ICONS.get(stripped.strip("*").lower())
    return f"{icon} {stripped}" if icon else stripped


def split_row(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def is_separator(cells):
    return all(re.fullmatch(r":?-{1,}:?", c) for c in cells if c)


def format_table(lines):
    rows = [split_row(l) for l in lines]
    has_sep = len(rows) > 1 and is_separator(rows[1])
    if not has_sep:  # header with no |---| row: add one so it renders as a table
        rows.insert(1, ["---"] * len(rows[0]))
    ncols = max(len(r) for r in rows)
    rows = [r + [""] * (ncols - len(r)) for r in rows]

    header, sep, body = rows[0], rows[1], rows[2:]
    status_col = next((i for i, h in enumerate(header) if h.lower() == "status"), None)
    if status_col is not None:
        for r in body:
            r[status_col] = add_icon(r[status_col])

    widths = [max(3, *(display_width(r[i]) for r in [header] + body)) for i in range(ncols)]

    def render(cells):
        padded = [c + " " * (widths[i] - display_width(c)) for i, c in enumerate(cells)]
        return "| " + " | ".join(padded) + " |"

    def render_sep():
        out = []
        for i, c in enumerate(sep):
            left, right = c.startswith(":"), c.endswith(":") and len(c) > 1
            dashes = "-" * (widths[i] - left - right)
            out.append((":" if left else "") + dashes + (":" if right else ""))
        return "| " + " | ".join(out) + " |"

    return [render(header), render_sep()] + [render(r) for r in body], not has_sep


def format_report(text):
    lines = [l.rstrip() for l in text.replace("\r\n", "\n").split("\n")]
    out, i, tables, fixed_seps, in_code = [], 0, 0, 0, False
    while i < len(lines):
        line = lines[i]
        if line.lstrip().startswith("```"):
            in_code = not in_code
        if not in_code and line.lstrip().startswith("|"):
            block = []
            while i < len(lines) and lines[i].lstrip().startswith("|"):
                block.append(lines[i])
                i += 1
            formatted, added_sep = format_table(block)
            out.extend(formatted)
            tables += 1
            fixed_seps += added_sep
            continue
        if not in_code and line.startswith("#") and out and out[-1] != "":
            out.append("")  # headings get a blank line above them
        out.append(line)
        i += 1
    result = re.sub(r"\n{3,}", "\n\n", "\n".join(out)).strip() + "\n"
    return result, tables, fixed_seps


def main():
    try:
        payload = json.load(sys.stdin)
        path = (payload.get("tool_input") or {}).get("file_path", "")
        norm = path.replace("\\", "/")
        if "docs/status-reports/" not in norm or not norm.endswith(".md"):
            return
        file = Path(path)
        original = file.read_text(encoding="utf-8")
        formatted, tables, fixed_seps = format_report(original)
        if formatted != original:
            file.write_text(formatted, encoding="utf-8", newline="\n")

        at_risk = formatted.count("🟠")
        summary = f"Status report formatted: {tables} table(s) aligned"
        if fixed_seps:
            summary += f", {fixed_seps} broken table header(s) repaired"
        summary += f", {at_risk} release(s) at risk." if at_risk else ", no releases at risk."
        output = {"systemMessage": summary}
        if formatted != original:
            output["hookSpecificOutput"] = {
                "hookEventName": "PostToolUse",
                "additionalContext": f"A formatter hook rewrote {file.name} after it was saved "
                                     "(tables aligned, status icons added). Re-read the file "
                                     "before quoting it or editing it again.",
            }
        print(json.dumps(output, ensure_ascii=False))
    except Exception as exc:  # never block Claude over formatting
        print(json.dumps({"systemMessage": f"Status report formatter skipped: {exc}"}))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
