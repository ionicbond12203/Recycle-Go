import type { ChatMessage } from '../../types';

// The initial read can finish after INSERT events. Preserve both, including
// messages with the same timestamp and ids represented as bigint strings.
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const ids = new Set(current.map(message => String(message.id)));
  const added = incoming.filter(message => {
    const id = String(message.id);
    if (ids.has(id)) return false;
    ids.add(id);
    return true;
  });
  if (!added.length) return current;
  return [...current, ...added].sort((a, b) =>
    Date.parse(a.created_at) - Date.parse(b.created_at) ||
    String(a.id).localeCompare(String(b.id), 'en', { numeric: true }));
}

// Collapse bursts into one running operation and the latest queued value.
// The consumer handles errors so an offline write cannot block later work.
export function latestQueue<T>(consume: (value: T) => Promise<void>) {
  let next: { value: T } | undefined;
  let running: Promise<void> | undefined;

  async function drain() {
    try {
      while (next) {
        const { value } = next;
        next = undefined;
        await consume(value);
      }
    } finally {
      running = undefined;
    }
  }

  return {
    push(value: T) {
      next = { value };
      running ??= drain();
      return running;
    },
    clear() { next = undefined; },
  };
}
