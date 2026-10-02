This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the project by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize Geist, a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at these resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome.

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=default-template&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more information.

## LINE Messaging API intake

`POST /api/line/webhook` is the LINE Official Account entry point
(LINE → webhook → finance adapter → Supabase → dashboard). The
Discord bot keeps working unchanged; both channels share the same
cores (`src/lib/data/*`, `src/lib/ocr/receipt-ocr.ts`).

Setup:

1. Run `supabase/migrations/009_add_line_integration.sql` in the
   Supabase SQL Editor (adds `profiles.line_user_id` and the
   `line_text` / `line_receipt` expense sources).
2. Copy the LINE + OCR + service-role variables from
   `.env.example` into `.env.local` and fill them in. The channel
   secret/access token and the Supabase service-role key are
   server-side only — never `NEXT_PUBLIC_`.
3. Create the bot on [manager.line.biz](https://manager.line.biz)
   (a LINE Official Account) and enable its Messaging API — since
   2024-09-04 channels can NOT be created from the Developers
   Console. The account then appears as a channel on
   [developers.line.biz](https://developers.line.biz): set the
   webhook URL to `<NEXT_PUBLIC_APP_URL>/api/line/webhook`, enable
   "Use webhook", and disable auto-reply messages.
4. Link accounts by setting `profiles.line_user_id` to the LINE user
   id (`U...`, from the webhook's `source.userId` or the LINE
   console) — a dashboard-side linking UI (LINE Login) is planned.

Supported messages: `/expense 120 อาหาร ร้านกาแฟ`, `อาหาร 120`,
receipt images (OCR → pending expense → quick-reply
ยืนยัน/แก้ไข/ยกเลิก), and `/edit <id> <ยอด> <หมวด> [ร้าน]`.
Unlinked users get a reply pointing them at the dashboard.
