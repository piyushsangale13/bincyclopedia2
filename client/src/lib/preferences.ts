const SOUND_KEY = 'bincyclopedia_sound'

/** Notification-sound preference, persisted in localStorage.
 *  get() returns null when the user hasn't chosen yet (so we can prompt). */
export const soundPref = {
  get(): boolean | null {
    const v = localStorage.getItem(SOUND_KEY)
    return v === null ? null : v === '1'
  },
  set(on: boolean) {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0')
  },
}
