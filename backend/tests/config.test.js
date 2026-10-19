// La configuración se valida al arrancar: cada caso carga config.js en un proceso aparte.
const { it } = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const SECRETO = "secreto-de-test-con-mas-de-32-caracteres!!";

function cargarConfig(env) {
  const r = spawnSync(process.execPath, ["-e", "require('./config')"], {
    cwd: path.join(__dirname, ".."),
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, JWT_SECRET: SECRETO, ...env },
    encoding: "utf8",
  });
  return { ok: r.status === 0, salida: r.stderr };
}

it("arranca con la configuración mínima de desarrollo", () => {
  assert.ok(cargarConfig({}).ok);
});

it("exige un JWT_SECRET de al menos 32 caracteres", () => {
  assert.match(cargarConfig({ JWT_SECRET: "corto" }).salida, /JWT_SECRET/);
});

it("no acepta TRUST_PROXY=true (permitiría falsear la IP)", () => {
  assert.match(cargarConfig({ TRUST_PROXY: "true" }).salida, /TRUST_PROXY/);
  assert.ok(cargarConfig({ TRUST_PROXY: "1" }).ok);
  assert.ok(cargarConfig({ TRUST_PROXY: "loopback, 172.18.0.0/16" }).ok);
});

it("en producción exige TRUST_PROXY", () => {
  assert.match(cargarConfig({ NODE_ENV: "production" }).salida, /TRUST_PROXY/);
  assert.ok(cargarConfig({ NODE_ENV: "production", TRUST_PROXY: "1" }).ok);
});

it("valida COOKIE_SECURE y las duraciones de sesión", () => {
  assert.match(cargarConfig({ COOKIE_SECURE: "quizas" }).salida, /COOKIE_SECURE/);
  assert.match(cargarConfig({ SESSION_IDLE_MINUTES: "30m" }).salida, /SESSION_IDLE_MINUTES/);
  assert.match(cargarConfig({ SESSION_IDLE_MINUTES: "1" }).salida, /SESSION_IDLE_MINUTES/);
  assert.match(cargarConfig({ SESSION_MAX_HOURS: "48" }).salida, /SESSION_MAX_HOURS/);
});
