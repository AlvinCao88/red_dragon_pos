/** The same ingredients in any order are the same dish. */
export function comboKey(componentIds: number[]): string {
  return [...componentIds].sort((a, b) => a - b).join('+');
}
