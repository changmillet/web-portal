import type messages from "./messages/en.json";

export type PortalMessages = typeof messages;

/**
 * Exact top-level i18n namespaces consumed by client components inside `PortalLocaleLayout`.
 * Keep this list aligned with `useTranslations(...)` calls rendered by production routes.
 */
export const clientMessageNamespaces = [
  "Common",
  "Detail",
  "Navigation",
  "SavedDatasets",
  "Search",
] as const;

export type ClientMessageNamespace = (typeof clientMessageNamespaces)[number];
export type ClientPortalMessages = Pick<PortalMessages, ClientMessageNamespace>;

export function pickClientMessages(allMessages: PortalMessages): ClientPortalMessages {
  return {
    Common: allMessages.Common,
    Detail: allMessages.Detail,
    Navigation: allMessages.Navigation,
    SavedDatasets: allMessages.SavedDatasets,
    Search: allMessages.Search,
  };
}
