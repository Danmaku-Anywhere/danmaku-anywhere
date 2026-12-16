export const markers = {
  title: { 'data-mock-title': '' },
  season: { 'data-mock-season': '' },
  episode: { 'data-mock-episode': '' },
  player: { 'data-mock-player': '' },
}

function attributeOf(marker: Record<string, string>) {
  return Object.keys(marker)[0]
}

export const selectors = {
  title: `//*[@${attributeOf(markers.title)}]`,
  season: `//*[@${attributeOf(markers.season)}]`,
  episode: `//*[@${attributeOf(markers.episode)}]`,
  video: `video[${attributeOf(markers.player)}]`,
}
