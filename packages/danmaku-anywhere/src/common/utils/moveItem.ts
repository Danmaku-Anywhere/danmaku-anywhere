export function moveItem<T>(
  items: readonly T[],
  sourceIndex: number,
  destinationIndex: number
): T[] {
  const moved = [...items]
  const [item] = moved.splice(sourceIndex, 1)
  moved.splice(destinationIndex, 0, item)
  return moved
}
