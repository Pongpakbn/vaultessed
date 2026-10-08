import { createCn } from "cn/config"

// cn can't see the Tailwind theme, so custom scales must be registered or
// text-h1 is mistaken for a color and dropped when merged with text-primary.
// utils.test.ts fails when a token file adds a name missing here.
export const cn = createCn({
  extend: {
    theme: {
      text: [
        "display",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "body-lg",
        "body-md",
        "body-sm",
        "body-xs",
        "label-lg",
        "label-md",
        "label-sm",
        "label-xs",
        "overline",
      ],
      shadow: ["card", "emphasis", "brand"],
    },
  },
})
