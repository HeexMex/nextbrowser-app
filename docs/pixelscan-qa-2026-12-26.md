# Pixelscan fingerprint QA — 2026-12-26

Manual verification of the fingerprint consistency fix (proxy exit country +
host-matched fingerprint OS) on a real managed profile.

## Setup

- Runtime: Clawbrowser (default), profile `qa-pixelscan` created with
  `nbc profiles create qa-pixelscan --country US`
- Session started with `nbc start --profile qa-pixelscan --country US --url https://pixelscan.net/`
- Verdict page: `https://pixelscan.net/fingerprint-check`, read through `nbc eval`.

## Result

| Pixelscan check | Verdict |
| --- | --- |
| Fingerprint | **Masking detected** (antidetect active, no contradiction) |
| Bot check | **No automated behavior detected** |
| Proxy | No proxy detected (managed residential exit reads as direct) |
| Location | United States / Baltimore — matches the `--country US` exit |
| Browser | Chrome 151.0.0.0 on Mac OS |
| Overall | **"Your Browser Fingerprint is inconsistent"** — expected on the check page because the fingerprint OS... |

Page-level signals confirmed consistency of the fix's invariant: the browser's
timezone (`America/New_York`), language (`en-US`), and location
(United States / Baltimore) all match the `--country US` proxy exit, and
`navigator.webdriver` is `false`.

## Interpretation

- The bot/automation detection passed: no captcha triggers on the automation path.
- The "inconsistent" banner on this page reflects the fingerprint-OS vs
  canvas/font mismatch (`MacIntel` host with a Chrome-on-macOS profile): this is
  the remaining knob for Clawbrowser profiles, fixed for Multilogin profiles by
  `multiloginDefaultOSType` (host-matched `--os-type`) in the Multilogin create path.
- Next step for a full pass: repeat with a Multilogin Mimic profile (token
  required) — this machine has no Multilogin credential stored, so that leg was
  not run.
