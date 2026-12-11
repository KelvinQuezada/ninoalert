import { env } from '../config/env';

export interface MensajeLLM {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Cliente compatible con la API de Chat Completions de OpenAI.
 * La URL base y el modelo son configurables para permitir otros proveedores.
 */
export async function llamarLLM(mensajes: MensajeLLM[]): Promise<string> {
  if (!env.llmEnabled) {
    throw new Error('LLM no configurado');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const respuesta = await fetch(`${env.LLM_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.LLM_MODEL,
        messages: mensajes,
        temperature: 0.2,
        max_tokens: 800,
      }),
      signal: controller.signal,
    });
    if (!respuesta.ok) {
      throw new Error(`Proveedor LLM respondió HTTP ${respuesta.status}`);
    }
    const data = (await respuesta.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const texto = data.choices?.[0]?.message?.content?.trim();
    if (!texto) throw new Error('Respuesta vacía del proveedor LLM');
    return texto;
  } finally {
    clearTimeout(timeout);
  }
}
