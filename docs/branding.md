# Names and compatibility

The public name is **oh-my-colon3**. The descriptor is "CLI and skills for :3 Code". The repository is `gnahiak2/oh-my-colon3`. `src/brand.ts` defines the CLI's primary package, package aliases, and repository identity.

New install examples use these commands:

```sh
npm i -g oh-my-colon3
omc3 --version
npx oh-my-colon3 --version
```

The `omc3` command stays the same. `omc3` remains an npm package alias. `oh-my-colon3` is deprecated: `omc3 update` moves each install of it to `oh-my-colon3`, and a later release stops publishing it ([Retire the oh-my-colon3 package](releasing.md#retire-the-oh-my-colon3-package)). Until then, keep the releases of all three packages at the same version. The npm name `omc3` belongs to another author.

The website is `https://omc3.dev`, on the Cloudflare Worker `oh-my-colon3`. The previous Pages project, `oh-my-colon3`, redirects to `https://omc3.dev` with HTTP 301 and preserves paths for links in published packages. The root `package.json` homepage supplies the website URL to the site and the npm packages.

## Compatibility identities

These strings identify existing installations. They retain their original values, except the two folder names, which have new names for new installs:

- The user config directory is `~/.config/oh-my-colon3`, or `oh-my-colon3` under `XDG_CONFIG_HOME`. `OMC3_CONFIG_DIR` still overrides it. Earlier releases used `oh-my-colon3`.
- Project state lives in `.omc3/`. Earlier releases used `.omc3/`. omc3 still reads an old folder while the new one does not exist. The `OMC3_*` environment variables stay the same.
- Managed skill markers and manifests retain the package identity `oh-my-colon3`. The retired hook signature, shim signatures, and git exclude delimiters retain their existing text.
- One-shot project shims continue to pin `omc3@<version>`. Public one-shot examples use `npx oh-my-colon3`.
- Release archives keep the prefix `oh-my-colon3-v`. Their executable is `omc3`.
- mise detection accepts both the old and new repository install directories. New commands use `github:gnahiak2/oh-my-colon3`.
- Updates keep the installed npm package name, except `oh-my-colon3`: `omc3 update` installs `oh-my-colon3` and removes `oh-my-colon3`. Version discovery uses the primary `oh-my-colon3` package.

## Prevent drift

Update public copy, command examples, package metadata, and the specification together. Keep historical research and accepted design records accurate to their date. Do not replace compatibility identities with the public brand.

The website source owns final marketing copy. Paper owns layout, typography, color, and spacing. Description fields in Paper use labeled slots with a purpose and an approximate length. Brand names, commands, and functional identifiers stay real. A wording change in the site needs no matching Paper edit. Slot instructions are design notes, not product copy. The site reads its displayed release version from the root `package.json`.

When you update the exported banner, replace its embedded image in both Paper README mockups too. Renaming surrounding text does not update image pixels. Palette previews of color-vision deficiencies are simulations; their shifted colors do not change the production palette.

`test/branding.test.ts` checks public repository links, primary install examples, package aliases, and the naming contract. The site tests check the rendered brand, links, and install commands. Run `mise exec -- bun run verify` at the root, then the site checks from `site/AGENTS.md`.

The Paper file and artwork export process are recorded in [the brand design note](design/brand-rename.md).
The description slots and corrected embedded previews are recorded in [the Paper copy policy](design/paper-drift.md).
