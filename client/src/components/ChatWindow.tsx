import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type TouchEvent,
  type UIEvent,
} from 'react'

import { conversationDisplay, memberById, messageStatus } from '../lib/conversation'
import { dayKey, formatDateSeparator, formatTime } from '../lib/format'
import type { Conversation, Message, MessageStatus, ReplyTo } from '../types'
import { Avatar } from './Avatar'
import { Icon } from './Icon'

interface Props {
  conversation: Conversation
  messages: Message[]
  currentUserId: string
  onlineUsers: Set<string>
  typingNames: string[]
  hasMore: boolean
  loadingOlder: boolean
  onLoadOlder: () => void
  onBack: () => void
  onSend: (text: string, replyTo?: ReplyTo | null) => void
  onTyping: (isTyping: boolean) => void
  onLike: (messageId: string) => void
}

export function ChatWindow({
  conversation,
  messages,
  currentUserId,
  onlineUsers,
  typingNames,
  hasMore,
  loadingOlder,
  onLoadOlder,
  onBack,
  onSend,
  onTyping,
  onLike,
}: Props) {
  const [text, setText] = useState('')
  const [replyingTo, setReplyingTo] = useState<Message | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const typingTimer = useRef<ReturnType<typeof setTimeout>>()
  const highlightTimer = useRef<ReturnType<typeof setTimeout>>()
  const lastTap = useRef<{ id: string; ts: number }>({ id: '', ts: 0 })

  const nearBottomRef = useRef(true)
  const prependHeightRef = useRef<number | null>(null)

  const { title, color, isGroup } = conversationDisplay(conversation)
  const online =
    !isGroup && conversation.other_user
      ? onlineUsers.has(conversation.other_user.id)
      : false

  useEffect(() => {
    nearBottomRef.current = true
    prependHeightRef.current = null
    setReplyingTo(null)
    setHighlightId(null)
  }, [conversation.id])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    if (prependHeightRef.current != null) {
      el.scrollTop = el.scrollHeight - prependHeightRef.current
      prependHeightRef.current = null
    } else if (nearBottomRef.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, typingNames, replyingTo])

  function handleScroll(e: UIEvent<HTMLDivElement>) {
    const el = e.currentTarget
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
    if (el.scrollTop < 80 && hasMore && !loadingOlder) {
      prependHeightRef.current = el.scrollHeight
      onLoadOlder()
    }
  }

  function startReply(m: Message) {
    setReplyingTo(m)
    inputRef.current?.focus()
  }

  // Double-tap / double-click a message to like it.
  function handleTap(m: Message) {
    if (m.pending) return
    const now = Date.now()
    if (lastTap.current.id === m.id && now - lastTap.current.ts < 300) {
      onLike(m.id)
      lastTap.current = { id: '', ts: 0 }
    } else {
      lastTap.current = { id: m.id, ts: now }
    }
  }

  function flash(id: string) {
    setHighlightId(id)
    clearTimeout(highlightTimer.current)
    highlightTimer.current = setTimeout(() => setHighlightId(null), 1600)
  }

  // Jump to the original of a reply; page older messages in if needed.
  function jumpTo(messageId: string) {
    let tries = 15
    const attempt = () => {
      const el = scrollRef.current?.querySelector(
        `[data-mid="${CSS.escape(messageId)}"]`,
      ) as HTMLElement | null
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        flash(messageId)
        return
      }
      if (tries-- <= 0) return
      if (hasMore) onLoadOlder() // no-op if already loading / exhausted
      setTimeout(attempt, 350)
    }
    attempt()
  }

  function handleChange(value: string) {
    setText(value)
    onTyping(true)
    clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => onTyping(false), 1500)
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed) return
    const replyTo: ReplyTo | null = replyingTo
      ? {
          id: replyingTo.id,
          sender_id: replyingTo.sender_id,
          text:
            replyingTo.text.length > 140
              ? replyingTo.text.slice(0, 140) + '…'
              : replyingTo.text,
        }
      : null
    onSend(trimmed, replyTo)
    setText('')
    setReplyingTo(null)
    clearTimeout(typingTimer.current)
    onTyping(false)
  }

  const nameFor = (senderId: string) =>
    senderId === currentUserId
      ? 'You'
      : `@${memberById(conversation, senderId)?.username ?? 'user'}`

  const typingText = formatTyping(typingNames, isGroup)
  const subtitle = typingText
    ? typingText
    : isGroup
      ? `${conversation.members.length} members`
      : online
        ? 'Online'
        : 'Offline'

  let lastDay = ''

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-[#f5f6fa]">
      {/* Header */}
      <header className="flex items-center gap-3 border-b border-gray-100 bg-white px-4 py-3">
        <button
          onClick={onBack}
          className="rounded-full p-1 text-gray-500 hover:bg-gray-100 md:hidden"
        >
          <Icon name="arrow_back" size={24} />
        </button>
        <Avatar
          username={title.replace(/^@/, '')}
          color={color}
          size={42}
          online={isGroup ? undefined : online}
          icon={isGroup ? 'group' : undefined}
        />
        <div className="min-w-0">
          <p className="truncate font-semibold leading-tight text-gray-900">{title}</p>
          <p className="truncate text-xs text-gray-400">{subtitle}</p>
        </div>
      </header>

      {/* Messages */}
      <div className="relative flex-1 overflow-hidden">
        {loadingOlder && (
          <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
            <span className="rounded-full bg-white/90 px-3 py-1 text-xs text-gray-500 shadow-sm">
              Loading earlier messages…
            </span>
          </div>
        )}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="h-full space-y-1.5 overflow-y-auto overflow-x-hidden px-4 py-4"
        >
          {messages.length === 0 && (
            <div className="mt-20 text-center text-sm text-gray-400">
              No messages yet — send the first one!
            </div>
          )}
          {messages.map((m) => {
            const mine = m.sender_id === currentUserId
            const sender = isGroup && !mine ? memberById(conversation, m.sender_id) : undefined
            const status = mine && !m.pending ? messageStatus(conversation, m, currentUserId) : null
            const likes = m.likes ?? []
            const iLiked = likes.includes(currentUserId)

            const day = dayKey(m.created_at)
            const showDay = day !== lastDay
            lastDay = day

            return (
              <div key={m.id} data-mid={m.id} className={likes.length ? 'mb-2' : ''}>
                {showDay && (
                  <div className="my-3 flex justify-center">
                    <span className="rounded-full bg-gray-200/70 px-3 py-1 text-[11px] font-medium text-gray-600">
                      {formatDateSeparator(m.created_at)}
                    </span>
                  </div>
                )}
                <SwipeToReply onReply={() => startReply(m)}>
                  <div
                    className={`group flex items-center gap-1 ${
                      mine ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    {mine && <ReplyButton onClick={() => startReply(m)} />}
                    <div
                      onClick={() => handleTap(m)}
                      className={`relative max-w-[75%] rounded-2xl px-3.5 py-2 text-sm shadow-sm transition ${
                        mine
                          ? 'rounded-br-md bg-brand text-white'
                          : 'rounded-bl-md bg-white text-gray-900'
                      } ${
                        highlightId === m.id
                          ? 'ring-2 ring-brand ring-offset-2 ring-offset-[#f5f6fa]'
                          : ''
                      }`}
                    >
                      {sender && (
                        <p
                          className="mb-0.5 text-xs font-semibold"
                          style={{ color: sender.avatar_color }}
                        >
                          @{sender.username}
                        </p>
                      )}
                      {m.reply_to && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            jumpTo(m.reply_to!.id)
                          }}
                          className={`mb-1 block w-full rounded-lg border-l-2 px-2 py-1 text-left text-xs ${
                            mine
                              ? 'border-white/60 bg-white/15 text-indigo-50'
                              : 'border-brand bg-black/5 text-gray-600'
                          }`}
                        >
                          <span className="block font-semibold">
                            {nameFor(m.reply_to.sender_id)}
                          </span>
                          <span className="line-clamp-2 block break-words opacity-90">
                            {m.reply_to.text}
                          </span>
                        </button>
                      )}
                      <p className="whitespace-pre-wrap break-words">{m.text}</p>
                      <p
                        className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                          mine ? 'text-indigo-100' : 'text-gray-400'
                        }`}
                      >
                        {formatTime(m.created_at)}
                        {mine &&
                          (m.pending ? (
                            <Icon name="schedule" size={13} className="text-indigo-100" />
                          ) : (
                            status && <StatusTicks status={status} />
                          ))}
                      </p>

                      {likes.length > 0 && (
                        <div
                          className={`absolute -bottom-2.5 flex items-center gap-0.5 rounded-full border border-gray-100 bg-white px-1.5 py-0.5 shadow-sm ${
                            mine ? 'left-1' : 'right-1'
                          }`}
                        >
                          <Icon
                            name="favorite"
                            filled
                            size={12}
                            className={iLiked ? 'text-red-500' : 'text-red-400'}
                          />
                          {likes.length > 1 && (
                            <span className="text-[10px] font-medium text-gray-600">
                              {likes.length}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {!mine && <ReplyButton onClick={() => startReply(m)} />}
                  </div>
                </SwipeToReply>
              </div>
            )
          })}
          {typingNames.length > 0 && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-md bg-white px-4 py-3 shadow-sm">
                <TypingDots />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Reply preview */}
      {replyingTo && (
        <div className="flex items-center gap-2 border-t border-gray-100 bg-gray-50 px-3 py-2">
          <div className="w-1 self-stretch rounded bg-brand" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-brand">
              Replying to {nameFor(replyingTo.sender_id)}
            </p>
            <p className="truncate text-xs text-gray-500">{replyingTo.text}</p>
          </div>
          <button
            onClick={() => setReplyingTo(null)}
            className="rounded-full p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-600"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-gray-100 bg-white px-3 py-3"
      >
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="Type a message…"
          className="flex-1 rounded-full bg-gray-100 px-4 py-2.5 text-sm outline-none focus:bg-gray-50"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white transition hover:bg-brand-dark disabled:opacity-40"
        >
          <Icon name="send" filled size={22} />
        </button>
      </form>
    </section>
  )
}

/** Swipe a message to the right (touch) to reply — WhatsApp/Instagram style. */
function SwipeToReply({
  onReply,
  children,
}: {
  onReply: () => void
  children: ReactNode
}) {
  const contentRef = useRef<HTMLDivElement>(null)
  const iconRef = useRef<HTMLDivElement>(null)
  const startX = useRef(0)
  const startY = useRef(0)
  const dx = useRef(0)
  const axis = useRef<'?' | 'h' | 'v'>('?')

  const THRESHOLD = 56
  const MAX = 80

  function reset(animate: boolean) {
    const el = contentRef.current
    if (el) {
      el.style.transition = animate ? 'transform 0.18s ease' : ''
      el.style.transform = 'translateX(0)'
    }
    if (iconRef.current) iconRef.current.style.opacity = '0'
    dx.current = 0
    axis.current = '?'
  }

  function onTouchStart(e: TouchEvent) {
    const t = e.touches[0]
    startX.current = t.clientX
    startY.current = t.clientY
    axis.current = '?'
    if (contentRef.current) contentRef.current.style.transition = ''
  }

  function onTouchMove(e: TouchEvent) {
    const t = e.touches[0]
    const mx = t.clientX - startX.current
    const my = t.clientY - startY.current
    if (axis.current === '?' && (Math.abs(mx) > 8 || Math.abs(my) > 8)) {
      axis.current = Math.abs(mx) > Math.abs(my) ? 'h' : 'v'
    }
    if (axis.current !== 'h') return
    const d = Math.max(0, Math.min(mx, MAX))
    dx.current = d
    if (contentRef.current) contentRef.current.style.transform = `translateX(${d}px)`
    if (iconRef.current) iconRef.current.style.opacity = String(Math.min(1, d / THRESHOLD))
  }

  function onTouchEnd() {
    if (axis.current === 'h' && dx.current >= THRESHOLD) onReply()
    reset(true)
  }

  return (
    <div className="relative">
      <div
        ref={iconRef}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-brand"
        style={{ opacity: 0 }}
      >
        <Icon name="reply" size={22} />
      </div>
      <div
        ref={contentRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={{ touchAction: 'pan-y' }}
      >
        {children}
      </div>
    </div>
  )
}

function ReplyButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title="Reply"
      className="hidden shrink-0 rounded-full p-1 text-gray-400 transition hover:bg-gray-200 hover:text-gray-700 md:block md:opacity-0 md:group-hover:opacity-100"
    >
      <Icon name="reply" size={18} />
    </button>
  )
}

function StatusTicks({ status }: { status: MessageStatus }) {
  if (status === 'sent') {
    return <Icon name="done" size={14} className="text-indigo-100" />
  }
  return (
    <Icon
      name="done_all"
      size={14}
      className={status === 'seen' ? 'text-sky-300' : 'text-indigo-100'}
    />
  )
}

function formatTyping(names: string[], isGroup: boolean): string {
  if (names.length === 0) return ''
  if (!isGroup) return 'typing…'
  if (names.length === 1) return `${names[0]} is typing…`
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`
  return 'Several people are typing…'
}

function TypingDots() {
  return (
    <span className="flex gap-1">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="inline-block h-2 w-2 animate-bounce rounded-full bg-gray-400"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  )
}
