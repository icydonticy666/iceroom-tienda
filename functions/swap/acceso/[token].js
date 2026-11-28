import { SWAP_GIFT } from "../../_lib/campaign.js";
import { enlaceFirmado } from "../../_lib/swap-descarga.js";
import { TABLA_AVISO, sha256 } from "../../api/aviso-swap.js";

// /swap/acceso/<token>: enlace personal del aviso de swap 0.13.3 (28-nov-2026). Solo abre con un token que se
// mandó por correo a alguien que bajó swap o tiene cuenta (en D1 va el sha256, no el token). Los botones
// pasan por /swap/<os> con firma, igual que la descarga de la web: el instalador sigue siendo el vigente.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CABECERAS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "no-referrer",
};
const VIGENCIA_DIAS = 120;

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
@media(max-width:560px){.sa-files li{flex-direction:column;align-items:stretch}.sa-files .pj-btn{width:100%}}
</style></head><body>
<header class="pj-top"><a class="pj-logo" href="/"><svg viewBox="0 0 84 81" aria-hidden="true"><path d="M16 0H68L84 26L42 81L0 26Z" fill="currentColor"/></svg>iceroom</a><small>swap</small></header>
<main class="pj-main">${cuerpo}</main></body></html>`;
}

export async function onRequestGet({ params, request, env }) {
  const token = String(params.token || "");
  let fila = null;
  if (/^[A-Za-z0-9_-]{20,64}$/.test(token) && env.PAYMENTS_DB && env.ORDER_SECRET) {
    try {
      fila = await env.PAYMENTS_DB.prepare(`SELECT email, creado FROM ${TABLA_AVISO} WHERE token_hash = ?1`)
        .bind(await sha256(token)).first();
    } catch { fila = null; }
  }
  const vencido = fila && Date.now() - Date.parse(fila.creado) > VIGENCIA_DIAS * 86400e3;
  if (!fila || vencido) {
    return new Response(pagina("Enlace no válido", `<section class="pj-card"><h1>Este enlace no es válido.</h1>
<p class="pj-sub">Revisa que lo copiaste completo, o baja swap desde <a href="/swap">iceroom.cl/swap</a>. Si necesitas ayuda escríbenos a <a href="mailto:soporte@iceroom.cl">soporte@iceroom.cl</a>.</p></section>`),
      { status: 404, headers: CABECERAS });
  }
  const ua = request.headers.get("user-agent") || "";
  const tuyo = /Windows/i.test(ua) ? "windows" : /Mac OS X|Macintosh/i.test(ua) ? "mac" : "";
  const opciones = [
    ["windows", "Windows", "Instalador · Windows 10 y 11"],
    ["mac", "Mac con Apple Silicon", "M1, M2, M3 y M4"],
    ["intel", "Mac con Intel", "Mac anteriores a 2020"],
  ];
  const filas = await Promise.all(opciones.map(async ([os, nombre, detalle]) => {
    const marcar = os === tuyo;  // un Mac no dice si es Apple Silicon o Intel: se marca el más común
    return `<li${marcar ? ' class="sa-tuyo"' : ""}><span><b>${esc(nombre)}</b><small>${esc(detalle)}</small></span>
<a class="pj-btn" href="${esc(await enlaceFirmado(env.ORDER_SECRET, os))}">Descargar</a></li>`;
  }));
  return new Response(pagina(`swap ${SWAP_GIFT.version}`, `<section class="pj-card">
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
</section>`), { headers: CABECERAS });
}
