import { useEffect, useState } from 'react'

import { api } from '../lib/api'
import type { User } from '../types'
import { Avatar } from './Avatar'
import { Icon } from './Icon'

interface Props {
  onClose: () => void
  onSelect: (user: User) => void
}

export function NewChatModal({ onClose, onSelect }: Props) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<User[]>([])
  const [loading, setLoading] = useState(false)

  // Debounced search as the user types.
  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setResults([])
      return
    }
    setLoading(true)
    const handle = setTimeout(() => {
      api
        .searchUsers(q)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setLoading(false))
    }, 300)
    return () => clearTimeout(handle)
  }, [query])

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-24"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
          <Icon name="search" className="text-gray-400" size={22} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by username…"
            className="w-full bg-transparent py-1 text-sm outline-none"
          />
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <Icon name="close" size={22} />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto">
          {loading && (
            <p className="px-4 py-6 text-center text-sm text-gray-400">Searching…</p>
          )}
          {!loading && query.trim() && results.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-gray-400">
              No users found
            </p>
          )}
          {results.map((user) => (
            <button
              key={user.id}
              onClick={() => onSelect(user)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-gray-50"
            >
              <Avatar username={user.username} color={user.avatar_color} size={40} />
              <span className="font-medium text-gray-900">@{user.username}</span>
            </button>
          ))}
          {!query.trim() && (
            <p className="px-4 py-6 text-center text-sm text-gray-400">
              Find people by their unique username
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
