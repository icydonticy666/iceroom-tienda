import { accesoVigente } from "../_lib/beats.js";

// Beat completo (mp3) solo para quien tiene el link de acceso vigente. Soporta Range para poder adelantar.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const acceso = await accesoVigente(env, url.searchParams.get("a")).catch(() => null);
  if (!acceso || !env.ENTREGAS) return new Response("Acceso vencido o no válido.", { status: 403 });
  const beat = await env.PAYMENTS_DB.prepare("SELECT r2_mp3 FROM beats WHERE id = ?1").bind(String(url.searchParams.get("b") || "")).first();
  if (!beat) return new Response("No existe.", { status: 404 });
  const obj = await env.ENTREGAS.get(beat.r2_mp3, { range: request.headers });
  if (!obj) return new Response("No existe.", { status: 404 });
  const h = new Headers({ "content-type": "audio/mpeg", "accept-ranges": "bytes", "cache-control": "private, no-store", "content-disposition": "inline" });
  if (obj.range && request.headers.has("range")) {
    const inicio = obj.range.offset ?? 0, largo = obj.range.length ?? obj.size - inicio;
    h.set("content-range", `bytes ${inicio}-${inicio + largo - 1}/${obj.size}`);
    h.set("content-length", String(largo));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set("content-length", String(obj.size));
  return new Response(obj.body, { headers: h });
}
