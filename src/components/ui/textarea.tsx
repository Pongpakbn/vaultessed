import type { ComponentProps } from "react"
import { Textarea as WdsTextarea } from "@/ds/ui"

// Adapter over @/ds/ui's Textarea: aria-invalid drives its invalid state.
function Textarea({ "aria-invalid": ariaInvalid, ...props }: ComponentProps<typeof WdsTextarea>) {
  return <WdsTextarea invalid={ariaInvalid === true || ariaInvalid === "true"} {...props} />
}

export { Textarea }
