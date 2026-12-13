import { useCallback, useEffect, useState } from 'react';

import { supabase } from '../../lib/supabase';
import type { ChatMessage } from '../../types';

interface UseContributorChatOptions {
  currentCollectorId: string | null;
  deviceId: string | null;
  onCollectorDiscovered: (collectorId: string) => void;
}

export function useContributorChat({
  currentCollectorId,
  deviceId,
  onCollectorDiscovered,
}: UseContributorChatOptions) {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [historyOwner, setHistoryOwner] = useState(deviceId);
  if (historyOwner !== deviceId) {
    setHistoryOwner(deviceId);
    setMessages([]);
    setIsChatOpen(false);
  }
  if (!currentCollectorId && isChatOpen) setIsChatOpen(false);

  useEffect(() => {
    if (!deviceId) return;
    let active = true;

    const fetchHistory = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`sender_id.eq.${deviceId},receiver_id.eq.${deviceId}`)
        .order('created_at', { ascending: true });
      if (error) {
        console.error('Error fetching contributor chat history:', error);
        return;
      }
      if (active && data) setMessages(data as ChatMessage[]);
    };

    void fetchHistory();
    const channel = supabase
      .channel(`chat-room-contributor-${deviceId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
      }, (payload) => {
        if (!active) return;
        const message = payload.new as ChatMessage;
        const isForContributor = message.receiver_id === deviceId;
        const isFromContributor = message.sender_id === deviceId;
        if (!isForContributor && !isFromContributor) return;

        setMessages((currentMessages) => {
          if (currentMessages.some((item) => item.id === message.id)) return currentMessages;
          return [...currentMessages, message];
        });
        if (isForContributor) onCollectorDiscovered(message.sender_id);
      })
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [deviceId, onCollectorDiscovered]);

  const sendMessage = useCallback(async (text: string) => {
    const content = text.trim();
    if (!content || !currentCollectorId || !deviceId) return;

    const { error } = await supabase.from('messages').insert({
      sender_id: deviceId,
      receiver_id: currentCollectorId,
      content,
    });
    if (error) console.error('Failed to send contributor message:', error);
  }, [currentCollectorId, deviceId]);

  return {
    isChatOpen,
    messages,
    sendMessage,
    setIsChatOpen,
  };
}
