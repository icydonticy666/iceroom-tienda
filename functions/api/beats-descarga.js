import { compraPorToken } from "../_lib/beats.js";

// Descarga del beat comprado (WAV o stems) con el link firmado que llega por correo.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const p = await compraPorToken(env, url.searchParams.get("p")).catch(() => null);
  if (!p || !env.ENTREGAS) return new Response("Link no válido. Escríbenos a soporte@iceroom.cl.", { status: 403 });
  const beat = await env.PAYMENTS_DB.prepare("SELECT titulo, r2_wav, r2_stems FROM beats WHERE id = ?1").bind(p.beat).first();
  const stems = url.searchParams.get("f") === "stems";
  if (!beat || (stems && (!p.stems || !beat.r2_stems))) return new Response("No existe.", { status: 404 });
  const clave = stems ? beat.r2_stems : beat.r2_wav;
  const obj = await env.ENTREGAS.get(clave);
  if (!obj) return new Response("No existe.", { status: 404 });
  const nombre = `${beat.titulo} - prod icycold${stems ? " (stems)" : ""}.${clave.split(".").pop()}`.replace(/[^\w .()-]/g, "");
  return new Response(obj.body, { headers: {
    "content-type": stems ? "application/zip" : "audio/wav", "content-length": String(obj.size),
    "content-disposition": `attachment; filename="${nombre}"`, "cache-control": "private, no-store",
  } });
}
