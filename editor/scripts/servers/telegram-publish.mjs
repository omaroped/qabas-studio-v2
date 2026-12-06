// Which studio post /publish sends to Instagram, and making sure that exact post is the open one before export.
// Kept apart from telegram-bot.mjs (which starts polling when imported) so scripts/tests/telegram-publish.mjs can
// check it without a studio. Publishing is public: when the post cannot be made the open one, nothing is sent.

/** The studio id of the chat's last design: quick mode remembers it per message (sess.studioId), AI mode in prefs.
 *  Never the content id (TG-…): that names the text, and the studio has no post under it. */
export function publishTarget(mode, sess, pref = {}) {
  return (mode === 'ai' ? pref.postId : sess?.studioId ?? pref.postId) || null;
}

/** Open post `want` in the bot's page and confirm it really is open (select_post ignores an id it does not know).
 *  Returns { ok: true } or { ok: false, why } — on false the caller must not export or publish. */
export async function openForPublish(want, { openPostId, select }) {
  if (!want) return { ok: false, why: 'no-post' };
  try {
    if ((await openPostId()) !== want) await select(want);
    const open = await openPostId();
    return open === want ? { ok: true } : { ok: false, why: 'not-open', open };
  } catch (e) {
    console.error(`Could not open post ${want} before publishing:`, e);
    return { ok: false, why: 'error' };
  }
}
