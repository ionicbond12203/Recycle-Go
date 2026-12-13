import { mergeMessages } from '../../domain/collector/realtime';
import { supabase } from '../../lib/supabase';
import type { ChatMessage, Transaction } from '../../types';

type Channel = ReturnType<typeof supabase.channel>;

// Read after joining to close the snapshot/stream gap. Fall back to REST
// when the websocket is slow, and reconcile on every subsequent reconnect.
function observe<T>(
  channel: Channel,
  read: () => Promise<T>,
  commit: (value: T) => void,
) {
  let revision = 0;
  let live = true;
  async function refresh() {
    if (!live) return;
    const token = ++revision;
    try {
      const value = await read();
      if (live && token === revision) commit(value);
    } catch (error) {
      if (live) console.warn('Collector refresh failed', error);
    }
  }
  const fallback = setTimeout(refresh, 1500);
  channel.subscribe(status => {
    if (status !== 'SUBSCRIBED') return;
    clearTimeout(fallback);
    void refresh();
  });
  return () => {
    live = false;
    clearTimeout(fallback);
    void supabase.removeChannel(channel);
  };
}

export interface CollectorStats {
  balance: number;
  totalWeight: number;
}

export function watchStats(id: string, publish: (stats: CollectorStats) => void) {
  let active = true;
  let revision = 0;
  function apply(row: { wallet_balance?: number; total_weight?: number }) {
    if (!active || row.total_weight == null || row.wallet_balance == null) return;
    revision++;
    publish({ balance: Number(row.wallet_balance), totalWeight: Number(row.total_weight) });
  }
  const channel = supabase.channel('collector-stats-' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'collectors', filter: 'id=eq.' + id },
      event => apply(event.new));
  const stop = observe(channel, async () => {
    const token = revision;
    const { data, error } = await supabase.from('collectors').select('wallet_balance, total_weight')
      .eq('id', id).maybeSingle();
    if (error) throw error;
    return { data, token };
  }, ({ data, token }) => {
    if (data && token === revision) apply(data);
  });
  return () => { active = false; stop(); };
}

export function watchHistory(id: string, publish: (rows: Transaction[]) => void) {
  let active = true;
  let recent: Transaction[] = [];
  function merge(rows: Transaction[]) {
    if (!active) return;
    const byId = new Map(recent.map(row => [row.id, row]));
    for (const row of rows) {
      if (row.collector_id === id && row.status === 'confirmed') byId.set(row.id, row);
    }
    recent = [...byId.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 50);
    publish(recent);
  }
  const channel = supabase.channel('collector-transactions-' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: 'collector_id=eq.' + id },
      event => {
        if ('status' in event.new && event.new.status === 'confirmed') merge([event.new as Transaction]);
      });
  const stop = observe(channel, async () => {
    const { data, error } = await supabase.from('transactions').select('*')
      .eq('collector_id', id).eq('status', 'confirmed').order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    return data as Transaction[];
  }, merge);
  return () => { active = false; stop(); };
}

export function watchChat(id: string, peer: string, publish: (rows: ChatMessage[]) => void) {
  let active = true;
  let messages: ChatMessage[] = [];
  function merge(incoming: ChatMessage[]) {
    if (!active) return;
    const next = mergeMessages(messages, incoming.filter(row =>
      (row.sender_id === id && row.receiver_id === peer) ||
      (row.receiver_id === id && row.sender_id === peer)));
    if (next !== messages) {
      messages = next;
      publish(messages);
    }
  }
  const channel = supabase.channel('chat-home-' + id + '-' + peer)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' },
      event => merge([event.new as ChatMessage]));
  const stop = observe(channel, async () => {
    const { data, error } = await supabase.from('messages').select('*')
      .or(`and(sender_id.eq.${id},receiver_id.eq.${peer}),and(sender_id.eq.${peer},receiver_id.eq.${id})`)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data as ChatMessage[];
  }, merge);
  return () => { active = false; stop(); };
}

export async function sendChatMessage(id: string, peer: string, content: string) {
  const { error } = await supabase.from('messages').insert({ sender_id: id, receiver_id: peer, content });
  if (error) console.warn('Unable to send pickup message', error.message);
}
