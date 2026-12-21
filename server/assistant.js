// AI Assistant: optional LLM provider (OpenAI-compatible) grounded in live
// SAFENET context, with a deterministic multilingual offline knowledge base
// as the always-available fallback.
import { all, get } from './db.js';
import { answerFromKb, normLang, LANGUAGES } from '../shared/kb.js';

export function llmConfig() {
  const key = process.env.AI_API_KEY || process.env.OPENAI_API_KEY;
  if (!key) return null;
  return {
    key,
    baseUrl: (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.AI_MODEL || 'gpt-4o-mini',
  };
}

function buildContext(region) {
  const alerts = all(
    'SELECT id, title, type, severity, region, guidance, source, simulated FROM alerts WHERE active = 1 AND verified = 1 ORDER BY created_at DESC LIMIT 6'
  );
  const alertLines = alerts.length
    ? alerts.map((a) => `- #${a.id} [${a.severity}] ${a.title} (${a.region})${a.simulated ? ' [SIMULATED DEMO]' : ''} — ${a.guidance || a.source || ''}`).join('\n')
    : '- None recorded in SAFENET.';
  const avail = all(
    `SELECT a.resource_type, COUNT(DISTINCT a.provider_id) AS providers, a.region
     FROM availability a JOIN users u ON u.id = a.provider_id
     WHERE u.verified = 1 AND u.role IN ('ngo','hospital','shelter') AND a.status != 'unavailable'
     GROUP BY a.resource_type, a.region`
  );
  const availLines = avail.length
    ? avail.map((v) => `- ${v.region}: ${v.providers} verified provider(s) declaring ${v.resource_type}`).join('\n')
    : '- No verified provider availability declared.';
  const active = get("SELECT COUNT(*) AS n FROM requests WHERE status IN ('open','provider_confirmed','approved')").n;
  return { alerts, alertLines, availLines, active, region };
}

export async function askAssistant({ message, language, region }) {
  const lang = normLang(language);
  const langLabel = LANGUAGES.find((l) => l.code === lang)?.label || 'English';
  const kb = answerFromKb(message, lang);
  const cfg = llmConfig();
  const ctx = buildContext(region);

  if (!cfg) {
    return {
      reply: kb.reply,
      mode: 'knowledge_base',
      language: lang,
      intent: kb.intent,
      sources: kb.sources,
      actions: kb.actions,
      note: 'No AI model provider is configured, so this answer comes from the bundled offline guidance pack. Add AI_API_KEY in Settings → Environment variables to enable open-ended answers.',
    };
  }

  const system = [
    "You are SAFENET, an emergency and community assistance assistant for India.",
    `Always reply in ${langLabel} (${lang}).`,
    'Use ONLY the SAFENET context below for alerts, providers and availability. Never invent alerts, shelters, phone numbers, availability or confirmations. If the context has no data, say so plainly.',
    'For immediate danger, always tell the user to call 112 (ambulance 108, fire 101).',
    'Be calm, concise and practical: short bullet points, then one clear next step. Do not claim to have sent help — help requests must be confirmed by a provider and approved by a coordinator in the app.',
    '',
    'SAFENET context:',
    ctx.alertLines,
    '',
    'Provider-declared availability:',
    ctx.availLines,
    `Active help requests in system: ${ctx.active}`,
    '',
    'Offline guidance pack draft (grounding):',
    kb.reply,
  ].join('\n');

  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.key}` },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.2,
        max_tokens: 500,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: String(message) },
        ],
      }),
    });
    if (!res.ok) throw new Error(`provider responded ${res.status}`);
    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error('empty completion');
    return {
      reply,
      mode: 'llm',
      model: cfg.model,
      language: lang,
      intent: kb.intent,
      sources: ['llm:' + cfg.model, ...kb.sources],
      actions: kb.actions,
    };
  } catch (err) {
    return {
      reply: kb.reply,
      mode: 'knowledge_base',
      language: lang,
      intent: kb.intent,
      sources: kb.sources,
      actions: kb.actions,
      note: `AI model provider unavailable (${err.message}); answered from the offline guidance pack instead.`,
    };
  }
}
