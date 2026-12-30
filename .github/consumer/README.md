# Consumer install check

Run `bun run build && bun run test:consumer` from the repository root to pack the current React and tokens packages and install their tarballs in a temporary consumer outside the workspace. The check runs the installed-version guard, typechecks `app.tsx`, and runs `smoke.ts`. Any failure stops the check; temporary files are removed on success or failure. PR CI runs `bun run test:artifacts` in **Check: code** so the consumer installs the same React and tokens archives that passed content checks. It does not publish packages.

The `install` and `install-macos` jobs in [`release.yml`](../workflows/release.yml) use this fixture on Ubuntu, Windows and macOS with the uploaded React and tokens release tarball URLs. Real npm publishing remains in that release workflow, after the Ubuntu and Windows installs pass; the macOS install runs alongside it. This fixture is not part of the workspace.
