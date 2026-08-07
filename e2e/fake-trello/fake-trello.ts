import { isUploadedFile, type UploadedFile } from "./uploaded-file.ts";

// A board that records. It holds lists, cards, comments and attachments, moves a
// card when the bot asks, and answers where things are. It knows nothing about
// jobs — the moment it does, a scenario is asserting against a second
// implementation.

const COLUMN_NAMES = [
  "Inbox",
  "Review",
  "Ready to approve",
  "Applied",
  "Interview",
  "Offer",
  "Rejected / Archived",
];

const FIRST_CARD = 1;

const FIRST_ACTION = 1;

const FIRST_ATTACHMENT = 1;

// How many path segments each shape has: /cards is the collection, /cards/<id> is
// one card. Named because `parts.length === 2` reads as arithmetic, not as a route.
const THE_COLLECTION = 1;

const ONE_CARD = 2;

const ONE_ATTACHMENT = 4;

export interface TrelloCard {
  readonly id: string;
  name: string;
  idList: string;
  readonly shortUrl: string;
}

interface CardAction {
  readonly id: string;
  readonly cardId: string;
  readonly type: string;
  readonly text: string;
}

export interface CardAttachment extends UploadedFile {
  readonly id: string;
  readonly cardId: string;
}

export interface BoardColumn {
  readonly column: string;
  readonly cards: readonly { readonly id: string; readonly name: string }[];
}

export interface FakeTrello {
  call(method: string, path: string, body: unknown): { status: number; answer: unknown };
  addCard(name: string, column: string): TrelloCard;
  columnOf(cardId: string): string;
  commentsOn(cardId: string): string[];
  attachmentsOn(cardId: string): CardAttachment[];
  board(): readonly BoardColumn[];
  reset(): void;
}

const listIdFor = (column: string): string => `list-${column.replace(/\W+/g, "-").toLowerCase()}`;

const NOT_FOUND = 404;

const OK = 200;

export const createFakeTrello = (): FakeTrello => {
  let cards: TrelloCard[] = [];
  let actions: CardAction[] = [];
  let attachments: CardAttachment[] = [];
  let nextCard = FIRST_CARD;
  let nextAction = FIRST_ACTION;
  let nextAttachment = FIRST_ATTACHMENT;

  const cardWithId = (id: string): TrelloCard | undefined =>
    cards.find((card) => card.id === id);

  // Two ways in, and they are not the same call. A scenario seeds a card by
  // naming the *column* it should sit in; the bot creates one by POSTing the
  // `idList` it read back from the board. Running the second through the first is
  // how `list-review` once became `list-list-review` — cards created by the bot
  // landed in a column nothing could see.
  const createCard = (name: string, idList: string): TrelloCard => {
    const id = `card-${String(nextCard++)}`;
    const card = { id, name, idList, shortUrl: `https://trello.test/c/${id}` };

    cards = [...cards, card];

    return card;
  };

  const addCard = (name: string, column: string): TrelloCard =>
    createCard(name, listIdFor(column));

  const addComment = (cardId: string, text: string): void => {
    actions = [
      ...actions,
      { id: `action-${String(nextAction++)}`, cardId, type: "commentCard", text },
    ];
  };

  // Trello's routes, matched in the order the client can produce them: the more
  // specific path has to be tested before the one it starts with.
  const answerFor = (method: string, path: string, body: unknown): unknown | undefined => {
    const [route] = path.split("?");
    const parts = (route ?? "").split("/").filter((part) => part !== "");
    const payload = (body ?? {}) as Record<string, unknown>;

    if (parts[0] === "boards" && parts[2] === "lists") {
      return COLUMN_NAMES.map((name) => ({ id: listIdFor(name), name }));
    }

    if (parts[0] === "lists" && parts[2] === "cards") {
      return cards.filter((card) => card.idList === parts[1]).map((card) => ({ id: card.id }));
    }

    if (parts[0] === "actions" && method === "DELETE") {
      actions = actions.filter((action) => action.id !== parts[1]);

      return {};
    }

    if (parts[0] !== "cards") {
      return undefined;
    }

    if (parts.length === THE_COLLECTION && method === "POST") {
      return createCard(String(payload["name"] ?? ""), String(payload["idList"] ?? ""));
    }

    const card = cardWithId(parts[1] ?? "");
    if (!card) {
      return undefined;
    }

    if (parts[2] === "actions" && parts[3] === "comments" && method === "POST") {
      addComment(card.id, String(payload["text"] ?? ""));

      return {};
    }

    if (parts[2] === "actions") {
      return actions
        .filter((action) => action.cardId === card.id)
        .map((action) => ({ id: action.id, type: action.type, data: { text: action.text } }));
    }

    if (parts[2] === "attachments" && parts.length === ONE_ATTACHMENT && method === "DELETE") {
      attachments = attachments.filter((attachment) => attachment.id !== parts[3]);

      return {};
    }

    if (parts[2] === "attachments" && method === "POST") {
      if (!isUploadedFile(body)) {
        return undefined;
      }

      const stored = {
        ...body,
        id: `attachment-${String(nextAttachment++)}`,
        cardId: card.id,
      };
      attachments = [...attachments, stored];

      return stored;
    }

    if (parts[2] === "attachments") {
      return attachments.filter((attachment) => attachment.cardId === card.id);
    }

    if (parts.length === ONE_CARD && method === "PUT") {
      card.idList = String(payload["idList"] ?? card.idList);

      return card;
    }

    return parts.length === ONE_CARD ? card : undefined;
  };

  return {
    call: (method, path, body) => {
      const answer = answerFor(method, path, body);

      return answer === undefined
        ? { status: NOT_FOUND, answer: { message: `no route for ${method} ${path}` } }
        : { status: OK, answer };
    },

    addCard,

    columnOf: (cardId) => {
      const idList = cardWithId(cardId)?.idList ?? "";

      return COLUMN_NAMES.find((name) => listIdFor(name) === idList) ?? "";
    },

    commentsOn: (cardId) =>
      actions.filter((action) => action.cardId === cardId).map((action) => action.text),

    attachmentsOn: (cardId) => attachments.filter((attachment) => attachment.cardId === cardId),

    board: () =>
      COLUMN_NAMES.map((column) => ({
        column,
        cards: cards
          .filter((card) => card.idList === listIdFor(column))
          .map((card) => ({ id: card.id, name: card.name })),
      })),

    reset: () => {
      cards = [];
      actions = [];
      attachments = [];
      nextCard = FIRST_CARD;
      nextAction = FIRST_ACTION;
      nextAttachment = FIRST_ATTACHMENT;
    },
  };
};
