function normalizeBaseUrl(url) {
  return url.trim().replace(/\/+$/, '')
}

export function getChatConfig() {
  const apiKey = (process.env.AI_API_KEY || process.env.OPENROUTER_API_KEY)?.trim()
  if (!apiKey) {
    throw Object.assign(new Error('AI chat service is not configured on the server (AI_API_KEY is missing).'), { status: 503 })
  }

  const baseUrl = process.env.AI_BASE_URL?.trim()
  const explicitUrl = process.env.AI_API_URL?.trim()
  const endpoint = baseUrl
    ? `${normalizeBaseUrl(baseUrl)}/chat/completions`
    : (explicitUrl || 'https://openrouter.ai/api/v1/chat/completions')
  const model = process.env.AI_MODEL?.trim() || 'openai/gpt-4o-mini'

  return { apiKey, endpoint, model }
}

export function getEmbeddingConfig() {
  const apiKey = process.env.EMBEDDING_API_KEY?.trim()
  const baseUrl = process.env.EMBEDDING_BASE_URL?.trim()
  const model = process.env.EMBEDDING_MODEL?.trim()
  const dimensions = Number(process.env.EMBEDDING_DIMENSIONS)

  if (!apiKey || !baseUrl || !model) {
    throw Object.assign(
      new Error('Embedding service is not configured on the server (EMBEDDING_API_KEY, EMBEDDING_BASE_URL, and EMBEDDING_MODEL are required).'),
      { status: 503 },
    )
  }

  if (!Number.isInteger(dimensions) || dimensions <= 0) {
    throw Object.assign(
      new Error('EMBEDDING_DIMENSIONS must be configured as a positive integer.'),
      { status: 503 },
    )
  }

  return {
    apiKey,
    endpoint: `${normalizeBaseUrl(baseUrl)}/embeddings`,
    model,
    dimensions,
  }
}

export async function generateEmbeddings(inputs) {
  const texts = Array.isArray(inputs) ? inputs : [inputs]
  if (texts.length === 0) return []

  const { apiKey, endpoint, model, dimensions } = getEmbeddingConfig()
  const batchSize = 50
  const allEmbeddings = []

  for (let offset = 0; offset < texts.length; offset += batchSize) {
    const batch = texts.slice(offset, offset + batchSize)
    let response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model, input: batch }),
        signal: AbortSignal.timeout(30_000),
      })
    } catch (error) {
      if (error.name === 'TimeoutError') {
        throw Object.assign(new Error('The embedding provider timed out.'), { status: 504 })
      }
      throw Object.assign(new Error(`Embedding provider request failed: ${error.message}`), { status: 502 })
    }

    const data = await response.json().catch(() => null)
    if (!response.ok) {
      const detail = data?.error?.message || data?.message
      throw Object.assign(
        new Error(detail ? `Embedding provider error: ${detail}` : 'The embedding provider request failed.'),
        { status: 502 },
      )
    }

    const rawItems = Array.isArray(data?.data) ? data.data : []
    if (rawItems.length !== batch.length) {
      throw Object.assign(
        new Error(`Embedding provider returned ${rawItems.length} vectors for ${batch.length} inputs.`),
        { status: 502 },
      )
    }

    const ordered = [...rawItems].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    for (const item of ordered) {
      const vector = item?.embedding
      if (
        !Array.isArray(vector) ||
        vector.length !== dimensions ||
        !vector.every((value) => typeof value === 'number' && Number.isFinite(value))
      ) {
        throw Object.assign(
          new Error(`Embedding dimension mismatch: expected ${dimensions}, received ${Array.isArray(vector) ? vector.length : 0}.`),
          { status: 502 },
        )
      }
      allEmbeddings.push(vector)
    }
  }

  return allEmbeddings
}

export async function generateChatCompletion({ messages, temperature = 0.1, maxTokens = 450 }) {
  const { apiKey, endpoint, model } = getChatConfig()

  let response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        messages,
      }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch (error) {
    if (error.name === 'TimeoutError') {
      throw Object.assign(new Error('The AI provider timed out.'), { status: 504 })
    }
    throw Object.assign(new Error(`AI provider request failed: ${error.message}`), { status: 502 })
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = data?.error?.message || data?.message
    throw Object.assign(
      new Error(detail ? `AI provider error: ${detail}` : 'The AI provider request failed.'),
      { status: 502 },
    )
  }

  const content = data?.choices?.[0]?.message?.content?.trim()
  if (!content) {
    throw Object.assign(new Error('The AI provider returned an empty response.'), { status: 502 })
  }

  return { content, model }
}
