import type { ComponentProps } from "react"
import { Textarea as WdsTextarea } from "@pongpakbn/ui"

// Adapter over @pongpakbn/ui's Textarea: aria-invalid drives its invalid state.
function Textarea({ "aria-invalid": ariaInvalid, ...props }: ComponentProps<typeof WdsTextarea>) {
  return <WdsTextarea invalid={ariaInvalid === true || ariaInvalid === "true"} {...props} />
}

export { Textarea }
