import { Remove } from '@mui/icons-material'
import {
  Button,
  IconButton,
  Stack,
  TextField,
  useEventCallback,
} from '@mui/material'
import { useEffect } from 'react'
import { Controller, useFieldArray, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

export interface RecordEditorProps {
  value?: Record<string, string>
  onChange: (value: Record<string, string>) => void
  keyLabel?: string
  valueLabel?: string
  addButtonLabel?: string
  valueType?: 'string' | 'json'
}

type Entry = {
  key: string
  value: string
}

type FormValues = {
  entries: Entry[]
}

export const RecordEditor = ({
  value = {},
  onChange,
  keyLabel = 'Key',
  valueLabel = 'Value',
  addButtonLabel = 'Add',
  valueType = 'string',
}: RecordEditorProps) => {
  const { t } = useTranslation()
  const { control, subscribe } = useForm<FormValues>({
    defaultValues: {
      entries: Object.entries(value).map(([key, text]) => ({
        key,
        value: text,
      })),
    },
    mode: 'onChange',
  })

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'entries',
  })

  const stableOnChange = useEventCallback(onChange)

  useEffect(() => {
    const unsub = subscribe({
      formState: {
        values: true,
      },
      callback: ({ values }) => {
        const newRecord: Record<string, string> = {}
        values.entries?.forEach((entry) => {
          if (entry.key) {
            newRecord[entry.key] = entry.value
          }
        })
        stableOnChange(newRecord)
      },
    })

    return () => unsub()
  }, [subscribe, stableOnChange])

  return (
    <Stack spacing={2}>
      {fields.map((field, index) => (
        <Stack
          key={field.id}
          direction="row"
          spacing={1}
          sx={{
            alignItems: 'flex-start',
          }}
        >
          <IconButton onClick={() => remove(index)} size="small" tabIndex={-1}>
            <Remove />
          </IconButton>

          <Controller
            control={control}
            name={`entries.${index}.key`}
            render={({ field: f, fieldState }) => (
              <TextField
                {...f}
                label={keyLabel}
                size="small"
                error={!!fieldState.error}
                helperText={fieldState.error?.message}
                fullWidth
                required
              />
            )}
            rules={{
              required: t('form.required', 'This field is required'),
              deps: `entries.${index}.value`,
            }}
          />

          <Controller
            control={control}
            name={`entries.${index}.value`}
            render={({ field: f, fieldState }) => (
              <TextField
                {...f}
                label={valueLabel}
                size="small"
                multiline={valueType === 'json'}
                minRows={valueType === 'json' ? 1 : undefined}
                maxRows={3}
                error={!!fieldState.error}
                helperText={fieldState.error?.message}
                fullWidth
                required={valueType === 'json'}
              />
            )}
            rules={{
              validate: (value) => {
                if (valueType !== 'json') {
                  return true
                }
                try {
                  JSON.parse(value)
                  return true
                } catch {
                  return t(
                    'providers.editor.manifest.invalidJson',
                    'Invalid JSON'
                  )
                }
              },
            }}
          />
        </Stack>
      ))}
      <Button
        variant="outlined"
        size="small"
        onClick={() => append({ key: '', value: '' })}
        sx={{ alignSelf: 'flex-start' }}
      >
        {addButtonLabel}
      </Button>
    </Stack>
  )
}
