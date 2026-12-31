# Control Validation

Validates control content with **required, length, number, date, and checkbox-count** rules. Rules live on `control.validation`; `control.required` marks a control as required.

## Data Structure

```ts
interface IControlValidation {
  minLength?: number // TEXT
  maxLength?: number
  pattern?: string // RegExp
  min?: number // NUMBER
  max?: number
  integer?: boolean
  precision?: number // Decimal places
  minDate?: string // DATE: 'YYYY-MM-DD' or 'today'
  maxDate?: string
  minChecked?: number // CHECKBOX
  maxChecked?: number
  message?: string // Custom error message
}
```

`required` semantics: select/radio need a selection, checkbox needs at least one item, text/number/date need non-empty text.

Example:

```json
{
  "conceptId": "name",
  "type": "text",
  "value": null,
  "required": true,
  "validation": { "minLength": 2, "maxLength": 20 },
  "preText": "Name: "
}
```

Error messages are internationalized by default (the `validate` node of the language pack, with `{min}` / `{max}` / `{count}` / `{date}` / `{precision}` parameter interpolation) and can be overridden via `register.langMap`; a custom `validation.message` takes the highest priority.

Date controls with `control.validation` check that a non-empty value is a valid date before checking the date range. If you specify `control.dateFormat`, the value must match that format. A format mismatch or an impossible date such as `2025-02-29` triggers `validate.invalidDate`, which defaults to “Please enter a valid date”.

::: tip When validation skips a control
Validation skips hidden controls (including those hidden by cascades), controls in hidden areas, and controls marked as deleted by change tracking. Clearing a control’s value leaves the required rule in effect.
:::

## executeValidate

Feature: validate controls (required and type-specific rules). Cascades are flushed synchronously before validation; failed controls are highlighted with errorBackgroundColor

Usage:

```javascript
instance.command.executeValidate(options?: IValidateOption)
```

IValidateOption:

```typescript
interface IValidateOption {
  zone?: EditorZone // Zone to validate (header, main, footer). default: entire document
  errorBackgroundColor?: string // Error background color. default: control option errorBackgroundColor (#FFECE8)
}
```

Return value:

```typescript
interface IControlValidateResult {
  controlId: string
  conceptId?: string
  control: IControl // Full config of the failed control (shallow copy), e.g. preText/placeholder
  errors: string[] // e.g. ['This field is required', 'Maximum length is 100']
}

const results: IControlValidateResult[] = instance.command.executeValidate()
```

## executeClearValidate

Feature: Clear validation error highlights

Usage:

```javascript
instance.command.executeClearValidate()
```
