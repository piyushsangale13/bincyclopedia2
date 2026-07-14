import type { Conversation, Message, MessageStatus, User } from '../types'

export interface ConvoDisplay {
  title: string
  color: string
  isGroup: boolean
}

export function conversationDisplay(c: Conversation): ConvoDisplay {
  if (c.type === 'group') {
    return {
      title: c.name || 'Group',
      color: c.avatar_color || '#6366f1',
      isGroup: true,
    }
  }
  return {
    title: c.other_user ? `@${c.other_user.username}` : 'Chat',
    color: c.other_user?.avatar_color || c.avatar_color || '#6366f1',
    isGroup: false,
  }
}

/** Map a sender id to its member (for showing names in group bubbles). */
export function memberById(c: Conversation, id: string): User | undefined {
  return c.members.find((m) => m.id === id)
}

/**
 * Status of one of *my* sent messages, from the other participants' read
 * cursors. In a group it reflects the least-advanced recipient (so "seen"
 * means everyone has seen it). Recipients with no cursor yet count as "sent".
 */
export function messageStatus(
  c: Conversation,
  message: Message,
  myId: string,
): MessageStatus {
  const others = c.members.filter((m) => m.id !== myId)
  if (others.length === 0) return 'sent'

  const sentAt = new Date(message.created_at).getTime()
  const reached = (iso: string | null) =>
    iso != null && new Date(iso).getTime() >= sentAt

  let allSeen = true
  let allDelivered = true
  for (const other of others) {
    const cur = c.read_state[other.id]
    if (!reached(cur?.read_at ?? null)) allSeen = false
    if (!reached(cur?.delivered_at ?? null)) allDelivered = false
  }
  if (allSeen) return 'seen'
  if (allDelivered) return 'delivered'
  return 'sent'
}
