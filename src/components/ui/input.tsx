import type { ComponentProps } from "react"
import { Input as WdsInput } from "@pongpakbn/ui"

// Adapter over @pongpakbn/ui's Input: aria-invalid drives its invalid state.
function Input({ "aria-invalid": ariaInvalid, ...props }: ComponentProps<typeof WdsInput>) {
  return <WdsInput invalid={ariaInvalid === true || ariaInvalid === "true"} {...props} />
}

export { Input }
