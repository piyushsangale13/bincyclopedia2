import { useCallback, useEffect, useRef, useState } from 'react'

import { ChatWindow } from '../components/ChatWindow'
import { Icon } from '../components/Icon'
import { NewChatModal } from '../components/NewChatModal'
import { NewGroupModal } from '../components/NewGroupModal'
import { Sidebar } from '../components/Sidebar'
import { SoundPrompt } from '../components/SoundPrompt'
import { useAuth } from '../context/AuthContext'
import { useSocket } from '../context/SocketContext'
import { api } from '../lib/api'
import { memberById } from '../lib/conversation'
import { soundPref } from '../lib/preferences'
import { playNotification } from '../lib/sound'
import type {
  Conversation,
  Message,
  ReadCursor,
  ReplyTo,
  ServerEvent,
  User,
} from '../types'

// Must match the server's default page size so we can infer "has more".
const MESSAGE_PAGE = 100

export function Chat() {
  const { user } = useAuth()
  const { socket, connected, onlineUsers } = useSocket()

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [active, setActive] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [modal, setModal] = useState<null | 'direct' | 'group'>(null)
  const [typingIds, setTypingIds] = useState<string[]>([])
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [soundDecided, setSoundDecided] = useState(true)

  const activeRef = useRef<Conversation | null>(null)
  activeRef.current = active
  const socketRef = useRef(socket)
  socketRef.current = socket
  const soundRef = useRef(soundEnabled)
  soundRef.current = soundEnabled
  const focusedRef = useRef(true)
  const typingTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  // Restore the notification-sound choice (or prompt on first visit).
  useEffect(() => {
    const pref = soundPref.get()
    if (pref === null) {
      setSoundDecided(false)
    } else {
      setSoundEnabled(pref)
    }
  }, [])

  const chooseSound = useCallback((enable: boolean) => {
    soundPref.set(enable)
    setSoundEnabled(enable)
    setSoundDecided(true)
    if (enable) playNotification() // confirm it works (also unlocks audio)
  }, [])

  // Tell the server we've read a conversation, and clear its unread badge.
  const markRead = useCallback((conversationId: string) => {
    socketRef.current?.sendRead(conversationId)
    setConversations((prev) =>
      prev.map((c) =>
        c.id === conversationId ? { ...c, unread_count: 0 } : c,
      ),
    )
  }, [])

  // Load the conversation list once.
  useEffect(() => {
    api.conversations().then(setConversations).catch(() => {})
  }, [])

  // Track window focus so we only auto-mark-read while actually looking.
  useEffect(() => {
    const update = () => {
      focusedRef.current = document.visibilityState === 'visible'
      if (focusedRef.current && activeRef.current) markRead(activeRef.current.id)
    }
    update()
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
    }
  }, [markRead])

  // Load the most recent page of history when the open conversation changes.
  useEffect(() => {
    if (!active) {
      setMessages([])
      setHasMore(false)
      return
    }
    const id = active.id
    let cancelled = false
    setTypingIds([])
    setHasMore(false)
    api
      .conversationMessages(id)
      .then((m) => {
        if (cancelled) return
        setMessages(m)
        setHasMore(m.length >= MESSAGE_PAGE)
      })
      .catch(() => !cancelled && setMessages([]))
    return () => {
      cancelled = true
    }
  }, [active?.id])

  // Open a conversation: mark it read and clear its badge. Push a history
  // entry (only when opening from the list) so the device/browser Back button
  // closes the chat instead of leaving the app.
  const openConversation = useCallback(
    (convo: Conversation) => {
      if (!activeRef.current) {
        window.history.pushState({ chatOpen: true }, '')
      }
      setActive(convo)
      markRead(convo.id)
    },
    [markRead],
  )

  // Back (device or browser) closes the open chat rather than navigating away.
  useEffect(() => {
    const onPop = () => {
      if (activeRef.current) setActive(null)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Fetch the previous page of messages (older than the current oldest).
  const loadOlder = useCallback(async () => {
    if (!active || loadingOlder || !hasMore || messages.length === 0) return
    const conversationId = active.id
    const oldestId = messages[0].id
    setLoadingOlder(true)
    try {
      const older = await api.conversationMessages(conversationId, oldestId)
      if (activeRef.current?.id !== conversationId) return
      if (older.length < MESSAGE_PAGE) setHasMore(false)
      if (older.length > 0) {
        setMessages((prev) => {
          const existing = new Set(prev.map((m) => m.id))
          const fresh = older.filter((m) => !existing.has(m.id))
          return [...fresh, ...prev]
        })
      }
    } finally {
      setLoadingOlder(false)
    }
  }, [active, hasMore, loadingOlder, messages])

  const markTyping = useCallback((conversationId: string, from: string) => {
    if (conversationId !== activeRef.current?.id) return
    setTypingIds((prev) => (prev.includes(from) ? prev : [...prev, from]))
    const timers = typingTimers.current
    clearTimeout(timers.get(from))
    timers.set(
      from,
      setTimeout(() => {
        setTypingIds((prev) => prev.filter((id) => id !== from))
        timers.delete(from)
      }, 4000),
    )
  }, [])

  const applyReceipt = useCallback(
    (conversationId: string, userId: string, cursor: ReadCursor) => {
      const patch = (c: Conversation): Conversation =>
        c.id === conversationId
          ? { ...c, read_state: { ...c.read_state, [userId]: cursor } }
          : c
      setConversations((prev) => prev.map(patch))
      setActive((cur) => (cur ? patch(cur) : cur))
    },
    [],
  )

  // React to realtime events.
  useEffect(() => {
    if (!socket || !user) return
    return socket.onEvent((e: ServerEvent) => {
      if (e.type === 'message') {
        const conv = e.conversation
        const isActive = conv.id === activeRef.current?.id
        const fromOther = e.message.sender_id !== user.id
        const viewingLive = isActive && focusedRef.current

        setConversations((prev) => {
          const existing = prev.find((c) => c.id === conv.id)
          const prevUnread = existing?.unread_count ?? 0
          const unread = fromOther && !viewingLive ? prevUnread + 1 : 0
          return [{ ...conv, unread_count: unread }, ...prev.filter((c) => c.id !== conv.id)]
        })
        if (isActive) {
          setActive((cur) => (cur ? { ...conv, unread_count: 0 } : cur))
          setMessages((prev) => {
            // Reconcile an optimistic message with its stored version.
            if (e.clientId) {
              const idx = prev.findIndex((m) => m.id === e.clientId)
              if (idx !== -1) {
                const copy = [...prev]
                copy[idx] = e.message
                return copy
              }
            }
            return prev.some((m) => m.id === e.message.id)
              ? prev
              : [...prev, e.message]
          })
          setTypingIds((prev) => prev.filter((id) => id !== e.message.sender_id))
        }
        if (fromOther) {
          socketRef.current?.sendDelivered(conv.id)
          if (soundRef.current) playNotification()
          if (viewingLive) socketRef.current?.sendRead(conv.id)
        }
      } else if (e.type === 'receipt') {
        applyReceipt(e.conversationId, e.userId, {
          delivered_at: e.delivered_at,
          read_at: e.read_at,
        })
      } else if (e.type === 'reaction') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === e.messageId ? { ...m, likes: e.likes } : m,
          ),
        )
      } else if (e.type === 'typing') {
        if (e.isTyping) markTyping(e.conversationId, e.from)
        else setTypingIds((prev) => prev.filter((id) => id !== e.from))
      }
    })
  }, [socket, user, markTyping, applyReceipt])

  const openDirect = useCallback(
    async (u: User) => {
      setModal(null)
      const convo = await api.createDirect(u.id)
      setConversations((prev) => [convo, ...prev.filter((c) => c.id !== convo.id)])
      openConversation(convo)
    },
    [openConversation],
  )

  const createGroup = useCallback(
    async (name: string, memberIds: string[]) => {
      setModal(null)
      const convo = await api.createGroup(name, memberIds)
      setConversations((prev) => [convo, ...prev.filter((c) => c.id !== convo.id)])
      openConversation(convo)
    },
    [openConversation],
  )

  const handleSend = useCallback(
    (text: string, replyTo?: ReplyTo | null) => {
      if (!active || !socket || !user) return
      // Optimistic: show the message instantly, reconcile when the server
      // echoes it back with this clientId (hides the send round-trip).
      const clientId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      const optimistic: Message = {
        id: clientId,
        conversation_id: active.id,
        sender_id: user.id,
        text,
        reply_to: replyTo ?? null,
        created_at: new Date().toISOString(),
        pending: true,
      }
      setMessages((prev) => [...prev, optimistic])
      setConversations((prev) =>
        prev.map((c) =>
          c.id === active.id
            ? { ...c, last_message: text, last_message_at: optimistic.created_at }
            : c,
        ),
      )
      socket.sendMessage(active.id, text, clientId, replyTo?.id)
    },
    [active, socket, user],
  )

  const handleTyping = useCallback(
    (isTyping: boolean) => {
      if (active && socket) socket.sendTyping(active.id, isTyping)
    },
    [active, socket],
  )

  const handleLike = useCallback(
    (messageId: string) => {
      if (!active || !socket || !user) return
      socket.sendLike(active.id, messageId)
      // Optimistic toggle; reconciled by the 'reaction' broadcast.
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m
          const likes = new Set(m.likes ?? [])
          if (likes.has(user.id)) likes.delete(user.id)
          else likes.add(user.id)
          return { ...m, likes: [...likes] }
        }),
      )
    },
    [active, socket, user],
  )

  if (!user) return null

  const typingNames = active
    ? typingIds
        .map((id) => memberById(active, id)?.username)
        .filter((n): n is string => Boolean(n))
    : []

  return (
    <div className="flex h-full overflow-hidden bg-white">
      <div className={`${active ? 'hidden md:flex' : 'flex'} w-full md:w-auto`}>
        <Sidebar
          conversations={conversations}
          activeId={active?.id ?? null}
          onlineUsers={onlineUsers}
          connected={connected}
          soundEnabled={soundEnabled}
          onToggleSound={() => chooseSound(!soundEnabled)}
          onSelect={openConversation}
          onNewChat={() => setModal('direct')}
          onNewGroup={() => setModal('group')}
        />
      </div>

      <div className={`${active ? 'flex' : 'hidden md:flex'} min-w-0 flex-1`}>
        {active ? (
          <ChatWindow
            conversation={active}
            messages={messages}
            currentUserId={user.id}
            onlineUsers={onlineUsers}
            typingNames={typingNames}
            hasMore={hasMore}
            loadingOlder={loadingOlder}
            onLoadOlder={loadOlder}
            onBack={() => window.history.back()}
            onSend={handleSend}
            onTyping={handleTyping}
            onLike={handleLike}
          />
        ) : (
          <EmptyState />
        )}
      </div>

      {modal === 'direct' && (
        <NewChatModal onClose={() => setModal(null)} onSelect={openDirect} />
      )}
      {modal === 'group' && (
        <NewGroupModal onClose={() => setModal(null)} onCreate={createGroup} />
      )}
      {!soundDecided && <SoundPrompt onChoose={chooseSound} />}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-[#f5f6fa] text-center text-gray-400">
      <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-white shadow-sm">
        <Icon name="forum" filled size={40} className="text-brand" />
      </div>
      <h2 className="text-lg font-semibold text-gray-600">Bincyclopedia Chat</h2>
      <p className="mt-1 max-w-xs text-sm">
        Select a conversation, start a direct chat, or create a group to begin.
      </p>
    </div>
  )
}
