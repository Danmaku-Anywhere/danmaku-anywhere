import { DanmakuSettingsPageCore } from '@/common/components/DanmakuSettingsPageCore/DanmakuSettingsPageCore'
import { useStore } from '@/content/controller/store/store'

export const StylesPage = () => {
  const previewOffset = useStore.use.previewOffset()
  return <DanmakuSettingsPageCore onOffsetChange={previewOffset} />
}
