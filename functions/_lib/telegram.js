// Bot de Telegram de ICYCOLD (30-nov-2026): avisa cada postulación con botones para aceptar o descartar
// desde el celular. Necesita el secreto TELEGRAM_BOT_TOKEN (bot propio, creado con @BotFather; NO el del
// clipper, que usa long polling y se rompería con el webhook). El chat se conecta solo: le escribes /start
// al bot y aprietas "Conectar Telegram" en /estudio, que guarda tu chat en icycold_config y registra el webhook.

const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const telegramListo = (env) => Boolean(env.TELEGRAM_BOT_TOKEN && env.PAYMENTS_DB);

// El token se limpia: al pegarlo en la terminal a veces entra con espacios, saltos de línea o comillas.
const tokenDe = (env) => String(env.TELEGRAM_BOT_TOKEN || "").trim().replace(/^["']+|["']+$/g, "").trim();

export async function tg(env, metodo, cuerpo) {
  const token = tokenDe(env);
  if (!/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(token)) {
    throw new Error(`El TELEGRAM_BOT_TOKEN guardado no tiene el formato de BotFather (números:letras; ahora mide ${token.length} caracteres). Vuelve a guardarlo.`);
  }
  const r = await fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo || {}),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 404 || r.status === 401) throw new Error("Telegram no reconoce el TELEGRAM_BOT_TOKEN guardado (¿se copió incompleto o fue revocado?). Vuelve a guardarlo con el token de BotFather.");
  if (!j.ok) throw new Error(`Telegram ${metodo}: ${String(j.description || r.status).slice(0, 160)}`);
  return j.result;
}

/** Secreto del webhook, derivado de ORDER_SECRET (Telegram lo manda en X-Telegram-Bot-Api-Secret-Token). */
export async function secretoWebhook(env) {
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(env.ORDER_SECRET || "")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode("icycold-telegram")))).slice(0, 48);
}

async function config(db, clave, valor) {
  await db.prepare("CREATE TABLE IF NOT EXISTS icycold_config (clave TEXT PRIMARY KEY, valor TEXT)").run();
  if (valor === undefined) return (await db.prepare("SELECT valor FROM icycold_config WHERE clave = ?1").bind(clave).first())?.valor || "";
  await db.prepare("INSERT INTO icycold_config (clave, valor) VALUES (?1, ?2) ON CONFLICT(clave) DO UPDATE SET valor = ?2").bind(clave, valor).run();
  return valor;
}

export const chatDe = async (env) => String(env.TELEGRAM_CHAT_ID || "") || await config(env.PAYMENTS_DB, "telegram_chat");

export function textoPostulacion(p, extra = "") {
  const estado = { nueva: "🆕 Nueva", aceptada: "✅ Aceptada", descartada: "✖️ Descartada" }[p.estado || "nueva"] || p.estado;
  return [
    `<b>${estado} · postulación ICYCOLD #${p.id}</b>`,
    `<b>${esc(p.nombre)}</b>${p.artista ? ` · ${esc(p.artista)}` : ""}`,
    `${esc(p.planNombre)} · ${p.region === "int" ? `Internacional${p.pais ? ` (${esc(p.pais)})` : ""}` : "Chile"}`,
    p.precio ? esc(p.precio) : "",
    `Música: ${esc(p.musica)}`,
    p.objetivo ? `\n<i>${esc(String(p.objetivo).slice(0, 600))}</i>` : "",
    extra,
  ].filter(Boolean).join("\n");
}

export function teclado(p, confirmar = false) {
  const filas = [];
  if (confirmar) filas.push([{ text: "Sí, aceptar y enviar link", callback_data: `ok:${p.id}` }, { text: "Volver", callback_data: `ver:${p.id}` }]);
  else if ((p.estado || "nueva") === "nueva") filas.push([{ text: "✅ Aceptar", callback_data: `acc:${p.id}` }, { text: "✖️ Descartar", callback_data: `des:${p.id}` }]);
  else if (p.estado === "descartada") filas.push([{ text: "Volver a nuevas", callback_data: `nue:${p.id}` }]);
  if (/^https?:\/\//i.test(p.musica || "")) filas.push([{ text: "🎧 Escuchar su música", url: p.musica }]);
  return { inline_keyboard: filas };
}

/** Aviso de postulación nueva. Nunca rompe la postulación si Telegram falla. */
export async function avisarPostulacionTelegram(env, p) {
  if (!telegramListo(env)) return;
  try {
    const chat = await chatDe(env);
    if (!chat) return;
    await tg(env, "sendMessage", { chat_id: chat, text: textoPostulacion({ ...p, estado: "nueva" }), parse_mode: "HTML", reply_markup: teclado({ ...p, estado: "nueva" }), link_preview_options: { is_disabled: true } });
  } catch (error) {
    console.log(JSON.stringify({ icycold_telegram_error: String(error?.message || error) }));
  }
}

/** "Conectar Telegram" de /estudio: toma el chat que le escribió /start al bot, lo guarda y registra el webhook. */
export async function conectarTelegram(env, origin) {
  if (!telegramListo(env)) throw new Error("Falta el secreto TELEGRAM_BOT_TOKEN en Cloudflare.");
  await tg(env, "deleteWebhook", {});
  const updates = await tg(env, "getUpdates", { limit: 50 });
  const ultimo = [...updates].reverse().find((u) => u.message?.chat?.type === "private");
  let chat = await chatDe(env);
  if (ultimo) chat = await config(env.PAYMENTS_DB, "telegram_chat", String(ultimo.message.chat.id));
  if (!chat) throw new Error("Escríbele /start a tu bot en Telegram y vuelve a apretar «Conectar Telegram».");
  await tg(env, "setWebhook", { url: `${origin}/api/icycold-telegram`, secret_token: await secretoWebhook(env), allowed_updates: ["message", "callback_query"] });
  await tg(env, "setMyCommands", { commands: [{ command: "pendientes", description: "Postulaciones nuevas sin revisar" }] });
  await tg(env, "sendMessage", { chat_id: chat, text: "Listo: aquí te llegan las postulaciones de ICYCOLD, con botones para aceptar o descartar. Escribe /pendientes para ver las que faltan." });
  return { chat };
}
