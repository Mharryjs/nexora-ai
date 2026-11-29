/**
 * One data API for conversations + messages that works in both modes:
 *  - Signed in: talks to the Supabase-backed serverless API (durable history).
 *  - Guest: talks to localStore (this-browser history) so free mode works
 *    with zero setup, exactly as the spec's "casual visitors" flow requires.
 */
import { api } from './api';
import supabase, { isSupabaseConfigured } from './supabase';
import * as local from './localStore';
import type { Attachment, Conversation, Message } from '../types';

export async function isAuthed(): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  const { data } = await supabase.auth.getSession();
  return Boolean(data.session?.access_token);
}

export async function listConversations(): Promise<Conversation[]> {
  if (await isAuthed()) return api<Conversation[]>('/api/conversations');
  return local.listConversations();
}

export async function createConversation(input: { title?: string; model?: string; speed?: boolean }): Promise<Conversation> {
  if (await isAuthed()) return api<Conversation>('/api/conversations', { method: 'POST', body: JSON.stringify(input) });
  return local.createConversation(input);
}

export async function updateConversation(id: number, patch: Partial<Pick<Conversation, 'title' | 'pinned' | 'archived' | 'model' | 'speed'>>): Promise<void> {
  if (await isAuthed()) {
    await api('/api/conversations', { method: 'PUT', body: JSON.stringify({ id, ...patch }) });
    return;
  }
  return local.updateConversation(id, patch);
}

export async function deleteConversation(id: number): Promise<void> {
  if (await isAuthed()) {
    await api(`/api/conversations?id=${id}`, { method: 'DELETE' });
    return;
  }
  return local.deleteConversation(id);
}

export async function listMessages(conversationId: string | number): Promise<Message[]> {
  if (await isAuthed()) return api<Message[]>(`/api/messages?conversationId=${encodeURIComponent(String(conversationId))}`);
  return local.listMessages(conversationId);
}

export async function addMessage(
  conversationId: string | number,
  input: { role: string; content: string; attachments?: Attachment[] | null; model?: string | null; provider?: string | null },
): Promise<void> {
  if (await isAuthed()) {
    await api('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ conversationId: Number(conversationId), role: input.role, content: input.content, attachments: input.attachments || null, model: input.model || null, provider: input.provider || null }),
    });
    return;
  }
  await local.addMessage(conversationId, input);
}

export async function deleteMessage(conversationId: string | number, messageId: number): Promise<void> {
  if (await isAuthed()) {
    await api(`/api/messages?conversationId=${encodeURIComponent(String(conversationId))}&id=${encodeURIComponent(String(messageId))}`, { method: 'DELETE' });
    return;
  }
  await local.deleteMessage(conversationId, messageId);
}

/** Remove the newest assistant reply (used by Regenerate). Best-effort. */
export async function deleteLastAssistant(conversationId: string | number): Promise<void> {
  const rows = await listMessages(conversationId);
  const last = [...rows].reverse().find((m) => m.role === 'assistant');
  if (last?.id) await deleteMessage(conversationId, last.id);
}
