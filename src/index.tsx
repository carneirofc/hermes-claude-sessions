/** Claude Sessions: the Claude Code sessions on this machine, as a cast of characters. */
import { type HermesPlugin, host, PALETTE_AREA } from '@hermes/plugin-sdk'
import { connect, ID, PANE } from './backend.ts'
import { loadStore } from './store.ts'
import { Pane } from './ui/pane.tsx'

const plugin: HermesPlugin = {
  id: ID,
  name: 'Claude Sessions',
  description: 'See, message, pause and resume the Claude Code sessions running on this machine.',
  register(ctx) {
    connect(ctx)
    loadStore(ctx)
    ctx.register({
      id: 'pane',
      area: 'panes',
      title: 'Claude sessions',
      data: { placement: 'right', width: '380px' },
      render: () => <Pane copy={(text) => ctx.os.writeClipboard(text)} />,
    })
    ctx.register({
      id: 'show',
      area: PALETTE_AREA,
      data: {
        id: `${ID}.show`,
        label: 'Show Claude sessions',
        keywords: ['claude', 'code', 'sessions', 'monitor', 'pause', 'cast'],
        run: () => host.revealPane?.(PANE),
      },
    })
  },
}

export default plugin
