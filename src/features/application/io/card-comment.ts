import { trello } from "#shared/trello/trello-client.ts";


// Trello caps a comment at ~16k chars; stay safely under it.
const COMMENT_CHARS = 15000;

export async function postCardComment(cardId: string, text: string): Promise<void> {
  await trello(`/cards/${cardId}/actions/comments`, "POST", { text: text.slice(0, COMMENT_CHARS) });
}
