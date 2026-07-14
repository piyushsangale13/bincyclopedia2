interface IconProps {
  name: string
  className?: string
  filled?: boolean
  size?: number
}

/** Renders a Google Material Symbol (loaded via the font in index.html). */
export function Icon({ name, className = '', filled = false, size }: IconProps) {
  return (
    <span
      className={`material-symbols-rounded ${className}`}
      style={{
        fontVariationSettings: filled ? "'FILL' 1" : "'FILL' 0",
        fontSize: size ? `${size}px` : undefined,
      }}
      aria-hidden="true"
    >
      {name}
    </span>
  )
}
