import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { abonoPayhip, accesoVigente, catalogoPublico, confirmarFlow, confirmarMP, crearPedido, tablasBeats, tokenAcceso } from "./beats.js";

function database() {
  const sqlite = new DatabaseSync(":memory:");
  const sentencia = (sql, args = []) => ({
    async first() { return sqlite.prepare(sql).get(...args) || null; },
    async all() { return { results: sqlite.prepare(sql).all(...args) }; },
    async run() { const r = sqlite.prepare(sql).run(...args); return { meta: { changes: r.changes } }; },
  });
  return { prepare(sql) { return { ...sentencia(sql), bind: (...args) => sentencia(sql, args) }; } };
}

// Flow, Mercado Pago y Resend simulados. Los pagos se aprueban por el monto que se pidió.
function red() {
  const llamadas = [], pedidos = {};
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const r = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
    const params = init.body && !String(init.headers?.["content-type"] || "").includes("json") ? Object.fromEntries(new URLSearchParams(init.body)) : Object.fromEntries(u.searchParams);
    const body = init.body && String(init.headers?.["content-type"] || "").includes("json") ? JSON.parse(init.body) : null;
    llamadas.push({ host: u.host, ruta: u.pathname, params, body });
    if (u.host === "api.resend.com" || u.host === "api.telegram.org") return r({ ok: true, result: true });
    if (u.pathname === "/api/payment/create") { pedidos[`tok-${params.commerceOrder}`] = params; return r({ url: "https://www.flow.cl/app/web/pay.php", token: `tok-${params.commerceOrder}` }); }
    if (u.pathname === "/api/payment/getStatus") { const p = pedidos[params.token]; return r({ commerceOrder: p.commerceOrder, status: 2, amount: p.amount, flowOrder: 77 }); }
    if (u.pathname === "/checkout/preferences") { pedidos.mp = body; return r({ id: "pref1", init_point: "https://www.mercadopago.cl/checkout/v1/redirect?pref_id=pref1" }); }
    if (u.pathname.startsWith("/v1/payments/")) return r({ id: 555001, status: "approved", currency_id: "CLP", external_reference: pedidos.mp.external_reference, transaction_amount: pedidos.mp.items[0].unit_price });
    return r({}, 404);
  };
  return llamadas;
}

async function entorno() {
  const env = { PAYMENTS_DB: database(), ORDER_SECRET: "sec", FLOW_API_KEY: "k", FLOW_SECRET_KEY: "s", MP_ACCESS_TOKEN: "mp", RESEND_API_KEY: "re", EMAIL_FROM: "x <s@iceroom.cl>", PUBLIC_ORIGIN: "https://iceroom.example" };
  await tablasBeats(env.PAYMENTS_DB);
  for (const [id, stems] of [["myke", null], ["like", "beats/like/stems.zip"]]) {
    await env.PAYMENTS_DB.prepare("INSERT INTO beats (id, titulo, productor, preview, r2_wav, r2_mp3, r2_stems, drop_nombre) VALUES (?1, ?1, 'icycoldcl', '/p.mp3', 'w', 'm', ?2, 'drop')").bind(id, stems).run();
  }
  return env;
}
const datos = (extra) => ({ nombre: "Ana", email: "a@b.cl", medio: "flow", ...extra });
const correos = (llamadas) => llamadas.filter((l) => l.host === "api.resend.com").map((l) => l.body);

test("abono con Flow: da 7 días de acceso y el crédito deja el beat en $30.000 una sola vez", async () => {
  const env = await entorno(); const llamadas = red();
  const { id } = await crearPedido(env, "https://iceroom.example", datos({ tipo: "abono" }));
  assert.equal(llamadas.find((l) => l.ruta === "/api/payment/create").params.amount, "9990");
  assert.equal(await confirmarFlow(env, `tok-icb-${id}`), "ok");
  const link = correos(llamadas).find((c) => c.to[0] === "a@b.cl").text;
  assert.match(link, /icycold\?escucha=\d+\./);
  const acceso = await tokenAcceso(env, id);
  assert.ok(await accesoVigente(env, acceso));
  assert.equal((await catalogoPublico(env, await accesoVigente(env, acceso))).acceso.credito, true);

  const compra = await crearPedido(env, "https://iceroom.example", datos({ tipo: "compra", beat: "like", stems: true, acceso }));
  assert.equal(llamadas.filter((l) => l.ruta === "/api/payment/create").at(-1).params.amount, String(39990 - 9990 + 10000));
  assert.equal(await confirmarFlow(env, `tok-icb-${compra.id}`), "ok");
  assert.equal((await env.PAYMENTS_DB.prepare("SELECT estado FROM beats WHERE id = 'like'").first()).estado, "vendido");
  assert.match(correos(llamadas).at(-4)?.text + correos(llamadas).map((c) => c.text).join(), /beats-descarga\?p=\d+\.[\w-]+&f=stems/);
  const otra = await crearPedido(env, "https://iceroom.example", datos({ tipo: "compra", beat: "myke", acceso }));
  assert.equal(llamadas.filter((l) => l.ruta === "/api/payment/create").at(-1).params.amount, "39990", "el crédito ya se usó");
  assert.ok(otra.id);
});

test("compra con Mercado Pago, beat reservado para otro comprador y vendido no se vuelve a vender", async () => {
  const env = await entorno(); red();
  const { id } = await crearPedido(env, "https://iceroom.example", datos({ tipo: "compra", beat: "myke", medio: "mp" }));
  await assert.rejects(crearPedido(env, "https://iceroom.example", datos({ tipo: "compra", beat: "myke", email: "otro@b.cl" })), /comprando este beat/);
  assert.equal(await confirmarMP(env, "555001"), "ok");
  assert.equal(await confirmarMP(env, "555001"), "ok", "aviso repetido no duplica");
  const v = await env.PAYMENTS_DB.prepare("SELECT estado, vendido_a FROM beats WHERE id = 'myke'").first();
  assert.equal(v.estado, "vendido"); assert.equal(v.vendido_a, id);
  await assert.rejects(crearPedido(env, "https://iceroom.example", datos({ tipo: "compra", beat: "myke" })), /ya no está disponible/);
  assert.equal((await catalogoPublico(env, null)).beats.find((b) => b.id === "myke").vendido, true);
});

test("abono internacional por Payhip (PayPal): una sola entrega por orden", async () => {
  const env = await entorno(); const llamadas = red();
  const orden = { id: "PH1", email: "Int@x.com", price: 12.99, items: [{ product_key: "ABN" }] };
  await abonoPayhip(env, orden); await abonoPayhip(env, orden);
  const n = await env.PAYMENTS_DB.prepare("SELECT COUNT(*) AS n FROM beat_pedidos WHERE medio = 'paypal' AND estado = 'pagado'").first();
  assert.equal(n.n, 1);
  assert.equal(correos(llamadas).filter((c) => c.to[0] === "int@x.com").length, 1);
});

test("PayPal: cobra en dólares (comprador paga comisiones) y entrega al capturar", async () => {
  const env = { ...(await entorno()), PAYPAL_CLIENT_ID: "id", PAYPAL_SECRET: "sec" };
  const llamadas = [];
  let orden = null;
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const body = init.body && String(init.headers?.["content-type"] || "").includes("json") ? JSON.parse(init.body) : null;
    llamadas.push({ host: u.host, ruta: u.pathname, body });
    const r = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
    if (u.host === "api.resend.com" || u.host === "api.telegram.org") return r({ ok: true, result: true });
    if (u.pathname === "/v1/oauth2/token") return r({ access_token: "tok" });
    if (u.pathname === "/v2/checkout/orders") { orden = body; return r({ id: "5O190127TN364715T", links: [{ rel: "payer-action", href: "https://www.paypal.com/checkoutnow?token=5O190127TN364715T" }] }); }
    if (u.pathname.endsWith("/capture")) {
      const pu = orden.purchase_units[0];
      return r({ status: "COMPLETED", purchase_units: [{ payments: { captures: [{ id: "CAP1", status: "COMPLETED", custom_id: pu.custom_id, amount: pu.amount }] } }] });
    }
    return r({}, 404);
  };
  const { crearPedido, confirmarPayPal } = await import("./beats.js");
  const { url } = await crearPedido(env, "https://iceroom.example", { tipo: "compra", beat: "like", stems: true, nombre: "Joe", email: "j@x.com", medio: "paypal" });
  assert.match(url, /paypal\.com/);
  assert.equal(orden.purchase_units[0].amount.value, "65.98", "US$54.99 + stems US$10.99");
  assert.equal(orden.purchase_units[0].amount.currency_code, "USD");
  assert.equal(await confirmarPayPal(env, "5O190127TN364715T"), "ok");
  assert.equal((await env.PAYMENTS_DB.prepare("SELECT estado FROM beats WHERE id = 'like'").first()).estado, "vendido");
  assert.ok(llamadas.some((l) => l.host === "api.resend.com" && l.body.to[0] === "j@x.com" && /beats-descarga/.test(l.body.text)));
});
