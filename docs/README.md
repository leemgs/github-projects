# github-projects docs

> `docs/` is the GitHub Pages site for this repository: a **project listing page** (`index.html`) and a **browser-based bulk secret updater** (`secrets.html`), both fed by the bundled `projects.json`. This page maps how the files in this folder fit together. / 이 폴더의 페이지·스크립트·데이터 관계를 한 장으로 정리한 안내판입니다.

> [!NOTE]
> This README is a guide, not part of the web app. Do not edit `vendor/libsodium/` — it is a vendored copy with its own [README](vendor/libsodium/README.md).

---

## At a glance / 한눈에 보기

| Item | Value | Source |
|---|---|---|
| Pages | **2** — `index.html` (listing), `secrets.html` (bulk updater) | `docs/*.html` |
| Shared script | `assets/site.js` — access-code gate | `docs/assets/` |
| Data file | `projects.json` — bundled project list, also the updater's target set | root README "Editing the project list" |
| Vendored library | `vendor/libsodium/` — sealed-box encryption for `secrets.html` | root README "How it works technically" |
| Refresh workflow | `update-projects.yml` — daily 03:17 UTC + manual run | `.github/workflows/` |
| Access gate | Client-side code gate; only SHA-256 digests are stored | `config/access.json`, root README "Security" |

### Data snapshot (산출, 2027-01-02 기준)

Counted directly from `docs/projects.json`. The workflow rewrites this file whenever the list changes, so current values may differ.

| Item | Value | Source |
|---|---|---|
| Entries | **20** | top-level JSON array |
| Fields per entry | 8 — `name`, `description`, `html_url`, `homepage`, `has_pages`, `language`, `pushed_at`, `updated_at` | every entry has all 8 |
| `pushed_at` range | 2026-12-28 ~ 2027-01-01 (UTC) | min/max of `pushed_at` |
| `updated_at` range | 2026-12-27 ~ 2026-12-29 (UTC) | min/max of `updated_at` |

```mermaid
pie showData
    title Primary language per entry (산출, 2027-01-02 기준)
    "Python" : 9
    "JavaScript" : 6
    "HTML" : 2
    "none" : 2
    "Shell" : 1
```

---

## Page map / 페이지 맵

| Page | `<title>` / `<h1>` | What it shows | Reads |
|---|---|---|---|
| `index.html` | GitHub Projects · **Published Projects** | Cards for websites and web apps published with GitHub Pages; search, sort (Name A–Z / Recently updated), language filter, and a "LIVE INDEX" language bar panel with a "Sources and coverage" note | `projects.json` + one live `api.github.com/users/leemgs/repos` call (100 most recently updated) |
| `secrets.html` | Bulk Secret Updater | Four-step flow for rotating `GMAIL_APP_PASSWORD`: 01 Load → 02 Check → 03 Preview (review, no writes) → 04 Apply (writes) | `projects.json`, GitHub REST API, `vendor/libsodium/` |

Both pages load `assets/site.js` (gate) and the shared theme script `/assets/site-theme.js` from the owner's site root, and are bilingual (EN / 한국어).

---

## Data flow / 데이터 흐름

```mermaid
flowchart LR
    subgraph GA["⏰ GitHub Actions"]
        WF["update-projects.yml<br/>daily 03:17 UTC"]
    end
    PY["tools/update_projects_json.py<br/>lists Pages-enabled public repos"]
    PJ[("docs/projects.json")]
    BUILD["POST pages/builds<br/>redeploy"]
    API["api.github.com<br/>users/leemgs/repos<br/>100 most recent"]
    ACC[("config/access.json<br/>digests only")]
    subgraph WEB["🌐 docs/ (GitHub Pages)"]
        GATE["assets/site.js<br/>code gate"]
        IDX["index.html<br/>listing"]
        SEC["secrets.html<br/>bulk updater"]
        SOD["vendor/libsodium<br/>sealed box"]
    end
    GH["GitHub Actions secrets<br/>of each target repo"]
    CLI["tools/bulk_update_gmail_secret*.py/.sh<br/>CLI alternative"]

    WF --> PY --> PJ
    WF -- "if changed: commit" --> BUILD
    ACC --> GATE
    GATE --> IDX
    GATE --> SEC
    PJ -- "fetch" --> IDX
    API -- "overlay recent entries" --> IDX
    PJ -- "fetch targets" --> SEC
    SOD --> SEC
    SEC -- "encrypted PUT" --> GH
    PJ --> CLI
    CLI -- "encrypted PUT" --> GH
```

> [!IMPORTANT]
> The live API call sees only the **100 most recently updated** repositories, so it can refresh entries but cannot replace the bundled list. If the API fails, the bundled list is shown as is; both requests time out after five seconds (root README "Automatic refresh").

---

## Feature cards / 기능 카드

| | Feature | What it does | Source |
|---|---|---|---|
| 🗂️ | Project cards | Lists every entry of `projects.json`, refreshed by the live API overlay | `index.html` |
| 🔎 | Search · sort · filter | Search box, Name (A–Z) / Recently updated sort, language filter | `index.html` |
| 📊 | Language bars | Bars follow filters; one primary language per repository; not lines of code | `index.html` "How to read" |
| 🔑 | Bulk secret rotation | Load → Check → Preview (dry-run) → Update selected repos, with progress bar and per-repo log | root README "Option 1" |
| 🔒 | Client-side encryption | Encrypts each value with the repo public key via self-hosted libsodium; token held in tab memory only | root README "How it works technically" |
| 🚪 | Access-code gate | Convenience gate only; files stay public | root README "Security" |

### Bulk updater flow / 변경 전 확인 단계

```mermaid
flowchart LR
    A["01 Load<br/>projects.json"] --> B["02 Check<br/>presence, not value"]
    B --> C["03 Preview<br/>would update / create / skip"]
    C -->|"verify scope and value"| D["04 Apply<br/>writes to selected repos"]
    D --> E["log: updated / created /<br/>skipped / failed"]
    style D fill:#fee2e2,stroke:#ef4444,color:#7f1d1d
```

> [!WARNING]
> Step 04 writes to the selected repositories. Existing secret values cannot be retrieved by this tool (page text on `secrets.html`).

---

## Update & run steps / 갱신·실행

1. **Automatic** — `Refresh project list` runs daily at 03:17 UTC: `python3 tools/update_projects_json.py --owner … --self-repo … --output docs/projects.json`; if the file changed it commits and requests a Pages build.
2. **Manual refresh** — Actions → *Refresh project list* → *Run workflow*.
3. **Local checks** (root README):
   ```sh
   python3 -m compileall -q tools
   bash -n tools/bulk_update_gmail_secret_gh.sh
   bash tools/test_bulk_update_gmail_secret_gh.sh
   node --test tools/test_project_list.js
   ```
4. **Edit the list by hand** — keep each entry's `html_url` accurate; it decides which `owner/repo` the updater touches.

---

## Folder tree / 폴더 구조

```
docs/
├── index.html            project listing (Pages root)
├── secrets.html          bulk secret updater
├── projects.json         bundled project list = updater targets
├── assets/
│   ├── site.js           access-code gate
│   └── github-mark.svg
├── config/access.json    gate config (digests only)
├── vendor/libsodium/     vendored libsodium.js (do not edit)
│   ├── libsodium.js
│   ├── libsodium-wrappers.js
│   ├── LICENSE
│   └── README.md
└── README.md             this guide
```

## Where to start / 어디서부터 읽을까

1. **Browse projects** → open the listing page (root README "Live site").
2. **Rotate `GMAIL_APP_PASSWORD`** → [Bulk updater flow](#bulk-updater-flow--변경-전-확인-단계), then root README "Rotating `GMAIL_APP_PASSWORD`".
3. **A project is missing** → check the latest *Refresh project list* run, then `tools/update_projects_json.py`.
4. **Prefer the terminal** → [`tools/README.md`](../tools/README.md).
