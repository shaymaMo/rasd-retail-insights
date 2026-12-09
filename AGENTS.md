<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## RASD architecture
- All figures come from `src/lib/rasd/*` (pure arithmetic, no AI); AI in `src/lib/ai.server.ts` only words pre-computed candidates and answers from the JSON context. Why: answers must stay tied to real uploaded data.
- A figure the files cannot support is `null` and rendered as "غير متاح" with its reason, never 0. Why: zero would read as a real value.
- Session state lives only in `RasdProvider` (`src/lib/rasd/store.tsx`), no persistence. Why: user chose current-session-only data.
- Screens must work without AI: recommendations fall back to `fallbackText`. Why: AI failures must not hide computed evidence.

## Fonts
- Font files load via `@font-face` in `src/styles.css` from the jsDelivr mirror of `shaymaMo/rasad_fonts`; no Google Fonts link. Why: the user's repository is the official font source.
- Thmanyah Sans is applied only through the `rasd-logo` utility (with `ss01`); everything else uses `--font-sans`. Why: the user restricted it to the logo wordmark.
