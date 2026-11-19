import type { ComponentProps } from "react"
import { Badge as WdsBadge } from "@pongpakbn/ui"

// Adapter over @pongpakbn/ui's Badge. default -> solid brand, destructive -> danger,
// the rest (secondary, outline, ghost, link) -> subtle neutral.
type Variant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "link"

const TONE = {
  default: { tone: "brand", emphasis: "solid" },
  secondary: { tone: "neutral", emphasis: "subtle" },
  destructive: { tone: "danger", emphasis: "subtle" },
  outline: { tone: "neutral", emphasis: "subtle" },
  ghost: { tone: "neutral", emphasis: "subtle" },
  link: { tone: "neutral", emphasis: "subtle" },
} as const

function Badge({
  variant = "default",
  ...props
}: Omit<ComponentProps<typeof WdsBadge>, "tone" | "emphasis"> & { variant?: Variant }) {
  return <WdsBadge {...TONE[variant]} {...props} />
}

export { Badge }
