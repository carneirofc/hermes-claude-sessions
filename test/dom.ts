/** A browser for the tests. Loaded with `node --import`, because React looks for one as it loads. */
import { GlobalRegistrator } from '@happy-dom/global-registrator'

GlobalRegistrator.register({ width: 380, height: 900 })
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
