import { createCn } from "cn/config"

// cn can't see the Tailwind theme, so custom scales must be registered or
// text-heading-xl is mistaken for a color and dropped when merged with text-text-brand.
// utils.test.ts fails when the design system adds a name missing here.
export const cn = createCn({
  extend: {
    theme: {
      text: [
        "display-lg",
        "display-md",
        "heading-xl",
        "heading-lg",
        "heading-md",
        "heading-sm",
        "body-lg",
        "body-md",
        "body-sm",
        "label-lg",
        "label-md",
        "label-sm",
        "caption",
        "code",
      ],
      shadow: ["raised", "overlay", "modal"],
    },
  },
})
