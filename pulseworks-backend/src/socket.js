import { Server } from 'socket.io'
import { parseCookie } from 'cookie'
import ChatMessage from './models/chat-message.js'
import { corsOrigin } from './config/cors.js'
import { verifyUserToken } from './middleware/auth.js'

const WORKSPACE_ROOM = 'workspace'

function sanitizeChatText(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
}

export function attachSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: corsOrigin,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  })

  io.use(async (socket, next) => {
    try {
      const parsedCookies = socket.handshake.headers.cookie
        ? parseCookie(socket.handshake.headers.cookie)
        : {}
      const token = parsedCookies.access_token || socket.handshake.auth?.token
      socket.user = await verifyUserToken(token)
      return next()
    } catch (error) {
      return next(new Error(error.message || 'Authentication required'))
    }
  })

  io.on('connection', (socket) => {
    socket.join(WORKSPACE_ROOM)

    socket.on('chat:send', async (payload, ack) => {
      try {
        const text = sanitizeChatText(payload?.text)
        if (!text) {
          ack?.({ ok: false, error: 'Message cannot be empty.' })
          return
        }
        if (text.length > 1000) {
          ack?.({ ok: false, error: 'Message must be 1,000 characters or fewer.' })
          return
        }

        const created = await ChatMessage.create({
          senderId: socket.user.sub,
          senderName: socket.user.name,
          text,
        })
        const message = created.toJSON()

        io.to(WORKSPACE_ROOM).emit('chat:message', message)
        ack?.({ ok: true, message })
      } catch (error) {
        ack?.({ ok: false, error: error.message || 'Unable to send message.' })
      }
    })
  })

  return io
}
