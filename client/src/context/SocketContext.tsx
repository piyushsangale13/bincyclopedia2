import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { tokenStore } from '../lib/api'
import { ChatSocket } from '../lib/socket'
import { useAuth } from './AuthContext'

interface SocketContextValue {
  socket: ChatSocket | null
  connected: boolean
  onlineUsers: Set<string>
}

const SocketContext = createContext<SocketContextValue | null>(null)

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [socket, setSocket] = useState<ChatSocket | null>(null)
  const [connected, setConnected] = useState(false)
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set())

  useEffect(() => {
    const token = tokenStore.get()
    if (!user || !token) {
      setSocket(null)
      setConnected(false)
      setOnlineUsers(new Set())
      return
    }

    const chatSocket = new ChatSocket(token)

    const offStatus = chatSocket.onStatus(setConnected)
    const offEvent = chatSocket.onEvent((e) => {
      // Presence is global state, so the provider owns it.
      if (e.type === 'presence:init') {
        setOnlineUsers(new Set(e.online))
      } else if (e.type === 'presence') {
        setOnlineUsers((prev) => {
          const next = new Set(prev)
          if (e.online) next.add(e.userId)
          else next.delete(e.userId)
          return next
        })
      }
    })

    chatSocket.connect()
    setSocket(chatSocket)

    return () => {
      offStatus()
      offEvent()
      chatSocket.close()
      setSocket(null)
    }
  }, [user])

  const value = useMemo<SocketContextValue>(
    () => ({ socket, connected, onlineUsers }),
    [socket, connected, onlineUsers],
  )

  return (
    <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSocket() {
  const ctx = useContext(SocketContext)
  if (!ctx) throw new Error('useSocket must be used within SocketProvider')
  return ctx
}
