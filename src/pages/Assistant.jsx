import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.js';
import { request } from '../api.js';
import { LANGUAGES, answerFromKb, normLang } from '../../shared/kb.js';
import { InfoBox } from '../ui.jsx';

const CHAT_KEY = 'safenet.chat.v1';

const SUGGESTIONS = {
  en: ['What should I do in a flood?', 'Emergency numbers', 'How do I request drinking water?', 'Heatwave safety tips', 'Where can I find a shelter?'],
  hi: ['बाढ़ में क्या करूँ?', 'आपातकालीन नंबर', 'पीने का पानी कैसे माँगूँ?', 'लू से बचाव', 'आश्रय कहाँ मिलेगा?'],
  ta: ['வெள்ளத்தில் என்ன செய்வது?', 'அவசர எண்கள்', 'குடிநீர் எப்படி கேட்பது?', 'வெப்ப அலை பாதுகாப்பு', 'தங்குமிடம் எங்கே?'],
  bn: ['বন্যায় কী করব?', 'জরুরি নম্বর', 'পানীয় জল কীভাবে চাইব?', 'তাপপ্রবাহ সতর্কতা', 'আশ্রয় কোথায় পাব?'],
};

function actionRoute(label) {
  const s = String(label || '').toLowerCase();
  if (s.includes('sos')) return '/sos';
  if (s.includes('community')) return '/community';
  if (s.includes('safety')) return '/safety';
  if (s.includes('resource')) return '/resources';
  if (s.includes('assistant')) return '/assistant';
  if (s.includes('home')) return '/home';
  return null;
}

function loadChat() {
  try {
    const raw = localStorage.getItem(CHAT_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return [];
}

export default function Assistant() {
  const { region, profile, online, toast } = useApp();
  const [lang, setLang] = useState(normLang(profile?.language || 'en'));
  const [messages, setMessages] = useState(loadChat);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      /* ignore */
    }
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  async function ask(text) {
    const msg = String(text || '').trim();
    if (!msg || busy) return;
    setInput('');
    const userMsg = { id: `u${Date.now()}`, role: 'user', text: msg };
    setMessages((m) => [...m, userMsg]);
    setBusy(true);
    try {
      if (!online) {
        const kb = answerFromKb(msg, lang);
        setMessages((m) => [
          ...m,
          { id: `b${Date.now()}`, role: 'bot', text: kb.reply, meta: { mode: 'offline_local', sources: kb.sources, actions: kb.actions, note: 'Answered on-device by the bundled offline guidance pack (you are offline).' } },
        ]);
        return;
      }
      const d = await request('/assistant/chat', { method: 'POST', body: { message: msg, language: lang, region } });
      setMessages((m) => [
        ...m,
        { id: `b${Date.now()}`, role: 'bot', text: d.reply, meta: { mode: d.mode, model: d.model, sources: d.sources, actions: d.actions, note: d.note } },
      ]);
    } catch (e) {
      // Server unreachable/unauthenticated fallback: bundled guidance still answers.
      const kb = answerFromKb(msg, lang);
      setMessages((m) => [
        ...m,
        { id: `b${Date.now()}`, role: 'bot', text: kb.reply, meta: { mode: 'offline_local', sources: kb.sources, actions: kb.actions, note: `The server could not be reached (${e.message}), so the bundled offline guidance pack answered.` } },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function clearChat() {
    setMessages([]);
    toast('Conversation cleared.', 'info');
  }

  return (
    <div className="page assistant-page">
      <div className="page-head">
        <div>
          <h1>AI Assistant</h1>
          <p className="muted">Multilingual guidance grounded in SAFENET&apos;s verified alerts, provider availability and the bundled offline pack.</p>
        </div>
        <div className="head-actions">
          <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
          {messages.length ? <button className="btn small outline" onClick={clearChat}>Clear</button> : null}
        </div>
      </div>

      <InfoBox>
        {online
          ? 'Questions are answered by the configured AI model when available, and always fall back to the bundled offline guidance pack. The assistant never invents alerts, availability or confirmations.'
          : 'You are offline. Answers come from the bundled guidance pack stored on this device.'}{' '}
        For immediate danger call <a href="tel:112"><strong>112</strong></a>.
      </InfoBox>

      <div className="chat-box" aria-live="polite">
        {messages.length === 0 ? (
          <div className="chat-msg bot">
            <div className="bubble">
              I am the SAFENET assistant. Ask me about floods, fires, earthquakes, heatwaves or droughts, emergency numbers, or how to request help.
            </div>
          </div>
        ) : null}
        {messages.map((m) => (
          <div key={m.id} className={`chat-msg ${m.role}`}>
            <div className="bubble prewrap">{m.text}</div>
            {m.meta ? (
              <div className="msg-meta">
                <span className={`chip ${m.meta.mode === 'llm' ? 'teal' : 'outline'}`}>
                  {m.meta.mode === 'llm' ? `AI model${m.meta.model ? `: ${m.meta.model}` : ''}` : m.meta.mode === 'offline_local' ? 'On-device offline pack' : 'Offline guidance pack'}
                </span>
                {m.meta.note ? <span className="tiny muted">{m.meta.note}</span> : null}
                {m.meta.sources?.length ? <span className="tiny muted">Sources: {m.meta.sources.join(', ')}</span> : null}
                {m.meta.actions?.length ? (
                  <div className="row wrap">
                    {m.meta.actions.map((act) => {
                      const route = actionRoute(act);
                      return route ? (
                        <button key={act} className="btn small outline" onClick={() => navigate(route)}>{act}</button>
                      ) : null;
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ))}
        {busy ? <div className="chat-msg bot"><div className="bubble">Thinking…</div></div> : null}
        <div ref={endRef} />
      </div>

      <div className="chat-suggestions">
        {(SUGGESTIONS[lang] || SUGGESTIONS.en).map((s) => (
          <button key={s} className="chip outline" onClick={() => ask(s)} disabled={busy}>{s}</button>
        ))}
      </div>

      <form
        className="chat-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your question…"
          aria-label="Message to assistant"
        />
        <button className="btn teal" type="submit" disabled={busy || !input.trim()}>Send</button>
      </form>
    </div>
  );
}
