# Control Options

The control's properties in document data (`IElement.control`), organized by control type.

## Common Properties (all types)

| Property                    | Type                                                                | Description                                                        |
| --------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `type`                      | `'text' \| 'select' \| 'checkbox' \| 'radio' \| 'date' \| 'number'` | Control type                                                       |
| `value`                     | `IElement[] \| null`                                                | Control value                                                      |
| `placeholder`               | `string \| IElement[]`                                              | Placeholder text, image, or mixed content                          |
| `conceptId`                 | `string`                                                            | Concept id (shared by multiple controls; used by cascade/getValue) |
| `groupId`                   | `string`                                                            | Group id                                                           |
| `prefix`                    | `string`                                                            | Prefix character                                                   |
| `postfix`                   | `string`                                                            | Postfix character                                                  |
| `preText`                   | `string`                                                            | Pre text                                                           |
| `postText`                  | `string`                                                            | Post text                                                          |
| `minWidth`                  | `number`                                                            | Minimum width                                                      |
| `underline`                 | `boolean`                                                           | Underline                                                          |
| `border`                    | `boolean`                                                           | Border                                                             |
| `extension`                 | `unknown`                                                           | Extension data                                                     |
| `indentation`               | `ControlIndentation`                                                | Indentation                                                        |
| `rowFlex`                   | `RowFlex`                                                           | Row alignment                                                      |
| `deletable`                 | `boolean`                                                           | Deletable. Default: true                                           |
| `disabled`                  | `boolean`                                                           | Disabled (not editable)                                            |
| `pasteDisabled`             | `boolean`                                                           | Paste disabled                                                     |
| `hide`                      | `boolean`                                                           | Hidden                                                             |
| `required`                  | `boolean`                                                           | Required (used in validation, can be toggled by cascades)          |
| `cascade`                   | `IControlCascadeRule[]`                                             | Cascade rules, see: Control-Cascade                                |
| `validation`                | `IControlValidation`                                                | Validation rules, see: Control-Validation                          |
| `compute`                   | `string`                                                            | Compute expression, see: Control-Cascade                           |
| `activeBackgroundColor`     | `string`                                                            | Background color when active (overrides the global option)         |
| `disabledBackgroundColor`   | `string`                                                            | Background color when disabled (overrides the global option)       |
| `existValueBackgroundColor` | `string`                                                            | Background color when has value (overrides the global option)      |
| `noValueBackgroundColor`    | `string`                                                            | Background color when no value (overrides the global option)       |
| `font`                      | `string`                                                            | Value font                                                         |
| `size`                      | `number`                                                            | Value size                                                         |
| `bold`                      | `boolean`                                                           | Value bold                                                         |
| `color`                     | `string`                                                            | Value color                                                        |
| `highlight`                 | `string`                                                            | Value highlight                                                    |
| `italic`                    | `boolean`                                                           | Value italic                                                       |
| `strikeout`                 | `boolean`                                                           | Value strikeout                                                    |

## TEXT Control

Common properties only.

## SELECT Control

Common properties, plus:

| Property                 | Type                                | Description            |
| ------------------------ | ----------------------------------- | ---------------------- |
| `code`                   | `string \| null`                    | Selected code          |
| `valueSets`              | `{ value: string; code: string }[]` | Candidate values       |
| `isMultiSelect`          | `boolean`                           | Multi-select           |
| `multiSelectDelimiter`   | `string`                            | Multi-select delimiter |
| `selectExclusiveOptions` | `{ inputAble?: boolean }`           | Allow input            |

## CHECKBOX Control

Common properties, plus:

| Property        | Type                                | Description                      |
| --------------- | ----------------------------------- | -------------------------------- |
| `code`          | `string \| null`                    | Selected codes (comma-separated) |
| `valueSets`     | `{ value: string; code: string }[]` | Candidate values                 |
| `min`           | `number`                            | Minimum selections               |
| `max`           | `number`                            | Maximum selections               |
| `flexDirection` | `FlexDirection`                     | Layout direction                 |
| `markType`      | `CheckboxMarkType`                  | Check mark style (check/cross)   |

## RADIO Control

Common properties, plus:

| Property        | Type                                | Description      |
| --------------- | ----------------------------------- | ---------------- |
| `code`          | `string \| null`                    | Selected code    |
| `valueSets`     | `{ value: string; code: string }[]` | Candidate values |
| `flexDirection` | `FlexDirection`                     | Layout direction |

## DATE Control

Common properties, plus:

| Property     | Type     | Description                               |
| ------------ | -------- | ----------------------------------------- |
| `dateFormat` | `string` | Date format. Default: yyyy-MM-dd HH:mm:ss |

`dateFormat` tokens: `yyyy`/`YYYY` year, `MM` month, `dd`/`DD` day, `HH` hour (24-hour), `hh` hour (12-hour), `mm` minute, `ss` second, `SSS` millisecond. Other characters are kept as-is, e.g. `yyyy年MM月dd日 HH时mm分ss秒`. Note: `hh` has no AM/PM marker, so values are parsed as 24-hour (12 is treated as noon).

## NUMBER Control

Common properties, plus:

| Property                 | Type                                                              | Description        |
| ------------------------ | ----------------------------------------------------------------- | ------------------ |
| `numberExclusiveOptions` | `{ calculatorDisabled?: boolean; format?: IControlNumberFormat }` | Disable calculator |

`format` number format (i18n):

| Property             | Type     | Description                                                              |
| -------------------- | -------- | ------------------------------------------------------------------------ |
| `thousandsSeparator` | `string` | Thousands separator (single char), e.g. `','`, `'.'`. Off by default     |
| `decimalPlaces`      | `number` | Decimal places: padded with zeros, rounded when exceeded. Off by default |
| `decimalSeparator`   | `string` | Decimal symbol (single char), `'.'` by default                           |

With `format` the control displays as formatted (e.g. `1,234.50`); `getControlValue` returns the standard number in `value` (`1234.5`) and the displayed text in `innerText`. Values are parsed as standard numbers first, formatted text is also accepted. For German-style numbers use `{ thousandsSeparator: '.', decimalSeparator: ',' }` to display `1.234,5`.
