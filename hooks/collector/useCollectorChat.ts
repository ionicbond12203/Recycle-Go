import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { ChatMessage, Job } from '../../types';

export function useCollectorChat(activeJob: Job | null, collectorId: string | null) {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  useEffect(() => {
    if (!activeJob || !collectorId) return;

    console.log("Subscribing to chat. Job ID:", activeJob.id, "Collector ID:", collectorId);

    const fetchHistory = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`and(sender_id.eq.${collectorId},receiver_id.eq.${activeJob.id}),and(sender_id.eq.${activeJob.id},receiver_id.eq.${collectorId})`)
        .order('created_at', { ascending: true });

      if (error) console.log("Error fetching chat history:", error);
      if (data) setMessages(data);
    };
    fetchHistory();

    const channel = supabase
      .channel(`chat-home-${collectorId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload: any) => {
        const newMsg = payload.new as ChatMessage;
        console.log("New message received:", newMsg);

        const isRelevant =
          (newMsg.sender_id === activeJob.id && newMsg.receiver_id === collectorId) ||
          (newMsg.sender_id === collectorId && newMsg.receiver_id === activeJob.id);

        if (isRelevant) {
          setMessages((prev: ChatMessage[]) => {
            if (prev.some((m: ChatMessage) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
        }
      })
      .subscribe((status: string) => {
        console.log("Chat subscription status:", status);
      });

    return () => { supabase.removeChannel(channel); };
  }, [activeJob, collectorId]);

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || !activeJob || !collectorId) return;
    await supabase.from('messages').insert({
      sender_id: collectorId,
      receiver_id: activeJob.id,
      content: text.trim()
    });
  };

  return { isChatOpen, setIsChatOpen, messages, handleSendMessage };
}
