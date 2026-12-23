import { Delete } from '@mui/icons-material'
import { Chip, IconButton, Tooltip } from '@mui/material'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { DraggableList } from '@/common/components/DraggableList'
import { TabBody } from '@/common/components/layout/TabBody'
import { ListItemPrimaryStack } from '@/common/components/ListItemPrimaryStack'
import { mappingLabel } from '@/common/titleMapping/mappingLabel'
import type { TitleMapping } from '@/common/titleMapping/TitleMapping'
import { compareLocale } from '@/common/utils/collator'

type TitleMappingListProps = {
  mappings: TitleMapping[]
  multiselect?: boolean
  selectedIds?: string[]
  onSelectionChange?: (ids: string[]) => void
  onSelect: (map: TitleMapping) => void
  onDelete: (id: string) => void
}

interface DraggableTitleMapping {
  id: string
  original: TitleMapping
}

export const TitleMappingList = ({
  mappings,
  multiselect,
  selectedIds,
  onSelectionChange,
  onSelect,
  onDelete,
}: TitleMappingListProps) => {
  const { t } = useTranslation()
  const items: DraggableTitleMapping[] = useMemo(
    () =>
      mappings
        .toSorted((a, b) => compareLocale(a.identity.title, b.identity.title))
        .map((map) => ({ id: map.id, original: map })),
    [mappings]
  )

  return (
    <TabBody>
      <DraggableList<DraggableTitleMapping>
        items={items}
        clickable
        multiselect={multiselect}
        selectedIds={selectedIds}
        onSelectionChange={onSelectionChange}
        onEdit={(item) => onSelect(item.original)}
        disableReorder
        renderPrimary={(item) => <MappingSummary mapping={item.original} />}
        renderSecondaryAction={(item) => (
          <Tooltip title={t('common.delete', 'Delete')}>
            <IconButton
              edge="end"
              size="small"
              onClick={() => onDelete(item.id)}
            >
              <Delete fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      />
    </TabBody>
  )
}

function MappingSummary({ mapping }: { mapping: TitleMapping }) {
  const { t } = useTranslation()
  return (
    <ListItemPrimaryStack text={mappingLabel(mapping)}>
      {mapping.origin === 'manual' && (
        <Chip
          label={t('titleMapping.manual', 'Manual')}
          size="small"
          variant="outlined"
        />
      )}
      <Chip label={mapping.seasonIds.length} size="small" />
    </ListItemPrimaryStack>
  )
}
