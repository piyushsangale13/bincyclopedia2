import { Icon } from './Icon'

interface AvatarProps {
  username: string
  color: string
  size?: number
  online?: boolean
  icon?: string
}

export function Avatar({ username, color, size = 44, online, icon }: AvatarProps) {
  const initial = username.charAt(0).toUpperCase()
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div
        className="flex h-full w-full items-center justify-center rounded-full font-semibold text-white"
        style={{ backgroundColor: color, fontSize: size * 0.42 }}
      >
        {icon ? <Icon name={icon} filled size={size * 0.55} /> : initial}
      </div>
      {online !== undefined && (
        <span
          className={`absolute bottom-0 right-0 block rounded-full border-2 border-white ${
            online ? 'bg-green-500' : 'bg-gray-300'
          }`}
          style={{ width: size * 0.28, height: size * 0.28 }}
        />
      )}
    </div>
  )
}
