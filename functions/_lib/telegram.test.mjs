import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { secretoWebhook } from "./telegram.js";
import { onRequestPost as postular } from "../api/icycold-postulacion.js";
import { onRequestPost as webhook } from "../api/icycold-telegram.js";
import { onRequestPost as panel } from "../api/icycold-membresias.js";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  const sentencia = (sql, args = []) => ({
    async first() { return sqlite.prepare(sql).get(...args) || null; },
    async all() { return { results: sqlite.prepare(sql).all(...args) }; },
    async run() { const r = sqlite.prepare(sql).run(...args); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { prepare(sql) { return { ...sentencia(sql), bind: (...args) => sentencia(sql, args) }; } };
}

// Telegram, Resend y Mercado Pago simulados.
function red() {
  const llamadas = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const body = init.body ? JSON.parse(init.body) : {};
    llamadas.push({ host: u.host, metodo: u.pathname.split("/").pop(), body });
    const r = (result) => new Response(JSON.stringify({ ok: true, result, id: "x" }), { headers: { "content-type": "application/json" } });
    if (u.host === "api.telegram.org" && u.pathname.endsWith("/getUpdates")) return r([{ message: { chat: { id: 555, type: "private" }, text: "/start" } }]);
    return r(true);
  };
  return llamadas;
}

const ESTUDIO = "e".repeat(40);
const entorno = () => ({ PAYMENTS_DB: database(), ORDER_SECRET: "sec", ESTUDIO_TOKEN: ESTUDIO, TELEGRAM_BOT_TOKEN: " \"123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\"\r\n", MP_ACCESS_TOKEN: "mp", RESEND_API_KEY: "re", EMAIL_FROM: "x <s@iceroom.cl>", PUBLIC_ORIGIN: "https://iceroom.example" });
const req = (url, body, headers = {}) => new Request(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

test("conectar, aviso con botones, aceptar con confirmación y solo desde tu chat", async () => {
  const env = entorno(); const llamadas = red();
  const c = await panel({ request: req("https://iceroom.example/api/icycold-membresias", { accion: "telegram" }, { authorization: `Bearer ${ESTUDIO}` }), env });
  assert.equal(c.status, 200);
  const hook = llamadas.find((l) => l.metodo === "setWebhook");
  assert.equal(hook.body.url, "https://iceroom.example/api/icycold-telegram");
  assert.equal(hook.body.secret_token, await secretoWebhook(env));

  llamadas.length = 0;
  await postular({ request: req("https://iceroom.example/api/icycold-postulacion", { region: "cl", plan: "mezcla-1", nombre: "Ana <b>", email: "a@b.cl", musica: "https://open.spotify.com/x" }), env });
  const aviso = llamadas.find((l) => l.metodo === "sendMessage");
  assert.equal(aviso.body.chat_id, "555");
  assert.match(aviso.body.text, /Ana &lt;b&gt;/, "escapa el HTML");
  assert.deepEqual(aviso.body.reply_markup.inline_keyboard[0].map((b) => b.callback_data), ["acc:1", "des:1"]);

  const secreto = await secretoWebhook(env);
  const boton = (data, chat = 555, s = secreto) => webhook({ request: req("https://iceroom.example/api/icycold-telegram",
    { callback_query: { id: "q", data, message: { message_id: 9, chat: { id: chat } } } }, { "x-telegram-bot-api-secret-token": s }), env });
  const estado = async () => (await env.PAYMENTS_DB.prepare("SELECT estado FROM membresia_postulaciones WHERE id = 1").first()).estado;

  assert.equal((await boton("ok:1", 555, "malo")).status, 401, "sin secreto no hace nada");
  await boton("ok:1", 999); assert.equal(await estado(), "nueva", "otro chat no puede aceptar");
  llamadas.length = 0;
  await boton("acc:1"); assert.equal(await estado(), "nueva", "primero pide confirmar");
  assert.equal(llamadas.find((l) => l.metodo === "editMessageText").body.reply_markup.inline_keyboard[0][0].callback_data, "ok:1");
  llamadas.length = 0;
  await boton("ok:1"); assert.equal(await estado(), "aceptada");
  assert.ok(llamadas.some((l) => l.host === "api.resend.com" && l.body.to[0] === "a@b.cl"), "correo con link al artista");
  assert.match(llamadas.find((l) => l.metodo === "editMessageText").body.text, /icycold\?pagar=1\./, "el link queda en Telegram para el DM");
});
