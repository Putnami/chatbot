# Migration plan of apps/chatbot

Counterparts in apps/web.

## No counterpart

- next.config images: `apps/chatbot/next.config.ts`
- next.config reactCompiler: `apps/chatbot/next.config.ts`
- a catch-all route handler: `apps/chatbot/app/(auth)/api/auth/[...nextauth]/route.ts`

## next.config

- `assetPrefix` of `apps/chatbot/next.config.ts`: dropped with the base path: services.md#nextconfig-keys
- `basePath` of `apps/chatbot/next.config.ts`: dropped with the base path: services.md#nextconfig-keys
- `redirects` of `apps/chatbot/next.config.ts`: a middleware that answers the redirect: services.md#nextconfig-keys
- `env` of `apps/chatbot/next.config.ts`: declare NEXT_PUBLIC_BASE_PATH under putnami.react.public in conf/.env.yaml: mapping.md#client-processenv-and-base-path

## Entries, in the order to port them

A route handler or a page moves: it leaves the Next.js app, with the files beside it that nothing left in the app imports. Every other entry is copied, since the routes left on Next.js still use it, and its Next.js copy is deleted in the Finish step. Ported: its counterpart exists, or `putnami next plan --ported` recorded it as ported by hand.

| Kind | File | URL | Putnami | Rule | Ported |
|---|---|---|---|---|---|
| shared | `apps/chatbot/app/(chat)/api/chat/schema.ts` |  | `apps/web/src/api/chat/schema.ts` | mapping.md | no |
| shared | `apps/chatbot/artifacts/code/client.tsx` |  | `apps/web/src/artifacts/code/client.tsx` | mapping.md | no |
| shared | `apps/chatbot/artifacts/code/server.ts` |  | `apps/web/src/artifacts/code/server.ts` | mapping.md | no |
| shared | `apps/chatbot/artifacts/image/client.tsx` |  | `apps/web/src/artifacts/image/client.tsx` | mapping.md | no |
| shared | `apps/chatbot/artifacts/sheet/client.tsx` |  | `apps/web/src/artifacts/sheet/client.tsx` | mapping.md | no |
| shared | `apps/chatbot/artifacts/sheet/server.ts` |  | `apps/web/src/artifacts/sheet/server.ts` | mapping.md | no |
| shared | `apps/chatbot/artifacts/text/client.tsx` |  | `apps/web/src/artifacts/text/client.tsx` | mapping.md | no |
| shared | `apps/chatbot/artifacts/text/server.ts` |  | `apps/web/src/artifacts/text/server.ts` | mapping.md | no |
| shared | `apps/chatbot/components/ai-elements/code-block.tsx` |  | `apps/web/src/components/ai-elements/code-block.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ai-elements/message.tsx` |  | `apps/web/src/components/ai-elements/message.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ai-elements/model-selector.tsx` |  | `apps/web/src/components/ai-elements/model-selector.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ai-elements/prompt-input.tsx` |  | `apps/web/src/components/ai-elements/prompt-input.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ai-elements/reasoning.tsx` |  | `apps/web/src/components/ai-elements/reasoning.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ai-elements/shimmer.tsx` |  | `apps/web/src/components/ai-elements/shimmer.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ai-elements/suggestion.tsx` |  | `apps/web/src/components/ai-elements/suggestion.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ai-elements/tool.tsx` |  | `apps/web/src/components/ai-elements/tool.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/artifact-actions.tsx` |  | `apps/web/src/components/chat/artifact-actions.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/artifact-close-button.tsx` |  | `apps/web/src/components/chat/artifact-close-button.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/artifact.tsx` |  | `apps/web/src/components/chat/artifact.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/auth-form.tsx` |  | `apps/web/src/components/chat/auth-form.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/chat-header.tsx` |  | `apps/web/src/components/chat/chat-header.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/code-editor.tsx` |  | `apps/web/src/components/chat/code-editor.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/console.tsx` |  | `apps/web/src/components/chat/console.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/create-artifact.tsx` |  | `apps/web/src/components/chat/create-artifact.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/data-stream-handler.tsx` |  | `apps/web/src/components/chat/data-stream-handler.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/data-stream-provider.tsx` |  | `apps/web/src/components/chat/data-stream-provider.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/diffview.tsx` |  | `apps/web/src/components/chat/diffview.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/document-preview.tsx` |  | `apps/web/src/components/chat/document-preview.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/document-skeleton.tsx` |  | `apps/web/src/components/chat/document-skeleton.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/document.tsx` |  | `apps/web/src/components/chat/document.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/greeting.tsx` |  | `apps/web/src/components/chat/greeting.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/icons.tsx` |  | `apps/web/src/components/chat/icons.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/image-editor.tsx` |  | `apps/web/src/components/chat/image-editor.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/message-actions.tsx` |  | `apps/web/src/components/chat/message-actions.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/message-editor.tsx` |  | `apps/web/src/components/chat/message-editor.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/message-reasoning.tsx` |  | `apps/web/src/components/chat/message-reasoning.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/message.tsx` |  | `apps/web/src/components/chat/message.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/messages.tsx` |  | `apps/web/src/components/chat/messages.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/multimodal-input.tsx` |  | `apps/web/src/components/chat/multimodal-input.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/preview-attachment.tsx` |  | `apps/web/src/components/chat/preview-attachment.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/preview.tsx` |  | `apps/web/src/components/chat/preview.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/sheet-editor.tsx` |  | `apps/web/src/components/chat/sheet-editor.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/shell.tsx` |  | `apps/web/src/components/chat/shell.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/sidebar-history-item.tsx` |  | `apps/web/src/components/chat/sidebar-history-item.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/slash-commands.tsx` |  | `apps/web/src/components/chat/slash-commands.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/submit-button.tsx` |  | `apps/web/src/components/chat/submit-button.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/suggested-actions.tsx` |  | `apps/web/src/components/chat/suggested-actions.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/suggestion.tsx` |  | `apps/web/src/components/chat/suggestion.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/text-editor.tsx` |  | `apps/web/src/components/chat/text-editor.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/toast.tsx` |  | `apps/web/src/components/chat/toast.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/toolbar.tsx` |  | `apps/web/src/components/chat/toolbar.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/version-footer.tsx` |  | `apps/web/src/components/chat/version-footer.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/visibility-selector.tsx` |  | `apps/web/src/components/chat/visibility-selector.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/chat/weather.tsx` |  | `apps/web/src/components/chat/weather.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/theme-provider.tsx` |  | `apps/web/src/components/theme-provider.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/alert-dialog.tsx` |  | `apps/web/src/components/ui/alert-dialog.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/badge.tsx` |  | `apps/web/src/components/ui/badge.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/button-group.tsx` |  | `apps/web/src/components/ui/button-group.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/button.tsx` |  | `apps/web/src/components/ui/button.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/collapsible.tsx` |  | `apps/web/src/components/ui/collapsible.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/command.tsx` |  | `apps/web/src/components/ui/command.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/dialog.tsx` |  | `apps/web/src/components/ui/dialog.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/dropdown-menu.tsx` |  | `apps/web/src/components/ui/dropdown-menu.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/hover-card.tsx` |  | `apps/web/src/components/ui/hover-card.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/input-group.tsx` |  | `apps/web/src/components/ui/input-group.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/input.tsx` |  | `apps/web/src/components/ui/input.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/label.tsx` |  | `apps/web/src/components/ui/label.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/popover.tsx` |  | `apps/web/src/components/ui/popover.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/scroll-area.tsx` |  | `apps/web/src/components/ui/scroll-area.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/select.tsx` |  | `apps/web/src/components/ui/select.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/separator.tsx` |  | `apps/web/src/components/ui/separator.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/sheet.tsx` |  | `apps/web/src/components/ui/sheet.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/sidebar.tsx` |  | `apps/web/src/components/ui/sidebar.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/skeleton.tsx` |  | `apps/web/src/components/ui/skeleton.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/spinner.tsx` |  | `apps/web/src/components/ui/spinner.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/textarea.tsx` |  | `apps/web/src/components/ui/textarea.tsx` | mapping.md | no |
| shared | `apps/chatbot/components/ui/tooltip.tsx` |  | `apps/web/src/components/ui/tooltip.tsx` | mapping.md | no |
| shared | `apps/chatbot/hooks/use-active-chat.tsx` |  | `apps/web/src/hooks/use-active-chat.tsx` | mapping.md | no |
| shared | `apps/chatbot/hooks/use-artifact.ts` |  | `apps/web/src/hooks/use-artifact.ts` | mapping.md | no |
| shared | `apps/chatbot/hooks/use-auto-resume.ts` |  | `apps/web/src/hooks/use-auto-resume.ts` | mapping.md | no |
| shared | `apps/chatbot/hooks/use-chat-visibility.ts` |  | `apps/web/src/hooks/use-chat-visibility.ts` | mapping.md | no |
| shared | `apps/chatbot/hooks/use-messages.tsx` |  | `apps/web/src/hooks/use-messages.tsx` | mapping.md | no |
| shared | `apps/chatbot/hooks/use-mobile.ts` |  | `apps/web/src/hooks/use-mobile.ts` | mapping.md | no |
| shared | `apps/chatbot/hooks/use-scroll-to-bottom.tsx` |  | `apps/web/src/hooks/use-scroll-to-bottom.tsx` | mapping.md | no |
| shared | `apps/chatbot/lib/ai/entitlements.ts` |  | `apps/web/src/lib/ai/entitlements.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/ai/generate-title.ts` |  | `apps/web/src/lib/ai/generate-title.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/ai/models.mock.ts` |  | `apps/web/src/lib/ai/models.mock.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/ai/models.ts` |  | `apps/web/src/lib/ai/models.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/ai/prompts.ts` |  | `apps/web/src/lib/ai/prompts.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/ai/providers.ts` |  | `apps/web/src/lib/ai/providers.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/ai/tools/get-weather.ts` |  | `apps/web/src/lib/ai/tools/get-weather.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/constants.ts` |  | `apps/web/src/lib/constants.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/db/queries.ts` |  | `apps/web/src/lib/db/queries.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/db/schema.ts` |  | `apps/web/src/lib/db/schema.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/db/utils.ts` |  | `apps/web/src/lib/db/utils.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/editor/config.ts` |  | `apps/web/src/lib/editor/config.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/editor/diff.js` |  | `apps/web/src/lib/editor/diff.js` | mapping.md | no |
| shared | `apps/chatbot/lib/editor/functions.tsx` |  | `apps/web/src/lib/editor/functions.tsx` | mapping.md | no |
| shared | `apps/chatbot/lib/editor/suggestions.tsx` |  | `apps/web/src/lib/editor/suggestions.tsx` | mapping.md | no |
| shared | `apps/chatbot/lib/errors.ts` |  | `apps/web/src/lib/errors.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/ratelimit.ts` |  | `apps/web/src/lib/ratelimit.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/types.ts` |  | `apps/web/src/lib/types.ts` | mapping.md | no |
| shared | `apps/chatbot/lib/utils.ts` |  | `apps/web/src/lib/utils.ts` | mapping.md | no |
| auth | `apps/chatbot/app/(auth)/auth.config.ts` |  | `apps/web/src/app/(auth)/auth.config.ts` | auth.md | no |
| auth | `apps/chatbot/app/(auth)/auth.ts` |  | `apps/web/src/app/(auth)/auth.ts` | auth.md | no |
| auth | `apps/chatbot/components/chat/app-sidebar.tsx` |  | `apps/web/src/components/chat/app-sidebar.tsx` | auth.md | no |
| auth | `apps/chatbot/components/chat/sidebar-history.tsx` |  | `apps/web/src/components/chat/sidebar-history.tsx` | auth.md | no |
| auth | `apps/chatbot/components/chat/sidebar-user-nav.tsx` |  | `apps/web/src/components/chat/sidebar-user-nav.tsx` | auth.md | no |
| auth | `apps/chatbot/lib/ai/tools/create-document.ts` |  | `apps/web/src/lib/ai/tools/create-document.ts` | auth.md | no |
| auth | `apps/chatbot/lib/ai/tools/edit-document.ts` |  | `apps/web/src/lib/ai/tools/edit-document.ts` | auth.md | no |
| auth | `apps/chatbot/lib/ai/tools/request-suggestions.ts` |  | `apps/web/src/lib/ai/tools/request-suggestions.ts` | auth.md | no |
| auth | `apps/chatbot/lib/ai/tools/update-document.ts` |  | `apps/web/src/lib/ai/tools/update-document.ts` | auth.md | no |
| auth | `apps/chatbot/lib/artifacts/server.ts` |  | `apps/web/src/lib/artifacts/server.ts` | auth.md | no |
| middleware | `apps/chatbot/proxy.ts` |  | `apps/web/src/lib/proxy.ts` | middleware.md | no |
| route | `apps/chatbot/app/(auth)/api/auth/[...nextauth]/route.ts` | /api/auth/*nextauth (GET, POST) | `apps/web/src/api/auth/[...nextauth]/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(auth)/api/auth/guest/route.ts` | /api/auth/guest (GET) | `apps/web/src/api/auth/guest/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(chat)/api/chat/[id]/stream/route.ts` | /api/chat/:id/stream (GET) | `apps/web/src/api/chat/[id]/stream/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(chat)/api/chat/route.ts` | /api/chat (POST, DELETE) | `apps/web/src/api/chat/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(chat)/api/document/route.ts` | /api/document (GET, POST, DELETE) | `apps/web/src/api/document/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(chat)/api/files/upload/route.ts` | /api/files/upload (POST) | `apps/web/src/api/files/upload/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(chat)/api/history/route.ts` | /api/history (GET, DELETE) | `apps/web/src/api/history/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(chat)/api/messages/route.ts` | /api/messages (GET) | `apps/web/src/api/messages/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(chat)/api/models/route.ts` | /api/models (GET) | `apps/web/src/api/models/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(chat)/api/suggestions/route.ts` | /api/suggestions (GET) | `apps/web/src/api/suggestions/route.ts` | mapping.md#route-handlers | no |
| route | `apps/chatbot/app/(chat)/api/vote/route.ts` | /api/vote (GET, PATCH) | `apps/web/src/api/vote/route.ts` | mapping.md#route-handlers | no |
| action | `apps/chatbot/app/(auth)/actions.ts` |  | `apps/web/src/app/(auth)/actions.ts` | mapping.md#server-actions | no |
| action | `apps/chatbot/app/(chat)/actions.ts` |  | `apps/web/src/app/(chat)/actions.ts` | mapping.md#server-actions | no |
| action | `apps/chatbot/artifacts/actions.ts` |  | `apps/web/src/artifacts/actions.ts` | mapping.md#server-actions | no |
| layout | `apps/chatbot/app/(auth)/layout.tsx` | / | `apps/web/src/app/(auth)/layout.tsx` | pages.md#layouts | no |
| layout | `apps/chatbot/app/(chat)/layout.tsx` | / | `apps/web/src/app/(chat)/layout.tsx` | pages.md#layouts | no |
| layout | `apps/chatbot/app/layout.tsx` | / | `apps/web/src/app/layout.tsx` | pages.md#layouts | no |
| page | `apps/chatbot/app/(auth)/login/page.tsx` | /login | `apps/web/src/app/(auth)/login/page.tsx` | pages.md#pages | no |
| page | `apps/chatbot/app/(auth)/register/page.tsx` | /register | `apps/web/src/app/(auth)/register/page.tsx` | pages.md#pages | no |
| page | `apps/chatbot/app/(chat)/chat/[id]/page.tsx` | /chat/:id | `apps/web/src/app/(chat)/chat/[id]/page.tsx` | pages.md#pages | no |
| page | `apps/chatbot/app/(chat)/page.tsx` | / | `apps/web/src/app/(chat)/page.tsx` | pages.md#pages | no |

## Guided steps

- `apps/chatbot/components/chat/artifact.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path
- `apps/chatbot/components/chat/auth-form.tsx`: imports next/form: mapping.md#nextnavigation-nextlink-and-friends
- `apps/chatbot/components/chat/chat-header.tsx`: imports next/link: mapping.md#nextnavigation-nextlink-and-friends
- `apps/chatbot/components/chat/document-preview.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; reads process.env in client code: mapping.md#client-processenv-and-base-path
- `apps/chatbot/components/chat/message-actions.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path
- `apps/chatbot/components/chat/multimodal-input.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; imports next/navigation: mapping.md#nextnavigation-nextlink-and-friends; reads process.env in client code: mapping.md#client-processenv-and-base-path
- `apps/chatbot/components/chat/preview-attachment.tsx`: imports next/image: mapping.md#nextnavigation-nextlink-and-friends
- `apps/chatbot/components/chat/preview.tsx`: imports next/navigation: mapping.md#nextnavigation-nextlink-and-friends
- `apps/chatbot/components/chat/shell.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; reads process.env in client code: mapping.md#client-processenv-and-base-path
- `apps/chatbot/components/chat/sidebar-history-item.tsx`: imports next/link: mapping.md#nextnavigation-nextlink-and-friends
- `apps/chatbot/components/chat/suggested-actions.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; reads process.env in client code: mapping.md#client-processenv-and-base-path
- `apps/chatbot/components/chat/version-footer.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; reads process.env in client code: mapping.md#client-processenv-and-base-path
- `apps/chatbot/hooks/use-active-chat.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; imports next/navigation: mapping.md#nextnavigation-nextlink-and-friends; reads process.env in client code: mapping.md#client-processenv-and-base-path
- `apps/chatbot/hooks/use-chat-visibility.ts`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; reads process.env in client code: mapping.md#client-processenv-and-base-path
- `apps/chatbot/lib/ai/generate-title.ts`: imports server-only: services.md
- `apps/chatbot/lib/ai/models.ts`: fetch with next options: mapping.md#fetch-cache
- `apps/chatbot/lib/ai/prompts.ts`: imports @vercel/functions: services.md
- `apps/chatbot/lib/db/queries.ts`: imports server-only: services.md
- `apps/chatbot/app/(auth)/auth.config.ts`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; imports next-auth: auth.md
- `apps/chatbot/app/(auth)/auth.ts`: imports next-auth: auth.md; imports next-auth/jwt: auth.md; imports next-auth/providers/credentials: auth.md
- `apps/chatbot/components/chat/app-sidebar.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; imports next/link: mapping.md#nextnavigation-nextlink-and-friends; imports next/navigation: mapping.md#nextnavigation-nextlink-and-friends; imports next-auth: auth.md
- `apps/chatbot/components/chat/sidebar-history.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; imports next/navigation: mapping.md#nextnavigation-nextlink-and-friends; imports next-auth: auth.md
- `apps/chatbot/components/chat/sidebar-user-nav.tsx`: imports next/navigation: mapping.md#nextnavigation-nextlink-and-friends; imports next-auth: auth.md; imports next-auth/react: auth.md
- `apps/chatbot/lib/ai/tools/create-document.ts`: imports next-auth: auth.md
- `apps/chatbot/lib/ai/tools/edit-document.ts`: imports next-auth: auth.md
- `apps/chatbot/lib/ai/tools/request-suggestions.ts`: imports next-auth: auth.md
- `apps/chatbot/lib/ai/tools/update-document.ts`: imports next-auth: auth.md
- `apps/chatbot/lib/artifacts/server.ts`: imports next-auth: auth.md
- `apps/chatbot/proxy.ts`: a middleware: make it an http() middleware that main.ts registers: middleware.md; reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; imports next/server: middleware.md; imports next-auth/jwt: auth.md
- `apps/chatbot/app/(auth)/api/auth/guest/route.ts`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; imports next/server: mapping.md#route-handlers; imports next-auth/jwt: auth.md
- `apps/chatbot/app/(chat)/api/chat/route.ts`: imports @vercel/functions: services.md; imports next/server: mapping.md#route-handlers
- `apps/chatbot/app/(chat)/api/files/upload/route.ts`: imports @vercel/blob: services.md; imports next/server: mapping.md#route-handlers
- `apps/chatbot/app/(chat)/api/history/route.ts`: imports next/server: mapping.md#route-handlers
- `apps/chatbot/app/(chat)/actions.ts`: imports next/headers: pages.md
- `apps/chatbot/app/(auth)/layout.tsx`: imports next/link: mapping.md#nextnavigation-nextlink-and-friends; a layout: wrap its default export in layout().render() with <Outlet /> in place of children, its server reads in layout.loader.ts: pages.md#layouts
- `apps/chatbot/app/(chat)/layout.tsx`: imports next/headers: pages.md; imports next/script: mapping.md#nextnavigation-nextlink-and-friends; a layout: wrap its default export in layout().render() with <Outlet /> in place of children, its server reads in layout.loader.ts: pages.md#layouts
- `apps/chatbot/app/layout.tsx`: reads process.env.NEXT_PUBLIC_BASE_PATH, which Next.js inlined: declare it under putnami.react.public: mapping.md#client-processenv-and-base-path; imports next/font/google: services.md; imports next-auth/react: auth.md; a layout: wrap its default export in layout().render() with <Outlet /> in place of children, its server reads in layout.loader.ts: pages.md#layouts; exports metadata: render <Title> and <Meta> of @putnami/web: pages.md#layouts
- `apps/chatbot/app/(auth)/login/page.tsx`: imports next/link: mapping.md#nextnavigation-nextlink-and-friends; imports next/navigation: mapping.md#nextnavigation-nextlink-and-friends; imports next-auth/react: auth.md
- `apps/chatbot/app/(auth)/register/page.tsx`: imports next/link: mapping.md#nextnavigation-nextlink-and-friends; imports next/navigation: mapping.md#nextnavigation-nextlink-and-friends; imports next-auth/react: auth.md

## Files no entry reaches

No route, page or entry imports them, and migrate carries none: port each, or drop it on purpose.

### public: move the folder to the project and serve it with staticFiles(), never link it: services.md#files-no-route-reaches

- `apps/chatbot/public/`: 3 file(s)

### metadata: a file of public/ and a <Meta> in the layout: pages.md#layouts

- `apps/chatbot/app/(chat)/opengraph-image.png`
- `apps/chatbot/app/(chat)/twitter-image.png`
- `apps/chatbot/app/favicon.ico`

### framework: a file Next.js runs itself, or a middleware a build copies in place: services.md#files-no-route-reaches

- `apps/chatbot/instrumentation-client.ts`
- `apps/chatbot/instrumentation.ts`

### database: migrations and their config: services.md#build-time-database-migrations

- `apps/chatbot/drizzle.config.ts`
- `apps/chatbot/lib/db/migrations/0000_initial.sql`
- `apps/chatbot/lib/db/migrations/meta/_journal.json`

### test: a test: move it with what it tests, or with the oracle: oracle.md

- `apps/chatbot/lib/ai/models.test.ts`

### config: a config or build file: port its setting or drop it: tooling.md

- `apps/chatbot/biome.jsonc`
- `apps/chatbot/components.json`
- `apps/chatbot/postcss.config.mjs`
- `apps/chatbot/vercel-template.json`
- `apps/chatbot/vercel.json`

### source: code no entry imports: port it with what uses it, or drop it: services.md#files-no-route-reaches

- `apps/chatbot/components/ai-elements/conversation.tsx`
- `apps/chatbot/components/chat/artifact-messages.tsx`
- `apps/chatbot/components/chat/sidebar-toggle.tsx`
- `apps/chatbot/components/chat/sign-out-form.tsx`
- `apps/chatbot/lib/db/migrate.ts`
- `apps/chatbot/lib/editor/react-renderer.tsx`
