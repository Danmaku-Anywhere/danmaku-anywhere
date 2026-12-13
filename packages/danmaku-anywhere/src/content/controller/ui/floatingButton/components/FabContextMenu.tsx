import type { PopperProps, Theme } from '@mui/material'
import { alpha, MenuList, Paper, Popper } from '@mui/material'

import { sakuraRadii } from '@/common/theme/sakuraTokens'

import { useDanmakuActions } from '@/content/controller/common/hooks/useDanmakuActions'
import { ContextMenuItem } from '@/content/controller/ui/floatingButton/components/ContextMenuItem'

type FabContextMenuProps = PopperProps

function glassSurface(theme: Theme) {
  return {
    mb: 0.75,
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: `${sakuraRadii.card}px`,
    backgroundColor: alpha(theme.palette.background.paper, 0.88),
    backgroundImage: 'none',
    backdropFilter: 'blur(20px) saturate(140%)',
    boxShadow: '0 18px 36px -20px rgba(0, 0, 0, 0.55)',
  }
}

function FabMenuItems() {
  const menuItems = useDanmakuActions()
  return menuItems.map((item, i) => <ContextMenuItem key={i} {...item} />)
}

export const FabContextMenu = (props: FabContextMenuProps) => {
  return (
    <Popper placement="top-end" {...props}>
      <Paper elevation={0} sx={glassSurface}>
        <MenuList dense>{props.open ? <FabMenuItems /> : null}</MenuList>
      </Paper>
    </Popper>
  )
}
