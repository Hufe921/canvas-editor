import { IDatePickerLang } from '../../core/draw/particle/date/DatePicker'
import { IContextmenuLang } from '../contextmenu/ContextMenu'
import { IAccessibilityLang } from './Accessibility'
import { ITraceLang } from './Trace'
import { IValidateLang } from './Validate'
import type { ShapeCategory, ShapeType } from '../../dataset/enum/Shape'

export interface IShapeLang {
  category: Record<ShapeCategory, string>
  type: Record<ShapeType, string>
}

export interface ILang {
  contextmenu: IContextmenuLang
  datePicker: IDatePickerLang
  accessibility: IAccessibilityLang
  trace: ITraceLang
  shape: IShapeLang
  validate: IValidateLang
}
