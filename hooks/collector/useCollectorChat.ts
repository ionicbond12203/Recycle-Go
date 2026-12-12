import { useEffect, useState } from 'react';
import { isRoutingTestStop } from '../../domain/collector/pickupRoute';
import { sendChatMessage, watchChat } from '../../services/collector/collectorRealtime';
import type { ChatMessage } from '../../types';

export function useCollectorChat(collectorId: string, peer?: string) {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  useEffect(() => {
    setIsChatOpen(false);
    setMessages([]);
    if (!peer || isRoutingTestStop(peer)) return;
    return watchChat(collectorId, peer, setMessages);
  }, [collectorId, peer]);

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || !peer || isRoutingTestStop(peer)) return;
    await sendChatMessage(collectorId, peer, text.trim());
  };

  return { isChatOpen, setIsChatOpen, messages, handleSendMessage };
}
