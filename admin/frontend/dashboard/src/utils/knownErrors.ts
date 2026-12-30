interface KnownError {
  pattern: RegExp
  message: string
  key: string
}

const knownErrors: KnownError[] = [
  {
    pattern: /no space left on device|ENOSPC|disk quota exceeded|not enough space/i,
    message: 'The server is out of disk space. Free up space or upgrade the storage, then retry.',
    key: 'updateFlow.disk',
  },
  {
    pattern: /out of memory|cannot allocate memory|ENOMEM/i,
    message: 'The server ran out of memory. Free up memory or upgrade the server, then retry.',
    key: 'updateFlow.memory',
  },
  {
    pattern: /ETIMEDOUT|ECONNRESET|getaddrinfo|temporary failure in name resolution/i,
    message: 'The server could not reach the network. Check its connection, then retry.',
    key: 'updateFlow.network',
  },
]

export const knownErrorMessage = (message: string | undefined | null, excerpt?: string | null, t?: (key: string) => string): string | null => {
  const text = [message, excerpt].filter(Boolean).join('\n')
  const known = knownErrors.find(({ pattern }) => pattern.test(text))

  return known ? (t?.(known.key) ?? known.message) : null
}
