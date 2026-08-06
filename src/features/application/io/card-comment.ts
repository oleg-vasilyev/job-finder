import { asRecord, asWritten } from "#shared/parsing/parsed-values.ts";
import { TrelloAction } from "#shared/trello/board-columns.ts";
import { trello } from "#shared/trello/trello-client.ts";


const COMMENT_CHARS = 15000;

interface CardComment {
  id: string;
  text: string;
}

const commentsOn = async (cardId: string): Promise<CardComment[]> => {
  const actions = await trello(`/cards/${cardId}/actions`);

  return (Array.isArray(actions) ? actions : [])
    .map(asRecord)
    .filter((action) => asWritten(action["type"]) === TrelloAction.CommentCard)
    .map((action) => ({
      id: asWritten(action["id"]),
      text: asWritten(asRecord(action["data"])["text"]),
    }));
};

export async function postCardComment(cardId: string, text: string): Promise<void> {
  await trello(`/cards/${cardId}/actions/comments`, "POST", { text: text.slice(0, COMMENT_CHARS) });
}

export async function cardCarriesComment(cardId: string, prefix: string): Promise<boolean> {
  return (await commentsOn(cardId)).some((comment) => comment.text.startsWith(prefix));
}

export async function deleteCardComments(cardId: string, prefix: string): Promise<void> {
  for (const comment of await commentsOn(cardId)) {
    if (comment.text.startsWith(prefix)) {
      await trello(`/actions/${comment.id}`, "DELETE");
    }
  }
}
