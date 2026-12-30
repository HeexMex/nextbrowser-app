# Automatic CAPTCHA handling

For locally launched, verified Clawbrowser profiles, the desktop monitors the active tab and attempts supported checkbox challenges without invoking a chat agent. Provider credentials and the captcha-service URL are cleared for this path. Attempts are bounded and cancelled when the profile stops.

The supported paths are reCAPTCHA v2 and hCaptcha checkboxes. A challenge is considered verified only after the browser reports a verified result or a response token. Challenges requiring image recognition, audio transcription, Turnstile or reCAPTCHA v3 are not solved by this implementation. A test-key success does not establish production challenge success.

The monitor retries when a widget has not loaded yet, avoids clicking a widget with an existing token, and does not impose a long cooldown on a new challenge at the same URL. Workflow replay repeats only navigation after a verified solve; other actions are never automatically repeated.
