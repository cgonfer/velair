# Velair
Climate automation that adapts to your life.

[Explore Velair on the project website](https://cgonfer.github.io/velair/)

[![Version](https://img.shields.io/badge/version-1.9.3--beta.19-blue?style=for-the-badge)](https://github.com/cgonfer/velair/releases)
[![Last commit](https://img.shields.io/github/last-commit/cgonfer/velair?style=for-the-badge)](https://github.com/cgonfer/velair/commits/main/)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-Community%20Forum-blue?logo=home-assistant&style=for-the-badge)](https://community.home-assistant.io/t/velair-local-first-climate-scheduling-for-home-assistant-climates/1015394)
[![HACS](https://img.shields.io/badge/HACS-default-41BDF5?style=for-the-badge)](https://www.hacs.xyz/docs/use/repositories/dashboard/)
[![Buy me a Coffee](https://img.shields.io/badge/Donate-Buy%20me%20a%20coffee-yellow?logo=buy-me-a-coffee&style=for-the-badge)](https://www.buymeacoffee.com/cgonfer)
[![PayPal](https://img.shields.io/badge/Donate-PayPal-blue?logo=paypal&style=for-the-badge)](https://www.paypal.me/cristiangonfer94)

![Velair Logo](custom_components/velair/brand/logo_readme.png)


Velair brings local-first scheduling to the `climate.*` entities you already use in Home Assistant. Plan heating and cooling from its sidebar panel, and add the optional Lovelace card if you want to check on a room or control it from your dashboard.

Velair works with your existing thermostat integration rather than replacing it. Its scheduler runs in Home Assistant; whether the device itself needs a cloud connection depends on that integration.

## Why Velair Exists

I started Velair because the scheduling features I used in a vendor app were becoming harder to use as subscriptions and rate limits changed. I wanted to keep my climate schedules in Home Assistant and make that option useful to people with other compatible thermostats too. It's a community contribution, not a criticism of any brand.

## When plans change

Set up your normal week once. When plans change, switch to another Mode, boost one room, or pause a schedule without rebuilding it. Velair shows what's active and what's coming next for each climate.

## Features

- A weekly schedule editor for each climate, with reusable templates and Profiles, individual days, weekdays/weekend, or all days together.
- A household Base with room Exceptions, so selected rooms can follow another Profile or Default without creating a Mode for every combination.
- Schedule blocks that can set a temperature or range, preserve an externally controlled HVAC mode with Temperature only, change only the HVAC mode, send supported options such as a preset without a temperature, or turn the climate off.
- Manual adjustment when you want to take direct control of a climate.
- [Room groups](docs/user/room-groups.md) give several climates in one room shared
  scheduling and preconditioning while keeping individual observations and Comfort.
- Optional Adaptive Preconditioning and Room Assist for earlier starts and separate room-temperature sensors, with an optional weekly sensor-reference schedule.
- Optional [Supply control](docs/user/shared-climate-supply.md): control a shared heating or cooling switch using hysteresis or reported thermostat activity, with per-thermostat overrides.
- Optional [Planned Return](docs/user/planned-return.md): confirm whole-home absence and prepare for weekly or one-off arrivals, with current control context in Overview and Diagnostics.
- Environmental Comfort and air-quality readings, with optional outdoor comparisons and ventilation guidance. These are observations; Velair does not open windows or adjust the climate based on them.
- See what Velair is doing in Overview, investigate problems in Diagnostics, or control one or more thermostats from your dashboard.
- Home Assistant entities, services, events, and blueprints for automations. Compatible external controllers can also receive published schedules.

Velair's interface is available in English, Spanish, German, French, Italian,
Dutch, Polish, Russian, and Portuguese for Brazil and Portugal.

## Screenshots

Explore [more screenshots](docs/project/screenshots.md) for desktop, tablet, and mobile views.

| Desktop | Mobile |
| --- | --- |
| ![Velair overview desktop](screenshots/overview-desktop.png) | ![Velair overview mobile](screenshots/overview-mobile.png) |

## Installation

Velair is available in the default HACS store and can also be installed manually.

1. In HACS, search for **Velair** under integrations and select **Download**.
2. Restart Home Assistant.
3. Add Velair from **Settings > Devices & services** and select the `climate.*` entities it may manage.

[![Open Velair on Home Assistant Community Store (HACS).](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=cgonfer&repository=velair&category=integration)

<details>
  <summary>Manual installation</summary>

  <br>
  Download `velair.zip` from the [GitHub release](https://github.com/cgonfer/velair/releases).
  Create `custom_components/velair/` in your Home Assistant configuration directory
  if needed. Extract the ZIP contents directly into that folder. Check that the
  manifest is at this path:

  ```text
  <home_assistant_config>/custom_components/velair/manifest.json
  ```

  Restart Home Assistant. For a new installation, add Velair from **Settings > Devices & services**.

  See the [installation guide](docs/user/installation.md) for repository-checkout and development-build instructions.
</details>

## Basic Usage

1. Open Velair from the Home Assistant sidebar.
2. Choose one of your managed climates and a day of the week.
3. Add schedule blocks and save the day.

Clone days or create templates when useful. The [usage guide](docs/user/usage.md)
covers the full workflow. Velair follows Home Assistant's temperature unit; if
you are upgrading older data or importing a backup from another unit, read
[Temperature Units and Migration](docs/user/temperature-units.md) first.

Every panel tab and the Default/Profiles and Templates/Climate presets
subsections have a direct URL. Refreshing keeps the current section, and browser
Back/Forward follows your navigation. See
[Panel navigation and direct links](docs/user/usage.md#panel-navigation-and-direct-links)
for the route table and a dashboard-button example.

## Optional Lovelace Card

The sidebar panel is the main Velair experience. Velair automatically registers
and updates the dashboard resource when resources are managed through the Home
Assistant interface. No manual resource setup is needed. After updates, restart
Home Assistant and reload the browser or Home Assistant companion app.

If you manage resources in YAML, follow the
[YAML resource instructions](docs/user/installation.md#resources-managed-in-yaml).

Choose **Climate: Everyday use** in the Velair card editor to switch between
managed thermostats and use Manual, Boost and Pause from your dashboard. See the
[Everyday climate card guide](docs/user/usage.md#everyday-climate-card) for configuration.

For **Climate: Technical view**, add a manual card for one Velair-managed climate:

```yaml
type: custom:velair-card
view: climate
selected_entity: climate.living_room
```

Replace `climate.living_room` with your managed climate. The
[card usage guide](docs/user/usage.md#climate-status-and-control-card) covers the
visual editor, other views, actions, and display options. If Home Assistant shows a
custom element error, see [troubleshooting](docs/user/troubleshooting.md).

For household presence and One-off return controls, add a card with
`type: custom:velair-card` and `view: planned-return`. Configure the household
in the sidebar first. Occupancy sources are optional for an explicit one-off
return, which applies Away immediately without them; weekly automation requires
sources. See the [Planned Return card](docs/user/usage.md#planned-return-card).

## Documentation

Start with the [documentation index](docs/README.md), or go directly to the
[usage guide](docs/user/usage.md), [Environmental Comfort](docs/user/comfort.md),
[sensor reference](docs/user/sensors.md), or [troubleshooting](docs/user/troubleshooting.md).

For reusable schedules, see the
[preset and linked-template examples](docs/user/linked-schedule-examples.md):
shared heating routines, Winter/Summer Profiles, independent copies, and
shared-edit troubleshooting.
For automated changes to shared targets and device settings, see
[preset automation examples](docs/user/preset-automations.md).
The [development guide](docs/developer/development.md) covers the repository and
contribution workflow.

## Contributing

I'm Cristian Gonzalez Fernandez, and I maintain Velair in my free time. Reports
from different climate integrations, mobile and tablet feedback, documentation
improvements, and pull requests are all welcome. Please read the
[development guide](docs/developer/development.md) before contributing. I may
not always reply quickly, but I appreciate the feedback. For help, check
[troubleshooting](docs/user/troubleshooting.md) or ask in the
[Home Assistant community thread](https://community.home-assistant.io/t/velair-local-first-climate-scheduling-for-home-assistant-climates/1015394).
To report a reproducible bug, [open an issue](https://github.com/cgonfer/velair/issues).

## Donations

Velair is a community project maintained in free time. If Velair helps simplify your Home Assistant climate setup and you want to support future development, donations are welcome:

[![Buy me a Coffee](https://img.shields.io/badge/Donate-Buy%20me%20a%20coffee-yellow?logo=buy-me-a-coffee&style=for-the-badge)](https://www.buymeacoffee.com/cgonfer)
[![PayPal](https://img.shields.io/badge/Donate-PayPal-blue?logo=paypal&style=for-the-badge)](https://www.paypal.me/cristiangonfer94)

Donations are optional and do not change the best-effort support model, but they are always appreciated.

## License

MIT. See [LICENSE](LICENSE).
