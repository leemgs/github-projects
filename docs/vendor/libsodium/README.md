# Vendored: libsodium.js 0.7.13 (ISC)

Used by `docs/secrets.html` to encrypt secrets with a libsodium sealed box in the
browser, as the GitHub Actions secrets API requires. Self-hosted on purpose: the
page handles a GitHub token and a password, so no third-party script runs on it.

| File | Source (npm, exact version) | SHA-256 |
| --- | --- | --- |
| `libsodium.js` | `libsodium@0.7.13/dist/modules/libsodium.js` | `ff3c1112341391785c9ab3e85313975a3d7614e63b3d3efac3ca6d9867a876d6` |
| `libsodium-wrappers.js` | `libsodium-wrappers@0.7.13/dist/modules/libsodium-wrappers.js` | `1261af2abd7cdee94e8665b3dfd4e57ab06c064e0e983690f6085e7960a7222e` |

Load order matters: `libsodium.js` first, then `libsodium-wrappers.js`.
To upgrade, download both files from the same npm version and update the hashes.
