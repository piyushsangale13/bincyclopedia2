import { useAuth } from '../context/AuthContext'
import { conversationDisplay } from '../lib/conversation'
import { formatConversationTime } from '../lib/format'
import type { Conversation } from '../types'
import { Avatar } from './Avatar'
import { Icon } from './Icon'

interface Props {
  conversations: Conversation[]
  activeId: string | null
  onlineUsers: Set<string>
  connected: boolean
  soundEnabled: boolean
  onToggleSound: () => void
  onSelect: (conversation: Conversation) => void
  onNewChat: () => void
  onNewGroup: () => void
}

export function Sidebar({
  conversations,
  activeId,
  onlineUsers,
  connected,
  soundEnabled,
  onToggleSound,
  onSelect,
  onNewChat,
  onNewGroup,
}: Props) {
  const { user, logout } = useAuth()

  return (
    <aside className="flex h-full w-full flex-col bg-white md:w-80 md:border-r md:border-gray-100">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <div className="flex items-center gap-3">
          {user && (
            <Avatar username={user.username} color={user.avatar_color} size={40} />
          )}
          <div>
            <p className="font-semibold leading-tight text-gray-900">
              @{user?.username}
            </p>
            <p className="flex items-center gap-1 text-xs text-gray-400">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  connected ? 'bg-green-500' : 'bg-gray-300'
                }`}
              />
              {connected ? 'Online' : 'Connecting…'}
            </p>
          </div>
        </div>
        <div className="flex items-center">
          <button
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute notification sounds' : 'Enable notification sounds'}
            className={`rounded-full p-2 transition hover:bg-gray-100 ${
              soundEnabled ? 'text-brand' : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            <Icon name={soundEnabled ? 'notifications_active' : 'notifications_off'} size={22} />
          </button>
          <button
            onClick={logout}
            title="Log out"
            className="rounded-full p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
          >
            <Icon name="logout" size={22} />
          </button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2 p-3">
        <button
          onClick={onNewChat}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand py-2.5 font-medium text-white transition hover:bg-brand-dark"
        >
          <Icon name="edit_square" size={20} />
          New chat
        </button>
        <button
          onClick={onNewGroup}
          title="New group"
          className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-3 py-2.5 font-medium text-gray-700 transition hover:bg-gray-50"
        >
          <Icon name="group_add" size={20} />
        </button>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-y-auto">
        {conversations.length === 0 && (
          <div className="mt-16 flex flex-col items-center px-6 text-center text-gray-400">
            <Icon name="chat_bubble" size={40} className="mb-2" />
            <p className="text-sm">No conversations yet.</p>
            <p className="text-sm">Start a chat or create a group!</p>
          </div>
        )}
        {conversations.map((c) => {
          const { title, color, isGroup } = conversationDisplay(c)
          const online =
            !isGroup && c.other_user ? onlineUsers.has(c.other_user.id) : undefined
          const unread = c.unread_count > 0
          return (
            <button
              key={c.id}
              onClick={() => onSelect(c)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left transition ${
                c.id === activeId ? 'bg-indigo-50' : 'hover:bg-gray-50'
              }`}
            >
              <Avatar
                username={title.replace(/^@/, '')}
                color={color}
                size={48}
                online={online}
                icon={isGroup ? 'group' : undefined}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <p className="truncate font-medium text-gray-900">{title}</p>
                  <span
                    className={`ml-2 shrink-0 text-xs ${
                      unread ? 'font-semibold text-brand' : 'text-gray-400'
                    }`}
                  >
                    {formatConversationTime(c.last_message_at)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={`truncate text-sm ${
                      unread ? 'font-semibold text-gray-900' : 'text-gray-500'
                    }`}
                  >
                    {c.last_message ??
                      (isGroup ? `${c.members.length} members` : 'Say hello 👋')}
                  </p>
                  {unread && (
                    <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-semibold text-white">
                      {c.unread_count > 99 ? '99+' : c.unread_count}
                    </span>
                  )}
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </aside>
  )
}
