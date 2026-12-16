import { MAX_CONCURRENT } from './config.ts'

export function semaphore(limit = MAX_CONCURRENT) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('Invalid concurrency')
  const waiting: (() => void)[] = []
  let available = limit
  return async function run<T>(operation: () => Promise<T>) {
    if (available > 0) available--
    else await new Promise<void>((resolve) => waiting.push(resolve))
    try {
      return await operation()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else available++
    }
  }
}
