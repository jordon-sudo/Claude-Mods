import { expect, test } from 'claude-code/testing'

import { buildInput, isFollowUp, replyText, whyFailed } from './grok'

test('a short reaction to the last answer is a follow-up, a request is not', () => {
  expect(isFollowUp('shorter')).toBe(true)
  expect(isFollowUp('less formal')).toBe(true)
  expect(isFollowUp('you skipped part 2')).toBe(true)
  expect(isFollowUp('write a post about my coffee shop')).toBe(false)
  // Long text is a fresh ask even when it opens like a reaction.
  expect(
    isFollowUp(
      'shorter pieces are what I want for the newsletter I am drafting about the roastery and its new opening hours in March',
    ),
  ).toBe(false)
})

test('the input carries the profile and the mode, and the draft last', () => {
  const built = buildInput('explain photosynthesis', '10th grader, bio test')

  expect(built).toContain('PROFILE: 10th grader, bio test')
  expect(built).toContain('MODE=new')
  expect(built.endsWith('explain photosynthesis')).toBe(true)

  // No profile, no PROFILE line.
  expect(buildInput('shorter', '')).toContain('MODE=followup')
  expect(buildInput('shorter', '')).not.toContain('PROFILE')
})

test('a reply is read out of the body, and rubbish is refused', () => {
  const good = JSON.stringify({
    choices: [{ message: { role: 'assistant', content: '  the rewrite  ' } }],
  })

  expect(replyText(good)).toBe('the rewrite')
  expect(replyText('not json')).toBe(null)
  expect(replyText(JSON.stringify({ choices: [] }))).toBe(null)
  expect(replyText(JSON.stringify({ choices: [{ message: {} }] }))).toBe(null)
})

test('each failure says something a person can act on', () => {
  expect(whyFailed(401)).toContain('/plugin configure grok-enhancer')
  expect(whyFailed(429)).toContain('rate-limited')
  expect(whyFailed(503)).toContain('trouble')
  expect(whyFailed(418)).toContain('418')
})
