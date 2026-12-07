import type { QoLModule } from '../shared/module'
import { simTrackerPresetModule } from './tracker-ui/simtracker-preset'
import { trackerUiModule } from './tracker-ui'
import { loomSyncModule } from './loom-sync'

export const modules: QoLModule[] = [simTrackerPresetModule, trackerUiModule, loomSyncModule]
