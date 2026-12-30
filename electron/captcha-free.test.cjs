const test = require("node:test");
const assert = require("node:assert/strict");
const { createCaptchaSupervisor, FREE_CAPTCHA_ENV, freeCaptchaArgs, lifecycleCommand } = require("./captcha-free.cjs");

test("recognizes desktop lifecycle commands with flags before the verb", () => {
  assert.equal(lifecycleCommand(["--profile", "test-profile", "--runtime", "clawbrowser", "start", "--format", "json"]), "start");
  assert.equal(lifecycleCommand(["stop", "--profile", "test-profile"]), "stop");
  assert.equal(lifecycleCommand(["--profile", "start", "status"]), undefined);
});

test("supervises only started profiles and bounds repeated checkbox attempts", async () => {
  const calls = [];
  const supervisor = createCaptchaSupervisor({ intervalMs: 1e6, run: async (args) => {
    calls.push(args);
    if (args[0] === "eval") return { code: 0, stdout: JSON.stringify({ ok: true, data: { result: false } }) };
    return { code: 0, stdout: JSON.stringify({ ok: true, data: { captcha: { detected: true, type: "recaptcha_v2", website_url: "https://example.test/", sitekey: "test" } } }) };
  } });
  await supervisor.tick();
  assert.equal(calls.length, 0);
  supervisor.start("test-profile");
  await supervisor.tick();
  await supervisor.tick();
  assert.equal(calls.filter(args => args[1] === "click-and-solve").length, 1);
  assert.deepEqual(calls[2], freeCaptchaArgs("test-profile"));
  supervisor.stop("test-profile");
  await supervisor.tick();
  assert.equal(calls.length, 4);
  supervisor.close();
});

test("does not solve unsupported challenges or reuse provider credentials", async () => {
  let calls = 0;
  const supervisor = createCaptchaSupervisor({ intervalMs: 1e6, run: async () => {
    calls++;
    return { code: 0, stdout: JSON.stringify({ ok: true, data: { captcha: { detected: true, type: "turnstile" } } }) };
  } });
  supervisor.start("test-profile");
  await supervisor.tick();
  assert.equal(calls, 1);
  assert.equal(FREE_CAPTCHA_ENV.NBC_CAPTCHA_SERVICE, "");
  assert.equal(FREE_CAPTCHA_ENV.TWOCAPTCHA_API_KEY, "");
  assert.equal(FREE_CAPTCHA_ENV.CAPMONSTER_API_KEY, "");
  supervisor.close();
});

test("hCaptcha checkbox uses local keyboard actions and verifies a response", async () => {
  const calls = [];
  const statuses = [];
  const supervisor = createCaptchaSupervisor({ intervalMs: 1e6, onStatus: s => statuses.push(s), run: async args => {
    calls.push(args);
    if (args[1] === "detect") return { code: 0, stdout: JSON.stringify({ ok: true, data: { captcha: { detected: true, type: "hcaptcha", website_url: "https://example.test/" } } }) };
    return { code: 0, stdout: JSON.stringify({ ok: true, data: { result: true } }) };
  } });
  supervisor.start("test-profile");
  await supervisor.tick();
  assert.deepEqual(JSON.parse(calls.find(args => args[0] === "actions")[1]), [{ type: "press", key: "Tab" }, { type: "press", key: "Space" }]);
  assert.equal(statuses.at(-1), "verified");
  supervisor.close();
});

test("an hCaptcha that is still loading does not enter the retry cooldown", async () => {
  let probes = 0;
  const supervisor = createCaptchaSupervisor({ intervalMs: 1e6, run: async args => {
    if (args[1] === "detect") return { code: 0, stdout: JSON.stringify({ ok: true, data: { captcha: { detected: true, type: "hcaptcha", website_url: "https://example.test/" } } }) };
    probes++;
    return { code: 0, stdout: JSON.stringify({ ok: true, data: { result: false } }) };
  } });
  supervisor.start("test-profile");
  await supervisor.tick();
  await supervisor.tick();
  assert.equal(probes, 2);
  supervisor.close();
});

test("does not click a previously verified widget", async () => {
  const calls = [];
  const supervisor = createCaptchaSupervisor({ intervalMs: 1e6, run: async args => {
    calls.push(args);
    const data = args[0] === "eval" ? { result: true } : { captcha: { type: "recaptcha_v2", detected: true } };
    return { code: 0, stdout: JSON.stringify({ ok: true, data }) };
  } });
  supervisor.start("test-profile");
  await supervisor.tick();
  assert.equal(calls.length, 2);
  assert.equal(calls.some(args => args[1] === "click-and-solve"), false);
  supervisor.close();
});

test("a fresh challenge at the same URL is not held for a minute after success", async () => {
  let attempts = 0;
  const supervisor = createCaptchaSupervisor({ intervalMs: 1e6, run: async args => {
    let data;
    if (args[1] === "detect") data = { captcha: { type: "recaptcha_v2", detected: true, website_url: "https://example.test/", sitekey: "test" } };
    else if (args[0] === "eval") data = { result: false };
    else { attempts++; data = { captcha: { status: "verified" } }; }
    return { code: 0, stdout: JSON.stringify({ ok: true, data }) };
  } });
  supervisor.start("test-profile");
  await supervisor.tick();
  await supervisor.tick();
  assert.equal(attempts, 2);
  supervisor.close();
});

test("stopping a profile aborts an in-flight detection before solving", async () => {
  let finish;
  let capturedSignal;
  let calls = 0;
  const supervisor = createCaptchaSupervisor({ intervalMs: 1e6, run: (args, env, signal) => {
    calls++;
    capturedSignal = signal;
    return new Promise(resolve => { finish = resolve; });
  } });
  supervisor.start("test-profile");
  const pending = supervisor.tick();
  supervisor.stop("test-profile");
  assert.equal(capturedSignal.aborted, true);
  finish({ code: 0, stdout: JSON.stringify({ ok: true, data: { captcha: { detected: true, type: "recaptcha_v2" } } }) });
  await pending;
  assert.equal(calls, 1);
  supervisor.close();
});
