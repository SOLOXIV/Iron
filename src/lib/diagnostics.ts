/**
 * Diagnostic event logger for debugging auth/loading issues.
 * Events are stored in memory and can be exported for troubleshooting.
 * Works in both __DEV__ and production EAS builds.
 */

const MAX_EVENTS = 50;

type LogLevel = 'info' | 'warn' | 'error';

export interface LogEvent {
  ts: string;
  level: LogLevel;
  tag: string;
  message: string;
  data?: Record<string, unknown>;
}

const events: LogEvent[] = [];

function ts(): string {
  return new Date().toISOString();
}

export function log(
  tag: string,
  message: string,
  level: LogLevel = 'info',
  data?: Record<string, unknown>
) {
  const event: LogEvent = { ts: ts(), level, tag, message, data };
  events.push(event);
  if (events.length > MAX_EVENTS) events.shift();
  if (__DEV__) {
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    fn(`[${tag}] ${message}`, data ?? '');
  }
}

export function getEvents(): LogEvent[] {
  return [...events];
}

export function getDebugInfo(extra?: Record<string, unknown>): string {
  const lines: string[] = [
    `--- Iron Debug Info ${ts()} ---`,
    `__DEV__: ${__DEV__}`,
    '',
    'Recent events:',
    ...events.map(
      (e) => `[${e.ts}] [${e.level}] ${e.tag}: ${e.message}${e.data ? ` ${JSON.stringify(e.data)}` : ''}`
    ),
  ];
  if (extra && Object.keys(extra).length > 0) {
    lines.push('', 'Current state:', JSON.stringify(extra, null, 2));
  }
  return lines.join('\n');
}

export function clearEvents() {
  events.length = 0;
}
