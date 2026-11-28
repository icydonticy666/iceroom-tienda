import { SWAP_GIFT } from "../../_lib/campaign.js";
import { enlaceFirmado } from "../../_lib/swap-descarga.js";
import { OFERTA, filaDeToken, ofertaVigente } from "../../_lib/aviso-swap.js";
import { onRequestPost as flowCheckout } from "../../api/flow-checkout.js";

// /swap/acceso/<token>: enlace personal del aviso de swap 0.13.3 (28-nov-2026). Solo abre con un token que se
// mandó por correo a alguien que bajó swap o tiene cuenta (en D1 va el sha256, no el token). Los botones
// pasan por /swap/<os> con firma, igual que la descarga de la web: el instalador sigue siendo el vigente.
// A quien tiene swap Free le muestra además la oferta de SWAP Pro (US$4.99 / $4.990 hasta OFERTA.vence):
// en pesos con un formulario que va a Flow (POST a esta misma ruta) y con PayPal en Payhip con el cupón.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CABECERAS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "no-referrer",
};
const usd = (c) => (c / 100).toFixed(2);
const clp = (n) => "$" + n.toLocaleString("es-CL");

function pagina(titulo, cuerpo) {
  return `<!doctype html><html lang="es" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)} · iceroom</title><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#080808">
<link rel="icon" href="/favicon.png"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Manrope:wght@700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/proyecto.css?v=20261112a">
<style>
.sa-files{list-style:none;margin:18px 0 0;padding:0;display:grid;gap:10px}
.sa-files li{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 16px;border:1px solid var(--line-2);border-radius:14px;background:var(--panel-2)}
.sa-files li.sa-tuyo{border-color:#9484fc66;background:#9484fc12}
.sa-files b{display:block;font-size:15px}.sa-files small{color:var(--text-3);font-size:12px}
.sa-files .pj-btn{min-height:40px;padding:9px 16px;flex:none}
.sa-pasos{margin:18px 0 0;padding-left:20px;color:var(--text-2);font-size:14px;line-height:1.7}
.sa-pro{margin-top:18px;border-color:#9484fc66}
.sa-precio{display:flex;align-items:baseline;gap:10px;margin:10px 0 4px}.sa-precio b{font-size:30px}.sa-precio s{color:var(--text-3)}
.sa-pro ul{margin:12px 0 0;padding-left:20px;color:var(--text-2);font-size:14px;line-height:1.7}
.sa-pagar{display:grid;gap:12px;margin-top:18px}
.sa-pagar form{display:flex;gap:10px;flex-wrap:wrap}.sa-pagar input{flex:1 1 220px;min-height:44px}
.sa-cupon{font-family:ui-monospace,monospace;background:var(--panel-2);border:1px dashed var(--line-2);border-radius:8px;padding:2px 8px}
.sa-error{color:#ff8a80;margin-top:12px}
@media(max-width:560px){.sa-files li{flex-direction:column;align-items:stretch}.sa-files .pj-btn,.sa-pagar .pj-btn{width:100%}}
</style></head><body>
<header class="pj-top"><a class="pj-logo" href="/"><svg viewBox="0 0 84 81" aria-hidden="true"><path d="M16 0H68L84 26L42 81L0 26Z" fill="currentColor"/></svg>iceroom</a><small>swap</small></header>
<main class="pj-main">${cuerpo}</main></body></html>`;
}

const noValido = () => new Response(pagina("Enlace no válido", `<section class="pj-card"><h1>Este enlace no es válido.</h1>
<p class="pj-sub">Revisa que lo copiaste completo, o baja swap desde <a href="/swap">iceroom.cl/swap</a>. Si necesitas ayuda escríbenos a <a href="mailto:soporte@iceroom.cl">soporte@iceroom.cl</a>.</p></section>`),
  { status: 404, headers: CABECERAS });

function bloqueOferta(fila, token, error = "") {
  if (!fila.oferta || !ofertaVigente()) return "";
  return `<section class="pj-card sa-pro" id="pro">
<p class="pj-kicker">Solo para ti · hasta ${esc(OFERTA.venceTexto)}</p>
<h2>Pásate a SWAP Pro</h2>
<div class="sa-precio"><b>US$${usd(OFERTA.usd)}</b><s>US$${usd(OFERTA.antesUsd)}</s><span>· ${clp(OFERTA.clp)} en pesos</span></div>
<ul><li><b>Presets:</b> tus cadenas de Ableton como presets de canal de FL Studio.</li>
<li><b>Sesión:</b> pasa sesiones completas entre Ableton y FL con plugins, envíos y buses.</li>
<li>Pago único, para siempre. Se activa solo en el correo con el que pagas.</li></ul>
<div class="sa-pagar">
<form method="post" action="/swap/acceso/${esc(token)}?pro#pro"><input type="email" name="email" required value="${esc(fila.email)}" aria-label="Correo de tu cuenta de swap">
<button class="pj-btn" type="submit">Pagar ${clp(OFERTA.clp)} · Webpay o tarjeta</button></form>
<a class="pj-btn pj-btn-ghost" href="${esc(OFERTA.payhip)}" target="_blank" rel="noopener">Pagar US$${usd(OFERTA.usd)} con PayPal ↗</a>
<p class="pj-sub" style="margin:0">Con PayPal, en Payhip escribe el cupón <span class="sa-cupon">${esc(OFERTA.cuponPayhip)}</span> y usa el correo de tu cuenta de swap.</p>
</div>${error ? `<p class="sa-error">${esc(error)}</p>` : ""}
</section>`;
}

async function vista(fila, token, request, env, error = "") {
  const ua = request.headers.get("user-agent") || "";
  const tuyo = /Windows/i.test(ua) ? "windows" : /Mac OS X|Macintosh/i.test(ua) ? "mac" : "";
  const opciones = [
    ["windows", "Windows", "Instalador · Windows 10 y 11"],
    ["mac", "Mac con Apple Silicon", "M1, M2, M3 y M4"],
    ["intel", "Mac con Intel", "Mac anteriores a 2020"],
  ];
  const filas = await Promise.all(opciones.map(async ([os, nombre, detalle]) =>
    `<li${os === tuyo ? ' class="sa-tuyo"' : ""}><span><b>${esc(nombre)}</b><small>${esc(detalle)}</small></span>
<a class="pj-btn" href="${esc(await enlaceFirmado(env.ORDER_SECRET, os))}">Descargar</a></li>`));
  // ?pro (el segundo enlace del correo): SWAP Pro y su pago primero, la descarga después
  const proPrimero = new URL(request.url).searchParams.has("pro") && fila.oferta && ofertaVigente();
  const oferta = bloqueOferta(fila, token, error);
  return new Response(pagina(proPrimero ? "SWAP Pro" : `swap ${SWAP_GIFT.version}`, `${proPrimero ? oferta : ""}<section class="pj-card"${proPrimero ? ' style="margin-top:18px"' : ""}>
<p class="pj-kicker">Tu descarga</p>
<h1>swap ${esc(SWAP_GIFT.version)}</h1>
<p class="pj-sub">Esta versión arregla el error «Sin conexión con el servidor de swap». Instálala encima de la que tienes.</p>
<ul class="sa-files">${filas.join("")}</ul>
<ol class="sa-pasos">
<li>Abre el instalador (en Mac, arrastra swap a Aplicaciones).</li>
<li>Entra con el mismo correo en el que recibiste este enlace.</li>
<li>Desde esta versión, las actualizaciones te llegan solas.</li>
</ol>
<p class="pj-sub" style="margin-top:16px">¿Windows dice «Windows protegió su PC»? Elige «Más información» y luego «Ejecutar de todas formas». Ayuda: <a href="/swap-ayuda">iceroom.cl/swap-ayuda</a></p>
</section>${proPrimero ? "" : oferta}`), { status: error ? 400 : 200, headers: CABECERAS });
}

export async function onRequestGet({ params, request, env }) {
  const fila = env.ORDER_SECRET ? await filaDeToken(env, params.token) : null;
  return fila ? vista(fila, params.token, request, env) : noValido();
}

// Pagar la oferta en pesos: crea la orden de Flow con el precio de la oferta personal y redirige al pago.
export async function onRequestPost({ params, request, env }) {
  const fila = env.ORDER_SECRET ? await filaDeToken(env, params.token) : null;
  if (!fila) return noValido();
  if (!fila.oferta || !ofertaVigente()) return vista(fila, params.token, request, env, "Esta oferta ya terminó.");
  const datos = await request.formData().catch(() => new FormData());
  const email = String(datos.get("email") || "").trim().toLowerCase();
  const pedido = new Request(new URL("/api/flow-checkout", request.url), {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": request.headers.get("cf-connecting-ip") || "",
      "user-agent": request.headers.get("user-agent") || "" },
    body: JSON.stringify({ product: OFERTA.producto, email, offer: `${OFERTA.codigo}.${params.token}`,
      attribution: { utmSource: "correo", utmMedium: "email", utmCampaign: "aviso-swap-0133" } }),
  });
  const respuesta = await flowCheckout({ request: pedido, env });
  const resultado = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok || !resultado.url) return vista(fila, params.token, request, env, resultado.error || "No se pudo iniciar el pago. Intenta de nuevo.");
  return new Response(null, { status: 303, headers: { location: resultado.url, "cache-control": "no-store" } });
}
