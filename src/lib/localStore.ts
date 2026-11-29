/**
 * Guest (local) persistence for conversations and messages.
 * Used when no Supabase session exists — the spec's free mode lets casual
 * visitors chat without an account, so history lives in this browser only.
 */
import type { Attachment, Conversation, Message } from '../types';

const KEY = 'nexora_local_chats';

type LocalDB = {
  conversations: Conversation[];
  messages: Record<string, Message[]>;
};

function read(): LocalDB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDB;
      return { conversations: parsed.conversations || [], messages: parsed.messages || {} };
    }
  } catch { /* corrupted storage starts fresh */ }
  return { conversations: [], messages: {} };
}

function write(db: LocalDB) {
  try {
    // Keep the newest 40 conversations so storage cannot grow forever.
    db.conversations = db.conversations
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .slice(0, 40);
    for (const id of Object.keys(db.messages)) {
      db.messages[id] = db.messages[id].slice(-200);
    }
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch { /* storage full — drop silently */ }
}

function nextId(): number {
  return Date.now() * 100 + Math.floor(Math.random() * 100);
}

export async function listConversations(): Promise<Conversation[]> {
  return read().conversations
    .filter((c) => !c.archived)
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
}

export async function createConversation(input: { title?: string; model?: string; speed?: boolean }): Promise<Conversation> {
  const db = read();
  const now = new Date().toISOString();
  const row: Conversation = {
    id: nextId(),
    user_id: 'local',
    title: (input.title || 'New chat').slice(0, 80),
    folder_id: null,
    model: input.model || 'pro',
    speed: input.speed !== false,
    pinned: false,
    archived: false,
    share_token: null,
    created_at: now,
    updated_at: now,
  };
  db.conversations.push(row);
  write(db);
  return row;
}

export async function updateConversation(id: number, patch: Partial<Pick<Conversation, 'title' | 'pinned' | 'archived' | 'model' | 'speed'>>): Promise<void> {
  const db = read();
  const row = db.conversations.find((c) => c.id === id);
  if (!row) return;
  Object.assign(row, patch, { updated_at: new Date().toISOString() });
  write(db);
}

export async function deleteConversation(id: number): Promise<void> {
  const db = read();
  db.conversations = db.conversations.filter((c) => c.id !== id);
  delete db.messages[String(id)];
  write(db);
}

export async function listMessages(conversationId: string | number): Promise<Message[]> {
  const db = read();
  return db.messages[String(conversationId)] || [];
}

export async function addMessage(
  conversationId: string | number,
  input: { role: string; content: string; attachments?: Attachment[] | null; model?: string | null; provider?: string | null },
): Promise<Message> {
  const db = read();
  const key = String(conversationId);
  const row: Message = {
    id: nextId(),
    conversation_id: Number(conversationId),
    user_id: 'local',
    role: input.role,
    content: input.content,
    attachments: input.attachments || null,
    model: input.model || null,
    provider: input.provider || null,
    created_at: new Date().toISOString(),
  };
  db.messages[key] = [...(db.messages[key] || []), row];
  const convo = db.conversations.find((c) => c.id === Number(conversationId));
  if (convo) convo.updated_at = new Date().toISOString();
  write(db);
  return row;
}

export async function deleteMessage(conversationId: string | number, messageId: number): Promise<void> {
  const db = read();
  const key = String(conversationId);
  db.messages[key] = (db.messages[key] || []).filter((m) => m.id !== messageId);
  write(db);
}

/** Search titles + message content within local history. */
export async function searchLocal(query: string): Promise<{
  conversations: Array<{ id: number; title: string }>;
  messages: Array<{ id: number; conversation_id: number; content: string }>;
}> {
  const needle = query.trim().toLowerCase();
  if (!needle) return { conversations: [], messages: [] };
  const db = read();
  return {
    conversations: db.conversations.filter((c) => c.title.toLowerCase().includes(needle)).slice(0, 20).map((c) => ({ id: c.id, title: c.title })),
    messages: Object.entries(db.messages)
      .flatMap(([cid, rows]) => rows.filter((m) => m.content.toLowerCase().includes(needle)).slice(0, 20).map((m) => ({ id: m.id || 0, conversation_id: Number(cid), content: m.content })))
      .slice(0, 20),
  };
}
