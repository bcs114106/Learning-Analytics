// Byte budgets approximate input tokens without adding a countTokens request.
// Reserve 34k tokens per pair in SQL, then reconcile with usageMetadata.
const encoder = new TextEncoder()
export const bytes = (value: unknown) => encoder.encode(JSON.stringify(value)).length

export function historyText(text: string, limit: number) {
  const encoded = encoder.encode(text)
  if (encoded.length <= limit) return text
  const decoder = new TextDecoder()
  const tail = Math.floor(limit / 3)
  return (
    decoder.decode(encoded.slice(0, limit - tail - 48)).replace(/\uFFFD$/, '') +
    '…（前文節錄）…' +
    decoder.decode(encoded.slice(-tail)).replace(/^\uFFFD/, '')
  )
}

// Keep summaries and exact ID matches. Fit complete rows and label any partial sets.
function fit(data: unknown, limit: number, ids: Map<string, number>) {
  const list = Array.isArray(data)
  const source = list ? { rows: data } : data
  const result: Record<string, unknown> = { partial: true }
  const tables: [string, unknown[]][] = []
  let remaining = limit - bytes(result)
  if (!source || typeof source !== 'object') return result
  for (const [key, value] of Object.entries(source)) {
    if (Array.isArray(value)) {
      tables.push([key, value])
    } else {
      const cost = bytes({ [key]: value })
      if (cost <= remaining) {
        result[key] = value
        remaining -= cost
      }
    }
  }
  for (const [index, [key, rows]] of tables.entries()) {
    const sample: unknown[] = []
    const table = { total: rows.length, rows: sample }
    const overhead = bytes({ [key]: table })
    if (remaining < overhead) continue
    result[key] = table
    remaining -= overhead
    let allowance = Math.floor(remaining / (tables.length - index))
    const rank = (row: any) => Math.max(ids.get(String(row?.pid)) ?? -1, ids.get(String(row?.student_id)) ?? -1)
    const ordered = ids.size ? [...rows].sort((a, b) => rank(b) - rank(a)) : rows
    for (const row of ordered) {
      if (allowance < 16) break
      const cost = bytes(row) + 1
      if (cost > allowance) continue
      sample.push(row)
      allowance -= cost
      remaining -= cost
    }
  }
  return result
}

export function toolData(modules: unknown[], conversation: string, budget: number) {
  const ids = new Map((conversation.match(/\d+/g) ?? []).map((id, index) => [id, index]))
  const output: unknown[] = []
  // Small modules use only what they need. Share the rest across larger modules.
  const ordered = modules
    .map((data, index) => ({ data, index, size: bytes(data) }))
    .sort((a, b) => a.size - b.size)
  for (const [i, { data, index, size }] of ordered.entries()) {
    const limit = Math.floor(budget / (ordered.length - i))
    output[index] = size <= limit ? data : fit(data, limit, ids)
    budget -= bytes(output[index])
  }
  return output
}
