import { useEffect, useState } from 'react'
import { TitleMappingPageCore } from '@/common/components/TitleMapping/TitleMappingPageCore'
import { usePopup } from '@/content/controller/store/popupStore'

export const TitleMappingPage = () => {
  const { focusedMappingId, clearMappingFocus } = usePopup()
  const [initialMappingId] = useState(focusedMappingId)

  useEffect(() => {
    clearMappingFocus()
  }, [clearMappingFocus])

  return (
    <TitleMappingPageCore
      showBackButton={false}
      initialMappingId={initialMappingId}
    />
  )
}
