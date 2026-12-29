import { expect, type Locator, type Page } from '@playwright/test'

import { uiText } from '../setup/i18n'

const SELECTORS = {
  episodeForProvider: (provider: string) =>
    `[data-testid^="episode-list-item-${provider}-"]`,
}

export class SeasonDetailsPage {
  constructor(private readonly page: Page) {}

  emptyMessage(): Locator {
    return this.page.getByTestId('episode-list-empty')
  }

  followButton(): Locator {
    return this.page.getByRole('button', { name: uiText('bookmark.add') })
  }

  filterInput(): Locator {
    return this.page.getByPlaceholder(uiText('searchPage.filterEpisodes'))
  }

  async filter(text: string): Promise<void> {
    await this.filterInput().fill(text)
  }

  episode(provider: string, index = 0): Locator {
    return this.page.locator(SELECTORS.episodeForProvider(provider)).nth(index)
  }

  async fetchDanmakuForFirstEpisode(
    provider: string,
    timeout = 15_000
  ): Promise<Locator> {
    const ep = this.episode(provider)
    await expect(ep).toBeVisible({ timeout })
    await ep.click()
    return ep
  }

  // Target the caption element, not the row: adjacent nodes concatenate, so
  // an episode numbered 1 whose caption reads "0 comments" matches as
  // "10 comments".
  // EpisodeTreeItem reuses this testid for a bare number, so the label match
  // below only holds for season-details rows.
  private countCaption(episode: Locator): Locator {
    return episode.getByTestId('comment-count')
  }

  async expectCommentCountToBe(
    episode: Locator,
    count: number,
    timeout = 15_000
  ): Promise<void> {
    await expect(this.countCaption(episode)).toHaveText(
      uiText('danmaku.commentCounted', { count }),
      {
        timeout,
      }
    )
  }
}
