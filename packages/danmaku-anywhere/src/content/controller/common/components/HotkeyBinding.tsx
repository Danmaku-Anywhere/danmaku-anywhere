import { useHotkeys } from 'react-hotkeys-hook'
import { isTypingInto } from '@/common/utils/isTypingInto'

import type { ContextMenuItemProps } from '@/content/controller/ui/floatingButton/components/ContextMenuItem'

export const HotkeyBinding = ({
  hotkey,
  disabled,
  action,
}: ContextMenuItemProps) => {
  useHotkeys(hotkey ?? '', action, {
    enabled: !!hotkey && !disabled?.(),
    // The library only looks inside custom elements for the real target, and
    // the extension's UI lives in a shadow root under a plain div.
    ignoreEventWhen: (event) => event.repeat || isTypingInto(event),
  })

  return null
}
