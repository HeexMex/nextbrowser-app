// Only the checkbox strategy is available without a solver service. Never
// inherit provider credentials or the desktop's service (which can offload
// to paid providers). An audio challenge is left for the user to complete.
const FREE_CAPTCHA_ENV = Object.freeze({
  NBC_CAPTCHA_SERVICE: "", NBC_CAPTCHA_SERVICE_TOKEN: "",
  NBC_CAPTCHA_PROVIDER: "", NBC_FALLBACK_PROVIDER: "",
  TWOCAPTCHA_API_KEY: "", CAPMONSTER_API_KEY: "",
});
const profileSolves = new Map();
async function runExclusive(profile, operation) {
  const key = profile || "";
  const previous = profileSolves.get(key) || Promise.resolve();
  let release;
  const turn = new Promise(resolve => { release = resolve; });
  profileSolves.set(key, turn);
  try { await previous; return await operation(); }
  finally { if (profileSolves.get(key) === turn) profileSolves.delete(key); release(); }
}

function freeCaptchaArgs(profile) {
  return ["captcha", "click-and-solve", "--challenge-mode", "audio",
    "--captcha-service", "", "--provider", "", "--api-key", "",
    "--fallback-provider", "", "--fallback-api-key", "", "--format", "json",
    ...(profile ? ["--profile", profile] : [])];
}

function lifecycleCommand(args) {
  // Desktop lifecycle calls use global profile/runtime flags before the verb.
  for (let i = 0; i < args.length; i++) {
    if (["--profile", "--runtime", "--format", "--browser-bin", "--runtime-bin"].includes(args[i])) { i++; continue; }
    if (args[i].startsWith("-")) continue;
    return ["start", "stop"].includes(args[i]) ? args[i] : undefined;
  }
}

async function attemptHcaptcha(run, session, expectedURL) {
  if (!expectedURL) return { attempted: false, verified: false };
  const suffix = ["--format", "json", ...(session.profile ? ["--profile", session.profile] : [])];
  const command = async args => {
    const result = await run([...args, ...suffix], session.env, session.controller.signal);
    if (result.code !== 0 || session.controller.signal.aborted) throw new Error("CAPTCHA action failed");
    const payload = JSON.parse(result.stdout || "{}");
    if (!payload.ok) throw new Error("CAPTCHA action failed");
    return payload.data?.result;
  };
  const frame = `Array.from(document.querySelectorAll('iframe')).find(e => { try { const h = new URL(e.src).hostname; return (h === 'hcaptcha.com' || h.endsWith('.hcaptcha.com')) && /checkbox/i.test(e.title) && e.getBoundingClientRect().width > 0; } catch { return false; } })`;
  const samePage = `location.href === ${JSON.stringify(expectedURL)}`;
  const focused = await command(["eval", `(()=>{if(!(${samePage}) || document.querySelector('[name="h-captcha-response"]')?.value)return false;const e=${frame};if(!e)return false;e.focus();return document.activeElement===e})()`]);
  if (focused !== true) return { attempted: false, verified: false };
  // Keep the keyboard sequence on one warm browser connection. Splitting it
  // across CLI launches added seconds and left focus exposed between commands.
  await command(["actions", JSON.stringify([{ type: "press", key: "Tab" }, { type: "press", key: "Space" }]), "--return-state=false"]);
  await new Promise(resolve => setTimeout(resolve, 500));
  const verified = await command(["eval", `(${samePage}) && Boolean(document.querySelector('[name="h-captcha-response"]')?.value)`]) === true;
  return { attempted: true, verified };
}

// Poll only sessions launched and verified by the desktop. One call at a time
// across profiles prevents a large number of running profiles spawning CLIs.
function createCaptchaSupervisor({ run, onStatus = () => {}, intervalMs = 2000, retryMs = 5000 }) {
  const sessions = new Map();
  let running = false;
  let timer;
  let closed = false;
  function schedule() {
    if (closed || timer || !sessions.size) return;
    timer = setTimeout(() => { timer = undefined; void tick(); }, intervalMs);
    timer.unref?.();
  }
  async function tick() {
    if (running || closed) return;
    running = true;
    try {
      for (const [key, session] of sessions) {
        if (closed) break;
        try {
          const found = await run(["captcha", "detect", "--format", "json", ...(session.profile ? ["--profile", session.profile] : [])], session.env, session.controller.signal);
          if (sessions.get(key) !== session) continue;
          const payload = JSON.parse(found.stdout || "{}");
          const captcha = payload?.data?.captcha;
          if (found.code !== 0 || !payload.ok) { onStatus("detect_failed"); continue; }
          if (!captcha?.detected || !["recaptcha_v2", "hcaptcha"].includes(captcha.type)) { session.last = undefined; continue; }
          const fingerprint = `${captcha.type}\n${captcha.website_url || ""}\n${captcha.sitekey || ""}`;
          // A new widget can appear at the same URL immediately after a
          // successful solve. Only failed attempts need a retry delay; a
          // present response token prevents clicking an already-solved one.
          if (session.last === fingerprint && !session.lastVerified && Date.now() - session.lastAttempt < retryMs) continue;
          if (captcha.type === "hcaptcha") {
            const result = await runExclusive(session.profile, () => session.controller.signal.aborted ? { attempted: false } : attemptHcaptcha(run, session, captcha.website_url));
            if (result.attempted) {
              session.last = fingerprint;
              session.lastAttempt = Date.now();
              session.lastVerified = result.verified;
              onStatus(result.verified ? "verified" : "not_verified");
            }
            continue;
          }
          // The detector reports a mounted widget even after verification. Do
          // not keep clicking it while its response token is still present.
          const checked = await run(["eval", 'Boolean(document.querySelector("#g-recaptcha-response")?.value)', "--format", "json", ...(session.profile ? ["--profile", session.profile] : [])], session.env, session.controller.signal);
          if (sessions.get(key) !== session) continue;
          const response = JSON.parse(checked.stdout || "{}");
          if (checked.code !== 0 || !response.ok || response.data?.result !== false) continue;
          session.last = fingerprint;
          session.lastAttempt = Date.now();
          const solved = await runExclusive(session.profile, () => session.controller.signal.aborted ? undefined
            : run(freeCaptchaArgs(session.profile), session.env, session.controller.signal));
          if (solved) {
            const result = JSON.parse(solved.stdout || "{}");
            session.lastVerified = solved.code === 0 && result?.data?.captcha?.status === "verified";
            onStatus(session.lastVerified ? "verified" : "not_verified");
          }
        } catch { onStatus("unavailable"); }
      }
    } finally { running = false; schedule(); }
  }
  return {
    start(profile, env = {}) { if (closed) return; this.stop(profile); sessions.set(profile || "", { profile, env, controller: new AbortController() }); onStatus("started"); schedule(); },
    stop(profile) { sessions.get(profile || "")?.controller.abort(); sessions.delete(profile || ""); if (!sessions.size && timer) { clearTimeout(timer); timer = undefined; } },
    close() { closed = true; for (const session of sessions.values()) session.controller.abort(); sessions.clear(); if (timer) clearTimeout(timer); timer = undefined; },
    tick,
  };
}

module.exports = { FREE_CAPTCHA_ENV, freeCaptchaArgs, lifecycleCommand, runExclusive, attemptHcaptcha, createCaptchaSupervisor };
