/** A warning sink: plugins take one so tests can capture messages. */
export type Warn = (message: string, data?: Record<string, unknown>) => void
