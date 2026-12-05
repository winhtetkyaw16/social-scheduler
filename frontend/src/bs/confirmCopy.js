// Wording for the in-app confirm dialog (replaces the browser's native confirm box). Pure so node --test can check the copy rule.

/** First non-empty line of a caption, trimmed to `max` characters with an ellipsis. */
export function firstLine(text, max = 80) {
  const line =
    String(text || "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find(Boolean) || "";
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}\u2026` : line;
}

export const CONFIRM_COPY = {
  deleteDraft: {
    title: "Delete this draft?",
    body: "You can't get it back after it's deleted.",
    confirm: "Delete",
    busy: "Deleting\u2026",
    done: "Draft deleted",
    empty: "Untitled draft",
  },
  discardPost: {
    title: "Discard this post?",
    body: "Your caption, media and channel choices will be cleared. You can't get them back.",
    confirm: "Discard",
    busy: "Discarding\u2026",
    cancel: "Keep editing",
  },
  deletePost: {
    title: "Delete this post?",
    confirm: "Delete",
    busy: "Deleting\u2026",
    empty: "Untitled post",
  },
};

/** Remove a connected channel. DELETE /accounts/:id also deletes that channel's posts in SocialCastly. */
export function removeChannelCopy(name, network) {
  const who = name || network || "this channel";
  return {
    title: "Remove this channel?",
    body: `${who} and all of its posts in SocialCastly will be removed, including scheduled ones. Anything already on ${network || "the network"} stays there. You can connect it again later.`,
    confirm: "Remove",
    busy: "Removing\u2026",
  };
}

/** Delete a channel group. The channels themselves stay connected. */
export function deleteGroupCopy(name, count = 0) {
  const n = Number(count) || 0;
  return {
    title: "Delete this group?",
    body: `\u201c${name || "This group"}\u201d will be deleted. Its ${n} channel${n === 1 ? "" : "s"} stay${n === 1 ? "s" : ""} connected.`,
    confirm: "Delete",
    busy: "Deleting\u2026",
  };
}

/** Words user-facing copy must never contain. */
export const BANNED_COPY = /\b(api|credits?|tokens?|scopes?|permissions?|rate limits?|webhooks?)\b/i;
