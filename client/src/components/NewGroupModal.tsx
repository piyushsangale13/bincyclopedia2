import { useEffect, useState } from 'react'

import { api } from '../lib/api'
import type { User } from '../types'
import { Avatar } from './Avatar'
import { Icon } from './Icon'

interface Props {
  onClose: () => void
  onCreate: (name: string, memberIds: string[]) => void
}

export function NewGroupModal({ onClose, onCreate }: Props) {
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<User[]>([])
  const [selected, setSelected] = useState<User[]>([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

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

  function toggle(user: User) {
    setSelected((prev) =>
      prev.some((u) => u.id === user.id)
        ? prev.filter((u) => u.id !== user.id)
        : [...prev, user],
    )
  }

  const canCreate = name.trim().length > 0 && selected.length > 0 && !submitting

  async function handleCreate() {
    if (!canCreate) return
    setSubmitting(true)
    try {
      await onCreate(
        name.trim(),
        selected.map((u) => u.id),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-20"
      onClick={onClose}
    >
      <div
        className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <h2 className="flex items-center gap-2 font-semibold text-gray-900">
            <Icon name="group_add" className="text-brand" size={22} />
            New group
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <Icon name="close" size={22} />
          </button>
        </div>

        {/* Group name */}
        <div className="px-4 pt-3">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Group name"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white"
          />
        </div>

        {/* Selected chips */}
        {selected.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-3">
            {selected.map((u) => (
              <span
                key={u.id}
                className="flex items-center gap-1 rounded-full bg-indigo-50 py-1 pl-1 pr-2 text-sm text-brand-dark"
              >
                <Avatar username={u.username} color={u.avatar_color} size={22} />
                @{u.username}
                <button onClick={() => toggle(u)} className="hover:text-red-500">
                  <Icon name="close" size={16} />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Search */}
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3">
          <Icon name="search" className="text-gray-400" size={20} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Add members by username…"
            className="w-full bg-transparent py-2.5 text-sm outline-none"
          />
        </div>

        {/* Results */}
        <div className="mt-2 flex-1 overflow-y-auto">
          {loading && (
            <p className="px-4 py-4 text-center text-sm text-gray-400">Searching…</p>
          )}
          {results.map((u) => {
            const checked = selected.some((s) => s.id === u.id)
            return (
              <button
                key={u.id}
                onClick={() => toggle(u)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-gray-50"
              >
                <Avatar username={u.username} color={u.avatar_color} size={38} />
                <span className="flex-1 font-medium text-gray-900">@{u.username}</span>
                <Icon
                  name={checked ? 'check_circle' : 'radio_button_unchecked'}
                  filled={checked}
                  className={checked ? 'text-brand' : 'text-gray-300'}
                  size={22}
                />
              </button>
            )
          })}
        </div>

        {/* Create */}
        <div className="border-t border-gray-100 p-3">
          <button
            onClick={handleCreate}
            disabled={!canCreate}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-2.5 font-semibold text-white transition hover:bg-brand-dark disabled:opacity-50"
          >
            {submitting
              ? 'Creating…'
              : `Create group${selected.length ? ` · ${selected.length}` : ''}`}
          </button>
        </div>
      </div>
    </div>
  )
}
