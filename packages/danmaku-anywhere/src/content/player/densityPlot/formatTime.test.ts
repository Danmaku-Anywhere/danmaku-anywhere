import { expect, it } from 'vitest'
import { formatEpisodeTime } from './formatTime'

it.each([
  [0, '0:00'],
  [1015.6, '16:56'],
  [-8, '-0:08'],
  [-0.2, '0:00'],
  [3599.6, '1:00:00'],
  [3730, '1:02:10'],
])('shows %s seconds as %s', (seconds, text) => {
  expect(formatEpisodeTime(seconds)).toBe(text)
})
