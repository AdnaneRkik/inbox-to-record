import { readDocument, MAX_TEXT } from "../_lib/inbox/core.js";
import { overLimit } from "../_lib/inbox/limit.js";
const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const PAUSED = "Live reading is paused because the free daily AI allowance is used up or the service is busy. The sample inbox still works.";

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "Use the project page to send text." }, 403);
  const raw = await request.text();
  if (raw.length > 15000) return json({ error: "The text is too long." }, 413);
  let text;
  try { text = String(JSON.parse(raw).text || "").trim(); } catch (e) { return json({ error: "Send JSON with a text." }, 400); }
  if (text.length < 20) return json({ error: "Paste a little more text, at least 20 characters." }, 400);
  if (text.length > MAX_TEXT) return json({ error: `Keep the text under ${MAX_TEXT} characters.` }, 400);
  if (await overLimit(request, "inbox", 4, 25)) return json({ error: "That is a lot of documents. Please wait a minute and try again." }, 429);
  if (!env.AI) return json({ error: PAUSED }, 503);
  try {
    const { usage, ...result } = await readDocument(env.AI, text);
    return json(result);
  } catch (e) { return json({ error: PAUSED }, 503); }
}
