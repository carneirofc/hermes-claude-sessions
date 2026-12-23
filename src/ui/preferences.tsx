import { Button, Switch, Textarea, useValue } from '@hermes/plugin-sdk'
import { useState } from 'react'
import { $settings, DEFAULTS, setSettings } from '../store.ts'
import { IconButton } from './bits.tsx'

const TOGGLES = [
  ['quips', 'Quips', 'The lines characters mutter. They come from this plugin, not from the session.'],
  ['motion', 'Animated faces', 'Blinking and breathing. Always off when your system asks for reduced motion.'],
  ['finished', 'Recently finished', 'Show sessions that ended a while ago, read-only.'],
] as const

export function Preferences({ onClose }: { onClose: () => void }) {
  const settings = useValue($settings)
  const [replies, setReplies] = useState(settings.quickReplies.join('\n'))
  const change = (text: string) => {
    setReplies(text)
    const lines = text.split('\n').map((l) => l.trim().slice(0, 500))
    setSettings({ quickReplies: [...new Set(lines.filter(Boolean))].slice(0, 12) })
  }
  return (
    <div className="cs-preferences">
      <div className="cs-hero-bar">
        <IconButton icon="arrow-left" label="Back" onClick={onClose} />
        <h2>Settings</h2>
      </div>
      <div className="cs-preferences-body">
        {TOGGLES.map(([key, label, help]) => (
          <div className="cs-setting" key={key}>
            <div>
              <strong>{label}</strong>
              <p className="cs-hint">{help}</p>
            </div>
            <Switch
              size="xs"
              aria-label={label}
              checked={settings[key]}
              onCheckedChange={(on) => setSettings({ [key]: on })}
            />
          </div>
        ))}
        <div className="cs-setting cs-setting-tall">
          <strong>Quick replies</strong>
          <p className="cs-hint">One per line, up to 12. They fill the message box; you still press Send.</p>
          <Textarea
            className="cs-textarea"
            aria-label="Quick replies"
            rows={6}
            value={replies}
            onChange={(e) => change(e.target.value)}
          />
          <div>
            <Button size="xs" variant="ghost" onClick={() => change(DEFAULTS.quickReplies.join('\n'))}>
              Restore defaults
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
