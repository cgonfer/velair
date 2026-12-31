# Pause a zone while windows are open blueprint changelog

## 1.2.0 - Velair 1.9.3-beta.23

- Add **Turn off and allow external adjustments** (`turn_off_once`). This option
  requires Velair 1.9.3-beta.23 or newer. The existing `turn_off` default,
  `none` option, pause IDs and contact delays are unchanged.

## 1.1.0 - Velair 1.9.3-beta.7

- Use Home Assistant's general language for diagnostic notifications when Velair's notification text service is available, with English fallback for missing translations.
- Keep English diagnostic notifications when that service is unavailable; control actions and notification recovery are unchanged.


## 1.0.0 - Velair 1.6.0

- Initial public version.
- Pauses multiple managed climates while an opening remains open and resumes
  only the pause reason owned by the automation.
- Reports unavailable contacts, revalidates aggregate state per climate, and
  reconciles safely after a Home Assistant restart without polling.

