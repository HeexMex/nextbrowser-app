# Captcha solving setup — free paths first (2026-12-26)

Nextbrowser ships its own captcha-service backend; the app's `nb_live_…` API
key authenticates to it. Add to `~/.zshrc` (no paid provider keys needed):

```bash
export NBC_CAPTCHA_SERVICE="https://core.nextbrowser.com"
export NBC_CAPTCHA_SERVICE_TOKEN="<the nb_live_… api_key from ~/.nextbrowser/runtime/config/config.json>"
```

Verified live on 2026-12-26:
- `POST /v1/transcribe` — free whisper transcription (`{"text":"1 2 3 4 5"}` from
  a synthesized voice file): the audio strategy needs no 2captcha key.
- `POST /v1/solve` — accepted and billed at cost 0 (`/v1/stats/me` shows
  requests/solves counters), but currently fails server-side with
  `ERROR_PAGEURL` when forwarding to 2captcha: the backend drops `website_url`
  before the provider call. Until fixed server-side, provider delegation
  (hCaptcha/Turnstile/v3/image challenges) stays unavailable; clicking and
  audio strategies work without any paid keys.
- `nbc captcha click-and-solve` → `checkbox_clicked: true, status: verified`
  on the live Google widget.

Cost check: `/v1/stats/me` reported `"cost": 0` for the probe requests.
