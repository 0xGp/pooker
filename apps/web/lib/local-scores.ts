const NAME_KEY = "skill-arena:player-name";

export function loadPlayerName(): string {
  return window.localStorage.getItem(NAME_KEY) ?? "";
}

export function savePlayerName(name: string): void {
  window.localStorage.setItem(NAME_KEY, name);
}
