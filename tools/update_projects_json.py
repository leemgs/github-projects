#!/usr/bin/env python3
"""Regenerate docs/projects.json from the GitHub API.

index.html uses this bundled file as the complete project list and overlays one live
API call (only the 100 most recently updated repos) on top of it. Unlike that call,
this script follows every API page, so no Pages repo is missed. Run on a schedule by
.github/workflows/update-projects.yml so the list -- and the bulk secret updater,
which reads it too -- never goes stale.

Mirrors the filter used by index.html: public repos owned by --owner that have
GitHub Pages enabled, excluding the <owner>.github.io user site.

The file is rewritten only when the list really changed. Because committing
this file bumps the pushed_at/updated_at of --self-repo, timestamp-only changes
to that one repository are ignored when deciding whether anything changed;
otherwise every run would produce a new commit.

Usage:
    GITHUB_TOKEN=... python3 update_projects_json.py --owner leemgs \
        --self-repo github-projects --output ../docs/projects.json
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

API_ROOT = "https://api.github.com"
FIELDS = ("name", "description", "has_pages", "homepage", "html_url", "language", "pushed_at", "updated_at")
TIMESTAMPS = ("pushed_at", "updated_at")


def fetch_repos(owner: str, token: str | None) -> list[dict]:
    repos: list[dict] = []
    url: str | None = f"{API_ROOT}/users/{owner}/repos?per_page=100&type=owner&sort=updated"
    while url:
        req = urllib.request.Request(url)
        req.add_header("Accept", "application/vnd.github+json")
        req.add_header("X-GitHub-Api-Version", "2022-11-28")
        req.add_header("User-Agent", "update-projects-json")
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        with urllib.request.urlopen(req, timeout=30) as resp:
            page = json.load(resp)
            if not isinstance(page, list):
                raise ValueError("GitHub returned an unexpected response")
            repos.extend(page)
            url = next_link(resp.headers.get("Link"))
    return repos


def next_link(header: str | None) -> str | None:
    for part in (header or "").split(","):
        section = part.split(";")
        if len(section) >= 2 and 'rel="next"' in section[1]:
            return section[0].strip().lstrip("<").rstrip(">")
    return None


def build_projects(repos: list[dict], owner: str) -> list[dict]:
    site_repo = f"{owner}.github.io".lower()
    selected = [r for r in repos if r.get("has_pages") and r["name"].lower() != site_repo]
    selected.sort(key=lambda r: r["name"].lower())
    return [{field: r.get(field) for field in FIELDS} for r in selected]


def without_self_timestamps(projects: list[dict], self_repo: str | None) -> list[dict]:
    if not self_repo:
        return projects
    return [
        {k: v for k, v in p.items() if k not in TIMESTAMPS} if p["name"] == self_repo else p
        for p in projects
    ]


def render(projects: list[dict]) -> str:
    return json.dumps(projects, indent=2, ensure_ascii=False) + "\n"


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--owner", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--self-repo", help="repo whose timestamp-only changes are ignored")
    args = parser.parse_args(argv)

    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    try:
        projects = build_projects(fetch_repos(args.owner, token), args.owner)
    except (OSError, ValueError) as exc:  # URLError, timeouts and resets are all OSError
        print(f"ERROR: could not fetch repositories: {exc}", file=sys.stderr)
        return 1

    # Never replace a good list with an empty one because of an API hiccup.
    if not projects:
        print("ERROR: API returned no Pages-enabled repositories; leaving file untouched.", file=sys.stderr)
        return 1

    old = json.loads(args.output.read_text(encoding="utf-8")) if args.output.is_file() else []
    if without_self_timestamps(old, args.self_repo) == without_self_timestamps(projects, args.self_repo):
        print(f"No change ({len(projects)} projects).")
        return 0

    args.output.write_text(render(projects), encoding="utf-8")
    old_names, new_names = {p["name"] for p in old}, {p["name"] for p in projects}
    print(f"Updated {args.output}: {len(projects)} projects "
          f"(+{len(new_names - old_names)} / -{len(old_names - new_names)}).")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
