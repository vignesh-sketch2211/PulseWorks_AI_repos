import { io } from 'socket.io-client'

const socketUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '') || undefined

let socketInstance = null

export function connectSocket() {
  if (socketInstance) {
    if (!socketInstance.connected) socketInstance.connect()
    return socketInstance
  }

  socketInstance = io(socketUrl, {
    withCredentials: true,
    autoConnect: true,
    transports: ['websocket', 'polling'],
  })

  return socketInstance
}

export function getSocket() {
  return socketInstance
}

export function disconnectSocket() {
  if (!socketInstance) return
  socketInstance.removeAllListeners()
  socketInstance.disconnect()
  socketInstance = null
}

export function sendChatMessage(text) {
  return new Promise((resolve, reject) => {
    if (!socketInstance || !socketInstance.connected) {
      reject(new Error('Live chat is not connected yet.'))
      return
    }

    socketInstance.timeout(5000).emit('chat:send', { text }, (err, response) => {
      if (err) {
        reject(new Error('Timed out waiting for chat server response.'))
        return
      }
      if (!response?.ok) {
        reject(new Error(response?.error || 'Unable to send message.'))
        return
      }
      resolve(response.message)
    })
  })
}
