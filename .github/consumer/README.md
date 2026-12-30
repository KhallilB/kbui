# Consumer install check

Run `bun run build && bun run test:consumer` from the repository root. Each install runs outside the workspace in its own temporary directory. The check needs npm registry access for peers and a loopback port for the release rehearsal. It never publishes packages.

- The minimal Bun consumer installs the React and tokens tarballs. It checks installed versions, compiles the app and declarations, and loads the runtime exports and styles. Prerelease builds use `bun run test:consumer --root-only` to run this check alone.
- The full Bun consumer also installs CSS, chat-core and chat. It checks the Node version guard, chat declarations and imports, and every component stylesheet. Bun 1.3.11 looks up chat-core on npm even when both tarballs are supplied, so this fixture pins `@kb.ui/chat-core` in `overrides` to the local `file:../` tarball.
- The clean npm consumer installs chat-core and chat from two loopback release URLs. It uses no overrides. The check rejects a nested copy of chat-core, a different download URL or a dependency that doesn't pin the packed core version.

## Install a chat release before npm publication

In a clean project, set `CORE_URL` and `CHAT_URL` to the two GitHub release tarball URLs. Use the exact chat-core version listed in chat's dependencies. The two releases can have different versions.

```sh
npm install --no-audit --no-fund "$CORE_URL" "$CHAT_URL"
npm ls --all
node --input-type=module -e 'await import("@kb.ui/chat")'
```

The [release workflow](../workflows/release.yml) runs the same installer against uploaded assets. Ubuntu and Windows must pass before npm publication. macOS runs alongside them. Base releases use Bun to install React, tokens and CSS.
