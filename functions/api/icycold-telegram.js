import { PLANES, tablaPostulaciones } from "../_lib/icycold.js";
import { chatDe, secretoWebhook, teclado, telegramListo, textoPostulacion, tg } from "../_lib/telegram.js";
import { cambiarEstadoPostulacion } from "./icycold-postulacion.js";

// Webhook del bot de Telegram de ICYCOLD. Solo obedece a tu chat (el que conectaste en /estudio) y solo
// si Telegram manda el secreto del webhook. Aceptar pide una confirmación, porque le escribe al artista.
const ok = () => new Response("ok");

function igual(a, b) {
  if (!a || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function fila(env, id) {
  await tablaPostulaciones(env.PAYMENTS_DB);
  const p = await env.PAYMENTS_DB.prepare("SELECT * FROM membresia_postulaciones WHERE id = ?1").bind(Number(id)).first();
  return p ? { ...p, planNombre: PLANES[p.plan]?.nombre || p.plan } : null;
}

export async function onRequestPost({ request, env }) {
  if (!telegramListo(env)) return ok();
  if (!igual(request.headers.get("x-telegram-bot-api-secret-token") || "", await secretoWebhook(env))) return new Response("no", { status: 401 });
  const u = await request.json().catch(() => ({}));
  const chat = await chatDe(env);

  try {
    // Botones
    const cb = u.callback_query;
    if (cb) {
      if (String(cb.message?.chat?.id) !== String(chat)) return ok();
      const [accion, id] = String(cb.data || "").split(":");
      const p = await fila(env, id);
      const editar = (texto, conf = false, extra = "") => tg(env, "editMessageText", {
        chat_id: chat, message_id: cb.message.message_id, text: textoPostulacion(p, extra) , parse_mode: "HTML",
        reply_markup: teclado(p, conf), link_preview_options: { is_disabled: true },
      });
      if (!p) { await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: "No existe esa postulación." }); return ok(); }
      if (accion === "acc") {
        await editar("", true, "\n¿Aceptar? Le llega por correo " + (p.region === "cl" ? "su link de pago." : "el aviso de que le mandas PayPal."));
        await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
        return ok();
      }
      if (accion === "ver") { await editar(""); await tg(env, "answerCallbackQuery", { callback_query_id: cb.id }); return ok(); }
      const estado = { ok: "aceptada", des: "descartada", nue: "nueva" }[accion];
      if (!estado) return ok();
      const r = await cambiarEstadoPostulacion(env, p.id, estado);
      if (r.error) { await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: r.error, show_alert: true }); return ok(); }
      Object.assign(p, r.p);
      const extra = estado === "aceptada"
        ? (r.link ? `\nLink de pago (cópialo si quieres mandarlo por DM):\n${r.link}` : "\nRecuerda mandarle el link de PayPal por correo.") +
          (r.enviado === false ? "\n⚠️ El correo no salió: mándale el link por DM." : "\nCorreo enviado ✔")
        : "";
      await editar("", false, extra);
      await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: estado === "aceptada" ? "Aceptada" : estado === "descartada" ? "Descartada" : "Vuelve a nuevas" });
      return ok();
    }

    // Comandos
    const m = u.message;
    if (m && String(m.chat?.id) === String(chat)) {
      if (/^\/pendientes/.test(m.text || "")) {
        await tablaPostulaciones(env.PAYMENTS_DB);
        const { results } = await env.PAYMENTS_DB.prepare("SELECT * FROM membresia_postulaciones WHERE estado = 'nueva' ORDER BY id LIMIT 10").all();
        if (!results?.length) await tg(env, "sendMessage", { chat_id: chat, text: "No hay postulaciones nuevas. 🙌" });
        for (const p of results || []) {
          const q = { ...p, planNombre: PLANES[p.plan]?.nombre || p.plan };
          await tg(env, "sendMessage", { chat_id: chat, text: textoPostulacion(q), parse_mode: "HTML", reply_markup: teclado(q), link_preview_options: { is_disabled: true } });
        }
      } else {
        await tg(env, "sendMessage", { chat_id: chat, text: "Escribe /pendientes para ver las postulaciones nuevas. Las que lleguen te avisan solas aquí." });
      }
    }
  } catch (error) {
    console.log(JSON.stringify({ icycold_telegram_webhook_error: String(error?.message || error) }));
  }
  return ok();
}
