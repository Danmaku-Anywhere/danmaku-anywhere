export function sortSelectors(
  selectors: { value: string; quick: boolean }[]
): string[] {
  return selectors
    .sort((a, b) => {
      if (a.quick === b.quick) {
        return 0
      }
      return a.quick ? -1 : 1
    })
    .map((s) => s.value)
}
