export interface User {
  id: string
  username: string
  email?: string | null
  avatar_color: string
}

export interface ReplyTo {
  id: string
  sender_id: string
  text: string
}

export interface Message {
  id: string
  conversation_id: string
  sender_id: string
  text: string
  reply_to?: ReplyTo | null
  likes?: string[]
  created_at: string
  // Client-only: set on optimistic messages awaiting server confirmation.
  pending?: boolean
}

export type ConversationType = 'direct' | 'group'

export interface ReadCursor {
  delivered_at: string | null
  read_at: string | null
}

export interface Conversation {
  id: string
  type: ConversationType
  name: string | null
  avatar_color: string | null
  other_user: User | null
  members: User[]
  last_message: string | null
  last_message_at: string | null
  read_state: Record<string, ReadCursor>
  unread_count: number
}

export type MessageStatus = 'sent' | 'delivered' | 'seen'

export interface AuthResponse {
  token: string
  user: User
}

// WebSocket message envelopes
export type ServerEvent =
  | {
      type: 'message'
      message: Message
      conversation: Conversation
      clientId?: string
    }
  | { type: 'typing'; conversationId: string; from: string; isTyping: boolean }
  | {
      type: 'receipt'
      conversationId: string
      userId: string
      delivered_at: string | null
      read_at: string | null
    }
  | {
      type: 'reaction'
      conversationId: string
      messageId: string
      likes: string[]
    }
  | { type: 'presence'; userId: string; online: boolean }
  | { type: 'presence:init'; online: string[] }
  | { type: 'error'; detail: string }
