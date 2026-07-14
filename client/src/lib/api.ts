import type {
  AuthResponse,
  Conversation,
  Message,
  User,
} from '../types'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const TOKEN_KEY = 'bincyclopedia_token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = tokenStore.get()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  }
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(`${API_URL}${path}`, { ...options, headers })

  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = typeof body.detail === 'string' ? body.detail : detail
    } catch {
      /* ignore non-JSON error bodies */
    }
    throw new ApiError(res.status, detail)
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const api = {
  baseUrl: API_URL,

  signup: (email: string, username: string, password: string) =>
    request<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, username, password }),
    }),

  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<User>('/api/auth/me'),

  searchUsers: (q: string) =>
    request<User[]>(`/api/users/search?q=${encodeURIComponent(q)}`),

  conversations: () => request<Conversation[]>('/api/conversations'),

  createDirect: (userId: string) =>
    request<Conversation>('/api/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ user_id: userId }),
    }),

  createGroup: (name: string, memberIds: string[]) =>
    request<Conversation>('/api/conversations/group', {
      method: 'POST',
      body: JSON.stringify({ name, member_ids: memberIds }),
    }),

  conversationMessages: (conversationId: string, before?: string) => {
    const qs = before ? `?before=${encodeURIComponent(before)}` : ''
    return request<Message[]>(`/api/conversations/${conversationId}/messages${qs}`)
  },
}

export { ApiError }
