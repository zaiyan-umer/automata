import { getMessagesByConversationId } from "../services/data/messages.dal";
import { ActionClassifierHistoryMessageType } from "@/lib/types";

export async function buildConversationHistory(conversationId: string | undefined): Promise<ActionClassifierHistoryMessageType[]> {
  if (!conversationId) return [];

  const allMessages = await getMessagesByConversationId(conversationId, 5);
  return allMessages.map(m => ({ 
    role: m.role as 'user' | 'assistant', 
    content: m.content,
    workflowId: m.workflowId || undefined
  }));
}