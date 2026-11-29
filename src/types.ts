export type Profile = {
  id: number;
  user_id: string;
  email: string | null;
  display_name: string;
  avatar_url: string | null;
  role: 'user' | 'admin' | string;
  plan: string;
  bio: string | null;
  created_at: string;
};

export type Folder = {
  id: number;
  user_id: string;
  name: string;
  color: string | null;
  created_at: string;
};

export type Conversation = {
  id: number;
  user_id: string;
  title: string;
  folder_id: number | null;
  model: string | null;
  speed: boolean | null;
  pinned: boolean | null;
  archived: boolean | null;
  share_token: string | null;
  created_at: string;
  updated_at: string;
};

export type Attachment = {
  url: string;
  name: string;
  mime: string;
  size: number;
  kind: 'image' | 'pdf' | 'text' | 'file';
  width?: number | null;
  height?: number | null;
  excerpt?: string | null;
};

export type Message = {
  id?: number;
  conversation_id?: number;
  user_id?: string;
  role: 'user' | 'assistant' | 'system' | string;
  content: string;
  attachments?: Attachment[] | null;
  model?: string | null;
  provider?: string | null;
  created_at?: string;
  pending?: boolean;
};

export type LibraryItem = {
  id: number;
  user_id: string;
  title: string;
  kind: string;
  content: string;
  tags: string | null;
  starred: boolean | null;
  created_at: string;
};

export type Integration = {
  id: number;
  user_id: string;
  provider: string;
  label: string;
  blurb: string | null;
  status: string;
  config: { workspace?: string; note?: string } | null;
  connected_at: string | null;
};

export type Notice = {
  id: number;
  user_id: string;
  title: string;
  body: string | null;
  read: boolean | null;
  href: string | null;
  created_at: string;
};

export type Settings = {
  id?: number;
  user_id: string;
  default_model: string;
  speed_mode: boolean;
  voice_out: boolean;
  enter_to_send: boolean;
  show_timestamps: boolean;
};

export type Plan = {
  id: number;
  slug: string;
  name: string;
  price_monthly: number;
  blurb: string;
  features: string[];
  highlighted: boolean;
  sort: number;
};

export type UsagePayload = {
  plan: string;
  limit: number;
  usedToday: number;
  totals: { events: number; tokens: number; chats: number };
  byDay: { day: string; tokens: number; events: number }[];
  recent: { id: number; event_type: string; tokens: number; model: string | null; provider: string | null; created_at: string }[];
};
