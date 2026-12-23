# Development

This guide covers local development for Velair.

## Requirements

- Home Assistant development or test instance.
- Python compatible with the Home Assistant version you target.
- Node.js and npm for the frontend build.

## Backend Checks

Run from the repository root:

```powershell
python -m pip install -r tests/requirements.txt
python -m unittest discover -s tests
```

Install these standalone test dependencies in your development virtual
environment. They include the registry-entry library used by the fixtures and,
on Windows, timezone data. The separate real Home Assistant blueprint suite has
its own dependency file.

Backend tests are split by responsibility under `tests/backend/`:

- `helpers.py` provides Home Assistant stubs and scheduler fixtures.
- `test_models.py` covers storage/model normalization.
- `test_scheduler_application.py` covers scheduler services, overrides, portability, and climate application behavior.
- `test_next_events.py` covers next-event calculations.
- `test_templates.py` covers default and stored template behavior.

When deeper Home Assistant coverage is needed, prefer Home Assistant-style tests that interact through public integration boundaries: config entry setup, service calls, entity states, registries, and events. Avoid asserting against private implementation details unless the test is deliberately documenting a narrow internal contract.

## Frontend typography

Use the shared Lit values in [typography.ts](../../frontend/src/velair/styles/typography.ts)
for the panel, dashboard cards and editors. Choose by role so a change to one
role leaves other text at the same size intact.

| Role | Size | Weight |
| --- | --- | --- |
| Page title | `page` 20 px | `semibold` 600 |
| Dialog or standalone card title | `dialog` 18 px | `semibold` 600 |
| Prominent heading | `heading` 16 px | `semibold` 600 |
| Section title or item name | `section` 14 px | `semibold` 600 |
| Body and standard controls | `body` 14 px | `regular` 400 |
| Compact action | `action` 13 px | `medium` 500 |
| Help, description or summary | `secondary` 12 px | `regular` 400 |
| Compact label | `compact` 11 px | `medium` 500 |
| Repeated minimum and maximum labels inside schedule inputs | `rangeLabel` 9 px or `rangeLabelNarrow` 8 px at widths up to 600 px | `semibold` 600 |

Include `typographyBase` in an independent shadow root. Components using
`baseStyles` or `cardStyles` already receive it. It keeps the Home Assistant
typeface and sets consistent defaults for native controls, strong and small text.

```ts
import { css } from "lit";
import { fontSize, fontWeight, typographyBase } from "../styles/typography";

const styles = [typographyBase, css`
  .zone-name {
    font-size: ${fontSize.section};
    font-weight: ${fontWeight.semibold};
  }
`];
```

Use `metric` for prominent readings, `touch` for larger touch inputs and
`chart` only for dense graph or timeline annotations. Keep customizable
Everyday values and responsive setpoints intact. Check narrow layouts with
long names, decimal ranges and both 12-hour and 24-hour time controls.
When the scale changes, review the [visual references](quality.md) and run
the typography tests alongside the full frontend suite.

## Frontend Checks

Run from `frontend`:

```powershell
npm.cmd run test
npx.cmd tsc --noEmit
npm.cmd run build
```

Frontend behavior tests live under `frontend/tests/` and run with Vitest. Use them for pure TypeScript logic such as schedule calculations, timeline projection, formatting, validation, derived view data, and controller workflows.

The `frontend/tests/components/` folder contains lightweight jsdom smoke tests for frontend entrypoint registration. These tests are not a full browser replacement, but they catch broken custom-element registration and basic panel rendering before manual Home Assistant testing.

Python frontend tests live under `tests/frontend/`. They cover Home Assistant panel registration and a limited set of temporary source/bundle contracts that do not yet have TypeScript or browser coverage. New frontend behavior should normally be covered with Vitest first.

The normal build generates a development build identifier for the Settings maintenance section. For release packaging:

```powershell
npm.cmd run build:release
```

Release builds show the integration version from `custom_components/velair/manifest.json`.

## Public Screenshot Tooling

Public capture drivers, plans and fictional household setup live in
`scripts/screenshots/`. Its `browser/` directory contains the browser drivers;
`fixtures/ha_components/` contains the capture-specific virtual Home Assistant
devices. These are development tools and are not part of the integration bundle.

Their Python and browser regressions live in `tests/screenshots/`. Website theme
and navigation tests remain in `tests/website/`; frontend behavior tests remain
in `frontend/tests/` and `frontend/e2e/`. The capture drivers reuse the existing
Home Assistant quality harness and E2E helpers, with Playwright resolved from
the frontend's installed dependencies.

See the [public screenshot workflow](../../scripts/screenshots/README.md) for
generation and validation commands. Final documentation images remain in
`screenshots/`, and website images in `website/public/assets/screenshots/`.

## Generated Files

Do not edit generated JavaScript files by hand:

```text
frontend/dist/velair-card.js
frontend/dist/velair-card.js.map
custom_components/velair/frontend/velair-card.js
custom_components/velair/frontend/velair-card.js.map
```

The integration-served bundle under `custom_components/velair/frontend/` must be generated before publishing a release because HACS users need a ready-to-load frontend.

The release packager refreshes only its generated `.release/package/`,
`.release/artifacts/` and `.release/lovelace/` directories. Other release and
recovery outputs are preserved. Redirected paths and file collisions are rejected
before any existing output is removed.

## Coding Guidelines

- Keep Home Assistant runtime code asynchronous.
- Mark synchronous Home Assistant listeners and timer handlers with `@callback`
  when they use event-loop-only APIs or mutate runtime state.
- Do not add continuous polling when callbacks or timers can solve the problem.
- Validate climate targets against configured entities before applying any action.
- Preserve heating and cooling support.
- Keep frontend configuration persisted through the backend, not browser storage.
- Keep complete language dictionaries aligned with English. Staged community translations may use the documented English fallback for strings that have not been reviewed yet.
- Prefer small modules with focused responsibilities.
- Add or update tests when changing behavior.

## Frontend Change Workflow

When changing the frontend, start from the user workflow and follow the responsibility boundaries. The canonical frontend module map and dependency direction live in [Architecture](architecture.md); detailed frontend build and translation notes live in [Frontend](frontend.md).

1. Update `views/` when the change is mostly layout or visible UI.
2. Update `controllers/` when the change handles user actions, draft state, validation, or derived view data.
3. Update `domain/` when the change is a pure calculation or transformation.
4. Update `api/client.ts` when the change needs a backend WebSocket command.
5. Update `components/velair-card-element.ts` only for element-owned state, lifecycle, API client creation, or top-level wiring.
6. Update `styles/` for CSS and `translations/` for user-facing text.

Example: adding a new action to the Schedules tab usually touches:

```text
views/schedule-view.ts
controllers/schedule-actions.ts
api/client.ts
custom_components/velair/api.py
tests/
translations/
```

It should not require browser storage. If data must survive reloads or different devices, it belongs in backend storage.

## Manual Test Instance

Use a non-critical Home Assistant instance and safe climate entities. Do not test against hardware where an unexpected temperature change would create discomfort or waste energy.

See [manual-testing.md](manual-testing.md) for the full checklist.

## Release Checklist

1. Update `custom_components/velair/manifest.json` version.
2. Update `frontend/package.json` version if needed.
3. Create `.github/release-notes/v<version>.md` from the approved release-notes
   draft. Keep the versioned title, include only changes users can observe
   relative to the previous published version, and use the standard
   icon-prefixed headings only for sections that apply.
4. Run backend and documentation tests.
5. Run frontend unit tests.
6. Run TypeScript check.
7. Run `npm.cmd run build:release`.
8. Verify the generated integration bundle is updated.
9. Update documentation and screenshots.
10. Create and push a matching release tag, such as `v<version>`.
11. Confirm the GitHub Release workflow publishes the versioned release notes
    and attaches:
    - `velair.zip` for HACS and manual installation
    - `velair-lovelace-resource-<version>.zip`
12. Confirm the `Validate` workflow passes HACS validation without ignored checks.
13. Confirm the `Validate` workflow passes Hassfest.

## GitHub Actions

CI runs on pushes to `main` and pull requests. It executes backend tests, frontend tests, TypeScript checks, and a frontend build. Successful frontend jobs upload short-lived artifacts so maintainers can test the exact bundle produced by a pipeline:

Selected changes also run real Home Assistant browser journeys and reproducible
household workloads. See [Quality checks and release evidence](quality.md) for
local execution, observation-mode results, comparisons and calibration.

- `velair-custom-component`: complete integration folder for copying to Home Assistant `custom_components`.
- `velair-lovelace-resource`: compiled frontend resource files for advanced manual Lovelace testing.

The release workflow runs manually or when pushing a `v*` tag. It requires
`.github/release-notes/v<version>.md`, validates that the notes and tag match the
integration version, builds the release frontend bundle, packages installable
zips, uploads them as workflow artifacts, and publishes the versioned notes and
assets when the workflow was triggered by a tag.

You can push a tag, save a draft release, or publish the release directly in
GitHub. The workflow attaches missing validated assets to an existing mutable
release, preserving its title, notes and public visibility. It creates and publishes
a draft when no release exists. Existing public files with different content
are not overwritten, and GitHub immutable releases cannot accept new files.
Recovery of an existing tag uses explicit tag/SHA/run inputs from main, as described in
[Release publication and recovery](quality.md#release-publication-and-recovery).

Watch **Publish exact validated assets** in the tag's **Release** run. Once
that job succeeds, both ZIPs are available even while the performance jobs
are running. A manually published release can appear before HACS can download
`velair.zip`. Creating a release for an existing tag does not push the tag again.

The validate workflow runs HACS validation and Hassfest on pushes, pull
requests, a daily schedule, and manual dispatch. These checks protect Velair's
compatibility with the default HACS store.

The separate Pages workflow publishes only `website/public` after website
changes reach `main`. Before the first deployment, enable **GitHub Actions** as
the publishing source under **Settings > Pages** in the repository. The static
site uses relative asset paths. Capture tooling and website tests remain outside
the public directory.

## HACS Default Repository

HACS and manual installations use the same `velair.zip`. Extract its contents
directly into `custom_components/velair/`. The archive must contain
`manifest.json` at its root. The default branch is hidden in HACS because
it has no release ZIP.

Prefer pushing a tag or saving a draft so the ZIP is available when the
release becomes visible. A public release without its ZIP can fail to install.
Older versioned integration ZIPs include the enclosing `velair/` folder.
Extract those into `custom_components/` or copy `custom_components/velair/`
from the corresponding tag.

Velair is listed in the default HACS integration registry as
[`cgonfer/velair`](https://github.com/hacs/default/blob/master/integration).
Users should install it by searching for **Velair** in HACS; adding it as a
custom repository is no longer required.

For every release, keep HACS validation and Hassfest green, include every
runtime file under `custom_components/velair/`, publish the versioned release
notes, and verify that the packaged integration installs without requiring a
custom repository override.
