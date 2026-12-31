# Occupancy home and away blueprint changelog

## 1.1.0 - Velair 1.9.3-beta.7

- Use Home Assistant's general language for diagnostic notifications when Velair's notification text service is available, with English fallback for missing translations.
- Keep English diagnostic notifications when that service is unavailable; control actions and notification recovery are unchanged.


## 1.0.0 - Velair 1.6.0

- Initial public version.
- Runs configurable actions after a consolidated occupancy entity remains
  occupied or empty for the selected delay.
- Reports sustained unavailable occupancy state and reconciles safely after a
  Home Assistant restart without polling.

