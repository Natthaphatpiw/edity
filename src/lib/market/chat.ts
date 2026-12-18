import type { OrderMessage, PageInfo } from "@/lib/api/types";

/** how many messages an order room opens with, and reads at a time going back */
export const CHAT_PAGE = 40;

/** the messages on screen, oldest first; `older` leads to the ones before them, null when they start at the first one */
export interface Chat {
  messages: OrderMessage[];
  older: string | null;
  total: number;
}

/** the room answered again with its newest messages: what was read further back stays above them */
export function withNewest(chat: Chat | null, newest: OrderMessage[], page?: PageInfo): Chat {
  // a server from before pages sends every message and no page
  const now: Chat = { messages: newest, older: page?.nextCursor ?? null, total: page?.total ?? newest.length };
  if (!chat || !newest.length) return now;
  const at = chat.messages.findIndex((m) => m.id === newest[0].id);
  // so many new ones that they do not reach the old ones: start again, or there would be a hole
  return at < 0 ? now : { ...now, messages: [...chat.messages.slice(0, at), ...newest], older: at > 0 ? chat.older : now.older };
}

/** one page further back */
export function withOlder(chat: Chat, page: PageInfo & { items: OrderMessage[] }): Chat {
  const have = new Set(chat.messages.map((m) => m.id));
  return { messages: [...page.items.filter((m) => !have.has(m.id)), ...chat.messages], older: page.nextCursor, total: page.total };
}
