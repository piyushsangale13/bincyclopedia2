import type { ServerEvent } from '../types'
import { api } from './api'

type Listener = (event: ServerEvent) => void
type StatusListener = (connected: boolean) => void

/**
 * Thin wrapper around the browser WebSocket API with auto-reconnect.
 * The JWT is passed as a query param because browsers can't set headers on WS.
 */
export class ChatSocket {
  private ws: WebSocket | null = null
  private token: string
  private listeners = new Set<Listener>()
  private statusListeners = new Set<StatusListener>()
  private reconnectDelay = 1000
  private closedByUser = false

  constructor(token: string) {
    this.token = token
  }

  private get url(): string {
    const base = api.baseUrl.replace(/^http/, 'ws')
    return `${base}/ws?token=${encodeURIComponent(this.token)}`
  }

  connect() {
    this.closedByUser = false
    this.ws = new WebSocket(this.url)

    this.ws.onopen = () => {
      this.reconnectDelay = 1000
      this.statusListeners.forEach((l) => l(true))
    }

    this.ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as ServerEvent
        this.listeners.forEach((l) => l(data))
      } catch {
        /* ignore malformed frames */
      }
    }

    this.ws.onclose = () => {
      this.statusListeners.forEach((l) => l(false))
      if (!this.closedByUser) {
        setTimeout(() => this.connect(), this.reconnectDelay)
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, 15000)
      }
    }

    this.ws.onerror = () => this.ws?.close()
  }

  private send(payload: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload))
    }
  }

  sendMessage(
    conversationId: string,
    text: string,
    clientId?: string,
    replyToId?: string,
  ) {
    this.send({ type: 'message', conversationId, text, clientId, replyToId })
  }

  sendTyping(conversationId: string, isTyping: boolean) {
    this.send({ type: 'typing', conversationId, isTyping })
  }

  sendDelivered(conversationId: string) {
    this.send({ type: 'delivered', conversationId })
  }

  sendRead(conversationId: string) {
    this.send({ type: 'read', conversationId })
  }

  sendLike(conversationId: string, messageId: string) {
    this.send({ type: 'like', conversationId, messageId })
  }

  onEvent(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  close() {
    this.closedByUser = true
    this.ws?.close()
    this.ws = null
  }
}
