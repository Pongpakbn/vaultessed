import {
  Card as WdsCard,
  CardContent as WdsCardContent,
  CardDescription as WdsCardDescription,
  CardFooter as WdsCardFooter,
  CardHeader as WdsCardHeader,
  CardTitle as WdsCardTitle,
} from "@pongpakbn/ui"
import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * Adapters over the design system's Card. The surface (border, background,
 * radius) comes from `@pongpakbn/ui`; the app keeps its own spacing contract
 * (`--card-spacing`, section padding, header action slot) so existing screens
 * lay out the same way.
 */
function Card({ className, ...props }: React.ComponentProps<typeof WdsCard>) {
  return (
    <WdsCard
      variant="outlined"
      padding="none"
      className={cn(
        "gap-(--card-spacing) overflow-hidden py-(--card-spacing) text-sm [--card-spacing:--spacing(5)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 *:[img:first-child]:rounded-t-container-md *:[img:last-child]:rounded-b-container-md",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<typeof WdsCardHeader>) {
  return (
    <WdsCardHeader
      className={cn(
        "@container/card-header grid auto-rows-min items-start gap-1 px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<typeof WdsCardTitle>) {
  return <WdsCardTitle className={className} {...props} />
}

function CardDescription({ className, ...props }: React.ComponentProps<typeof WdsCardDescription>) {
  return <WdsCardDescription className={className} {...props} />
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<typeof WdsCardContent>) {
  return <WdsCardContent className={cn("block px-(--card-spacing)", className)} {...props} />
}

function CardFooter({ className, ...props }: React.ComponentProps<typeof WdsCardFooter>) {
  return (
    <WdsCardFooter
      className={cn(
        "flex items-center justify-start rounded-b-container-md bg-background-subtle/50 p-(--card-spacing)",
        className
      )}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
