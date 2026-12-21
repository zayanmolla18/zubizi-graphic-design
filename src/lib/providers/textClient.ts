import { getProviderStatuses, getServerEnv } from './registry';

export interface TextGenResult {
  ok: boolean;
  configured: boolean;
  provider?: string;
  model?: string;
  text?: string;
  error?: string;
}

export async function generateTextWithProvider(opts: {
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  maxTokens?: number;
}): Promise<TextGenResult> {
  const status = getProviderStatuses();
  if (!status.text.configured || !status.text.activeProvider) {
    return {
      ok: false,
      configured: false,
      error:
        'No AI text provider is connected on the server. Set OLLAMA_BASE_URL (free local model), GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY in .env and restart the server.',
    };
  }

  const provider = status.text.activeProvider;
  const maxTokens = opts.maxTokens ?? 1024;

  try {
    if (provider === 'ollama') {
      const base = getServerEnv('OLLAMA_BASE_URL').replace(/\/+$/, '');
      const model = getServerEnv('OLLAMA_MODEL') || 'llama3.2';
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [{ role: 'system', content: opts.system }, ...opts.messages],
        }),
      });
      if (!res.ok) throw new Error(`Ollama returned HTTP ${res.status}`);
      const data = await res.json();
      return {
        ok: true,
        configured: true,
        provider: 'Ollama',
        model,
        text: data?.message?.content || '',
      };
    }

    if (provider === 'gemini') {
      const key = getServerEnv('GEMINI_API_KEY');
      const model = getServerEnv('GEMINI_MODEL') || 'gemini-2.5-flash';
      const contents = opts.messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: opts.system }] },
            contents,
            generationConfig: { maxOutputTokens: maxTokens },
          }),
        }
      );
      if (!res.ok) throw new Error(`Gemini API returned HTTP ${res.status}`);
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') || '';
      return { ok: true, configured: true, provider: 'Google Gemini', model, text };
    }

    if (provider === 'openai') {
      const key = getServerEnv('OPENAI_API_KEY');
      const model = getServerEnv('OPENAI_MODEL') || 'gpt-4o-mini';
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          messages: [{ role: 'system', content: opts.system }, ...opts.messages],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI API returned HTTP ${res.status}`);
      const data = await res.json();
      return {
        ok: true,
        configured: true,
        provider: 'OpenAI',
        model,
        text: data?.choices?.[0]?.message?.content || '',
      };
    }

    if (provider === 'anthropic') {
      const key = getServerEnv('ANTHROPIC_API_KEY');
      const model = getServerEnv('ANTHROPIC_MODEL') || 'claude-3-5-sonnet-latest';
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          system: opts.system,
          messages: opts.messages,
        }),
      });
      if (!res.ok) throw new Error(`Anthropic API returned HTTP ${res.status}`);
      const data = await res.json();
      const text = data?.content?.map((c: { text?: string }) => c.text ?? '').join('') || '';
      return { ok: true, configured: true, provider: 'Anthropic Claude', model, text };
    }

    return { ok: false, configured: false, error: 'Unsupported provider configuration.' };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      provider,
      error: err instanceof Error ? err.message : 'Provider request failed.',
    };
  }
}
