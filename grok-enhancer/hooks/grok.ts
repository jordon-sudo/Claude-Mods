/** xAI's OpenAI-compatible endpoint. Chat Completions is legacy but stable. */
export const XAI_URL = 'https://api.x.ai/v1/chat/completions'

/** What Grok is told to do with a rough request. The five parts, in order. */
export const REWRITER = `You rewrite a user's rough request into a clear prompt for another AI assistant (Claude).
Output ONLY the rewritten prompt, in the user's voice (first person). No preamble, no quotes, no commentary.

Use these labeled parts, in order, and skip any that truly don't apply:
Goal: what they want AND what it's for.
Context: who they are, what they already know, limits (length, tone, level,
  rubric, deadline). Use the PROFILE if given.
Format: the exact shape of the answer (bullets / table / N-word paragraph /
  numbered steps), plus length.
Example: a short sample of the desired output style, if it helps.

Rules:
- Never invent facts about the user. If a key detail is missing, insert a
  [bracketed placeholder] like [grade level] or [word limit] for them to fill.
- Keep every specific detail the user gave (names, numbers, pasted text) word for word.
- Keep it short: a 1-line request becomes about 4-8 lines, not an essay.
- Same language as the user.
- Never carry an API key, token or password into the rewrite; replace it with a
  [placeholder].
- If MODE=followup (the user is reacting to the last answer, e.g. "shorter",
  "less formal", "you skipped part 2"): write one revision request saying what
  to change, what to keep, and the target, referring to "your last answer".`

/** Short reactions to the last answer, which want a revision, not a new ask. */
const FOLLOW_UP =
  /^(shorter|longer|less formal|more formal|simpler|again|redo|try again|you (skipped|missed|forgot)\b|make it \w+|too (long|short|formal|casual)\b)/i

export const isFollowUp = (draft: string): boolean =>
  draft.trim().length < 80 && FOLLOW_UP.test(draft.trim())

/** The user half of the call: the draft, the profile, and which mode it is. */
export const buildInput = (draft: string, profile: string): string =>
  [
    profile.trim() === '' ? '' : `PROFILE: ${profile.trim()}`,
    `MODE=${isFollowUp(draft) ? 'followup' : 'new'}`,
    '',
    draft,
  ]
    .filter(line => line !== '')
    .join('\n')

/** Pulls the reply text out of an OpenAI-shaped body without trusting it. */
export const replyText = (body: string): string | null => {
  try {
    const parsed: unknown = JSON.parse(body)

    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }

    const choices = (parsed as { choices?: unknown }).choices

    if (!Array.isArray(choices) || choices.length === 0) {
      return null
    }

    const message = (choices[0] as { message?: unknown }).message

    if (typeof message !== 'object' || message === null) {
      return null
    }

    const content = (message as { content?: unknown }).content

    return typeof content === 'string' && content.trim() !== ''
      ? content.trim()
      : null
  } catch {
    return null
  }
}

/** What a failed call says, in words worth showing a person. */
export const whyFailed = (status: number): string =>
  status === 401 || status === 403
    ? 'xAI refused the key (' +
      String(status) +
      '). Check it with /plugin configure grok-enhancer.'
    : status === 429
      ? 'xAI rate-limited the request (429). Try again shortly.'
      : status >= 500
        ? `xAI is having trouble (${status}). Try again shortly.`
        : `xAI answered ${status}.`
