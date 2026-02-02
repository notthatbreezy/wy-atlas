/* eslint-disable react-refresh/only-export-components */
import type { ControlProps } from '@jsonforms/core'
import {
  isBooleanControl,
  isIntegerControl,
  isNumberControl,
  isStringControl,
  rankWith,
} from '@jsonforms/core'
import { withJsonFormsControlProps } from '@jsonforms/react'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

function TerminalControlShell({
  label,
  errors,
  isVisible,
  children,
}: {
  label: string
  errors?: string
  isVisible: boolean
  children: React.ReactNode
}) {
  if (!isVisible) return null

  return (
    <div className="space-y-2">
      <div className="text-xs text-[color:var(--wy-text-secondary)]">
        {label}
      </div>
      {children}
      {errors ? (
        <div className="text-xs text-[color:var(--wy-red)]">{errors}</div>
      ) : null}
    </div>
  )
}

function TerminalStringControl(props: ControlProps) {
  const label = props.label ?? props.path
  const isVisible = props.visible ?? true
  const hasError = Boolean(props.errors)
  const className = cn(
    'bg-transparent border-[color:var(--wy-border)] text-foreground',
    hasError && 'border-[color:var(--wy-red)]'
  )

  const multiOption = (props.uischema as { options?: { multi?: boolean } })
    ?.options?.multi
  const format = props.schema?.format
  const isMultiline = Boolean(multiOption) || format === 'textarea'

  if (props.uischema && isMultiline) {
    return (
      <TerminalControlShell
        label={label}
        errors={props.errors}
        isVisible={isVisible}
      >
        <Textarea
          value={(props.data as string) ?? ''}
          onChange={event => props.handleChange(props.path, event.target.value)}
          disabled={!props.enabled}
          className={className}
        />
      </TerminalControlShell>
    )
  }

  return (
    <TerminalControlShell
      label={label}
      errors={props.errors}
      isVisible={isVisible}
    >
      <Input
        value={(props.data as string) ?? ''}
        onChange={event => props.handleChange(props.path, event.target.value)}
        disabled={!props.enabled}
        className={className}
      />
    </TerminalControlShell>
  )
}

function TerminalNumberControl(props: ControlProps) {
  const label = props.label ?? props.path
  const isVisible = props.visible ?? true
  const hasError = Boolean(props.errors)
  const className = cn(
    'bg-transparent border-[color:var(--wy-border)] text-foreground',
    hasError && 'border-[color:var(--wy-red)]'
  )

  return (
    <TerminalControlShell
      label={label}
      errors={props.errors}
      isVisible={isVisible}
    >
      <Input
        type="number"
        value={props.data ?? ''}
        onChange={event =>
          props.handleChange(
            props.path,
            event.target.value === '' ? undefined : Number(event.target.value)
          )
        }
        disabled={!props.enabled}
        className={className}
      />
    </TerminalControlShell>
  )
}

function TerminalBooleanControl(props: ControlProps) {
  const label = props.label ?? props.path
  const isVisible = props.visible ?? true

  return (
    <TerminalControlShell label={label} isVisible={isVisible}>
      <div className="flex items-center gap-2">
        <Checkbox
          checked={Boolean(props.data)}
          onCheckedChange={checked =>
            props.handleChange(props.path, Boolean(checked))
          }
          disabled={!props.enabled}
        />
        <span className="text-xs text-[color:var(--wy-text-secondary)]">
          {label}
        </span>
      </div>
    </TerminalControlShell>
  )
}

export const terminalStringControlRenderer = {
  tester: rankWith(6, isStringControl),
  renderer: withJsonFormsControlProps(TerminalStringControl),
}

export const terminalNumberControlRenderer = {
  tester: rankWith(6, isNumberControl),
  renderer: withJsonFormsControlProps(TerminalNumberControl),
}

export const terminalIntegerControlRenderer = {
  tester: rankWith(6, isIntegerControl),
  renderer: withJsonFormsControlProps(TerminalNumberControl),
}

export const terminalBooleanControlRenderer = {
  tester: rankWith(6, isBooleanControl),
  renderer: withJsonFormsControlProps(TerminalBooleanControl),
}

export const terminalRenderers = [
  terminalStringControlRenderer,
  terminalNumberControlRenderer,
  terminalIntegerControlRenderer,
  terminalBooleanControlRenderer,
]
