import { NextResponse } from 'next/server';
import { insertMessage } from '../../../services/data/messages.dal';
import { handleCreate } from '../../../services/handlers/create';
import { handleUpdate } from '../../../services/handlers/update';
import { classifyAction } from '../../../services/pipeline/classifier';
import { parseIntent } from '../../../services/pipeline/intent';
import { buildConversationHistory } from '../../../lib/history';
import { validateRequiredEnv } from '@/lib/config';

export async function POST(req: Request) {
  try {
    validateRequiredEnv();
    const body = await req.json();
    const { message, conversation_id } = body;
    
    if (!message?.trim()) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (type: string, data: any) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, ...data })}\n\n`));
          } catch (e) {
            console.error("Failed to enqueue", e);
          }
        };

        try {
          const history = await buildConversationHistory(conversation_id);

          if (conversation_id) {
            await insertMessage({
              conversationId: conversation_id,
              role: "user",
              content: message
            });
          }

          sendEvent('thinking', { message: 'Analyzing request and history...' });
          const classification = await classifyAction(message, history);
          const { actionType } = classification;

          if (actionType === 'NEED_CLARIFICATION') {
            if (conversation_id) {
              await insertMessage({
                conversationId: conversation_id,
                role: 'assistant',
                content: classification.reason
              });
            }
            sendEvent('message', {
              role: 'assistant',
              content: classification.reason
            });
            return;
          }

          if (actionType === 'NOT_ALLOWED') {
            sendEvent('error', { error: classification.reason });
            return;
          }

          sendEvent('thinking', { message: `Determined action: ${actionType.replace('_', ' ')}. ${classification.reason} Parsing required nodes...` });
          const { intent, predictedNodes, suggestedName } = await parseIntent(
            message,
            actionType === 'UPDATE_EXISTING' ? history : [],
            actionType
          );

          sendEvent('thinking', { message: `Intent parsed successfully. Predicted nodes: ${predictedNodes.join(', ')}` });

          if (actionType === 'UPDATE_EXISTING') {
            await handleUpdate({ message, intent, predictedNodes, history, conversation_id, sendEvent });
          } else {
            await handleCreate({ message, intent, predictedNodes, suggestedName, conversation_id, sendEvent });
          }

        } catch (error: any) {
          console.error('Error in pipeline:', error);
          sendEvent('error', { error: error?.message || 'Failed to process request' });
        } finally {
          controller.close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
      },
    });

  } catch (error) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}