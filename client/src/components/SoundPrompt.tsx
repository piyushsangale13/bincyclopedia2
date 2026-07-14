import { Icon } from './Icon'

interface Props {
  onChoose: (enable: boolean) => void
}

/** First-visit prompt asking whether to enable notification sounds. */
export function SoundPrompt({ onChoose }: Props) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-brand">
          <Icon name="notifications_active" filled size={30} />
        </div>
        <h2 className="text-lg font-bold text-gray-900">
          Notification sounds
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          Play a sound when a new message arrives? You can change this anytime
          from the sound button in the top bar.
        </p>
        <div className="mt-5 flex gap-3">
          <button
            onClick={() => onChoose(false)}
            className="flex-1 rounded-xl border border-gray-200 py-2.5 font-medium text-gray-700 transition hover:bg-gray-50"
          >
            No, keep silent
          </button>
          <button
            onClick={() => onChoose(true)}
            className="flex-1 rounded-xl bg-brand py-2.5 font-semibold text-white transition hover:bg-brand-dark"
          >
            Enable sound
          </button>
        </div>
      </div>
    </div>
  )
}
