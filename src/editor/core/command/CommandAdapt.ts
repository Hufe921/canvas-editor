import { NBSP, WRAP, ZERO } from '../../dataset/constant/Common'
import {
  AREA_CONTEXT_ATTR,
  EDITOR_ELEMENT_PARAGRAPH_STYLE_ATTR,
  EDITOR_ELEMENT_STYLE_ATTR,
  EDITOR_ROW_ATTR,
  LIST_CONTEXT_ATTR,
  TABLE_CONTEXT_ATTR
} from '../../dataset/constant/Element'
import {
  titleOrderNumberMapping,
  titleSizeMapping
} from '../../dataset/constant/Title'
import { defaultWatermarkOption } from '../../dataset/constant/Watermark'
import {
  ImageDisplay,
  LocationPosition,
  SurroundPosition
} from '../../dataset/enum/Common'
import { ControlComponent, ControlType } from '../../dataset/enum/Control'
import {
  BackendType,
  EditorMode,
  EditorZone,
  PageLayout,
  PageMode,
  PaperDirection
} from '../../dataset/enum/Editor'
import { ElementType } from '../../dataset/enum/Element'
import { ElementStyleKey } from '../../dataset/enum/ElementStyle'
import { ListStyle, ListType } from '../../dataset/enum/List'
import { MoveDirection } from '../../dataset/enum/Observer'
import { RowFlex } from '../../dataset/enum/Row'
import { TextDirection } from '../../dataset/enum/TextDirection'
import { getVisualRangeRects } from '../bidi/resolver/BidiGeometry'
import { getBidiCaretX } from '../bidi/resolver/BidiCaret'
import {
  TableBorder,
  TableDisplay,
  TdBorder,
  TdSlash
} from '../../dataset/enum/table/Table'
import { TitleLevel } from '../../dataset/enum/Title'
import { VerticalAlign } from '../../dataset/enum/VerticalAlign'
import { ICatalog } from '../../interface/Catalog'
import { DeepRequired } from '../../interface/Common'
import { IComparePayload } from '../../interface/Compare'
import {
  IControlValidateResult,
  IGetControlValueOption,
  IGetControlValueResult,
  ILocationControlOption,
  IRemoveControlOption,
  RuleContext,
  ISetControlExtensionOption,
  ISetControlHighlightOption,
  ISetControlProperties,
  ISetControlValueOption,
  IValidateOption
} from '../../interface/Control'
import {
  IAppendElementListOption,
  IDrawImagePayload,
  IDrawOption,
  IForceUpdateOption,
  IGetImageOption,
  IGetValueOption,
  IPainterOption
} from '../../interface/Draw'
import {
  IEditorData,
  IEditorHTML,
  IEditorOption,
  IEditorResult,
  IEditorText,
  IFocusOption,
  ISetValueOption,
  IUpdateOption
} from '../../interface/Editor'
import { IColumnOption } from '../../interface/Column'
import {
  IDeleteElementByIdOption,
  IElement,
  IElementPosition,
  IElementStyle,
  IGetElementByIdOption,
  IImageCaption,
  IImageCrop,
  IInsertElementListOption,
  ITabStop,
  IUpdateElementByIdOption
} from '../../interface/Element'
import {
  ICopyOption,
  IPasteOption,
  IPositionContextByEventOption,
  IPositionContextByEventResult,
  ITableInfoByEvent
} from '../../interface/Event'
import { IMargin } from '../../interface/Margin'
import { ILocationPosition, IPositionContext } from '../../interface/Position'
import {
  IGetSurroundElementListOption,
  IRange,
  RangeContext,
  RangeRect
} from '../../interface/Range'
import {
  IReplaceOption,
  ISearchOption,
  ISearchResultContext
} from '../../interface/Search'
import type { ISpellcheckRange } from '../../interface/Spellcheck'
import { ITextDecoration } from '../../interface/Text'
import { IInsertTableOption } from '../../interface/table/Table'
import {
  IGetTitleValueOption,
  IGetTitleValueResult
} from '../../interface/Title'
import { IWatermark } from '../../interface/Watermark'
import {
  cloneProperty,
  deepClone,
  downloadFile,
  getUUID,
  isNumber,
  isObjectEqual,
  loadImageSize
} from '../../utils'
import { getParagraphNo } from '../../utils/paragraph'
import {
  createDomFromElementList,
  formatElementContext,
  formatElementList,
  isTextLikeElement,
  pickElementAttr,
  getElementListByHTML,
  getTextFromElementList,
  getNonDeletedElementList,
  getNonTraceElementList,
  isElementTraceDeleted,
  zipElementList,
  getAnchorElement,
  pickSurroundElementList
} from '../../utils/element'
import { mergeOption } from '../../utils/option'
import { print, printSvg } from '../../utils/print'
import { compareElementList } from '../../utils/diff'
import { getTableVisualLeftTop } from '../../utils/table'
import { Control } from '../draw/control/Control'
import { Draw } from '../draw/Draw'
import { INavigateInfo, Search } from '../draw/interactive/Search'
import { TableOperate } from '../draw/particle/table/TableOperate'
import { CanvasEvent } from '../event/CanvasEvent'
import { pasteByApi } from '../event/handlers/paste'
import { getPagePointer } from '../event/pagePointer'
import { HistoryManager } from '../history/HistoryManager'
import { I18n } from '../i18n/I18n'
import { Position } from '../position/Position'
import { RangeManager } from '../range/RangeManager'
import { WorkerManager } from '../worker/WorkerManager'
import { Zone } from '../zone/Zone'
import {
  IGetAreaValueOption,
  IGetAreaValueResult,
  IInsertAreaOption,
  ILocationAreaOption,
  IDeleteAreaOption,
  ISetAreaPropertiesOption,
  ISetAreaValueOption
} from '../../interface/Area'
import { IAreaBadge, IBadge } from '../../interface/Badge'
import { IRichtextOption } from '../../interface/Command'
import { WatermarkType } from '../../dataset/enum/Watermark'
import { IPrintOption } from '@/editor/interface/Print'
import {
  IGetFootnoteValueOption,
  IInsertFootnoteOption,
  ILocationFootnoteOption,
  ISetFootnoteValueOption
} from '../../interface/Footnote'
import {
  IGetTextBoxValueOption,
  IInsertTextBoxOption,
  ILocationTextBoxOption,
  ISetTextBoxPropertiesOption,
  ISetTextBoxValueOption
} from '../../interface/TextBox'
import {
  IInsertShapeOption,
  ILocationShapeOption,
  ISetShapePropertiesOption
} from '../../interface/Shape'
import { ShapeType } from '../../dataset/enum/Shape'

export class CommandAdapt {
  private draw: Draw
  private range: RangeManager
  private position: Position
  private historyManager: HistoryManager
  private canvasEvent: CanvasEvent
  private options: DeepRequired<IEditorOption>
  private control: Control
  private workerManager: WorkerManager
  private searchManager: Search
  private i18n: I18n
  private zone: Zone
  private tableOperate: TableOperate

  constructor(draw: Draw) {
    this.draw = draw
    this.range = draw.getRange()
    this.position = draw.getPosition()
    this.historyManager = draw.getHistoryManager()
    this.canvasEvent = draw.getCanvasEvent()
    this.options = draw.getOptions()
    this.control = draw.getControl()
    this.workerManager = draw.getWorkerManager()
    this.searchManager = draw.getSearch()
    this.i18n = draw.getI18n()
    this.zone = draw.getZone()
    this.tableOperate = draw.getTableOperate()
  }

  public mode(payload: EditorMode) {
    this.draw.setMode(payload)
  }

  public async cut() {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    await this.canvasEvent.cut()
  }

  public async copy(payload?: ICopyOption) {
    await this.canvasEvent.copy(payload)
  }

  public paste(payload?: IPasteOption) {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    pasteByApi(this.canvasEvent, payload)
  }

  public selectAll() {
    this.canvasEvent.selectAll()
  }

  public backspace() {
    if (this.draw.isReadonly()) return
    const elementList = this.draw.getElementList()
    const { startIndex, endIndex } = this.range.getRange()
    const isCollapsed = startIndex === endIndex
    // 首字符禁止删除
    if (
      isCollapsed &&
      elementList[startIndex].value === ZERO &&
      startIndex === 0
    ) {
      return
    }
    if (!isCollapsed) {
      this.draw.deleteElementList(
        elementList,
        startIndex + 1,
        endIndex - startIndex
      )
    } else {
      this.draw.deleteElementList(elementList, startIndex, 1)
    }
    const curIndex = isCollapsed ? startIndex - 1 : startIndex
    this.range.setRange(curIndex, curIndex)
    this.draw.render({ curIndex })
  }

  public setRange(
    startIndex: number,
    endIndex: number,
    tableId?: string,
    startTdIndex?: number,
    endTdIndex?: number,
    startTrIndex?: number,
    endTrIndex?: number
  ) {
    if (startIndex < 0 || endIndex < 0 || endIndex < startIndex) return
    this.range.setRange(
      startIndex,
      endIndex,
      tableId,
      startTdIndex,
      endTdIndex,
      startTrIndex,
      endTrIndex
    )
    const isCollapsed = startIndex === endIndex
    this.draw.render({
      curIndex: isCollapsed ? startIndex : undefined,
      isCompute: false,
      isSubmitHistory: false,
      isSetCursor: isCollapsed
    })
  }

  public replaceRange(range: IRange) {
    this.setRange(
      range.startIndex,
      range.endIndex,
      range.tableId,
      range.startTdIndex,
      range.endTdIndex,
      range.startTrIndex,
      range.endTrIndex
    )
  }

  public setPositionContext(range: IRange) {
    const { tableId, startTrIndex, startTdIndex } = range
    const elementList = this.draw.getOriginalElementList()
    if (tableId) {
      const tableElementIndex = elementList.findIndex(el => el.id === tableId)
      if (!~tableElementIndex) return
      const tableElement = elementList[tableElementIndex]
      const tr = tableElement.trList![startTrIndex!]
      const td = tr.tdList[startTdIndex!]
      this.position.setPositionContext({
        isTable: true,
        index: tableElementIndex,
        trIndex: startTrIndex,
        tdIndex: startTdIndex,
        tdId: td.id,
        trId: tr.id,
        tableId
      })
    } else {
      this.position.setPositionContext({
        isTable: false
      })
    }
  }

  public forceUpdate(options?: IForceUpdateOption) {
    const { isSubmitHistory = false } = options || {}
    this.range.clearRange()
    this.draw.render({
      isSubmitHistory,
      isSetCursor: false
    })
  }

  public blur() {
    this.range.clearRange()
    this.draw.getCursor().recoveryCursor()
  }

  public hideCursor() {
    this.draw.getCursor().recoveryCursor()
  }

  public undo() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.historyManager.undo()
  }

  public redo() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.historyManager.redo()
  }

  public painter(options: IPainterOption) {
    // 如果单击且已经有样式设置则取消设置
    if (!options.isDblclick && this.draw.getPainterStyle()) {
      this.canvasEvent.clearPainterStyle()
      return
    }
    const selection = this.range.getSelection()
    if (!selection) return
    const painterStyle: IElementStyle = {}
    selection.forEach(s => {
      const painterStyleKeys = [
        ...EDITOR_ELEMENT_STYLE_ATTR,
        ...EDITOR_ELEMENT_PARAGRAPH_STYLE_ATTR
      ]
      painterStyleKeys.forEach(p => {
        const key = p as keyof typeof ElementStyleKey
        if (painterStyle[key] === undefined) {
          Reflect.set(painterStyle, key, s[key])
        }
      })
    })
    this.draw.setPainterStyle(painterStyle, options)
  }

  public applyPainterStyle() {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    this.canvasEvent.applyPainterStyle()
  }

  public format(options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    // 选区设置或设置换行处样式
    let renderOption: IDrawOption = {}
    let changeElementList: IElement[] = []
    if (selection?.length) {
      changeElementList = selection
      renderOption = { isSetCursor: false }
    } else {
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      if (enterElement?.value === ZERO) {
        changeElementList.push(enterElement)
        renderOption = { curIndex: endIndex }
      }
    }
    if (!changeElementList.length) return
    changeElementList.forEach(el => {
      EDITOR_ELEMENT_STYLE_ATTR.forEach(attr => {
        delete el[attr]
      })
    })
    this.draw.render(renderOption)
  }

  public font(payload: string, options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    if (selection?.length) {
      selection.forEach(el => {
        el.font = payload
      })
      this.draw.render({ isSetCursor: false })
    } else {
      let isSubmitHistory = true
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      this.range.setDefaultStyle({
        font: payload
      })
      if (enterElement?.value === ZERO) {
        enterElement.font = payload
      } else {
        isSubmitHistory = false
      }
      this.draw.render({
        isSubmitHistory,
        curIndex: endIndex,
        isCompute: false
      })
    }
  }

  public size(payload: number, options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const { minSize, maxSize, defaultSize } = this.options
    if (payload < minSize || payload > maxSize) return
    // 选区设置或设置换行处样式
    let renderOption: IDrawOption = {}
    let changeElementList: IElement[] = []
    const selection = this.range.getTextLikeSelectionElementList()
    if (selection?.length) {
      changeElementList = selection
      renderOption = { isSetCursor: false }
    } else {
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      this.range.setDefaultStyle({
        size: payload
      })
      if (enterElement?.value === ZERO) {
        changeElementList.push(enterElement)
        renderOption = { curIndex: endIndex }
      } else {
        this.draw.render({
          curIndex: endIndex,
          isCompute: false,
          isSubmitHistory: false
        })
      }
    }
    if (!changeElementList.length) return
    let isExistUpdate = false
    changeElementList.forEach(el => {
      if (
        (!el.size && payload === defaultSize) ||
        (el.size && el.size === payload)
      ) {
        return
      }
      el.size = payload
      isExistUpdate = true
    })
    if (isExistUpdate) {
      this.draw.render(renderOption)
    }
  }

  public sizeAdd(options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const { defaultSize, maxSize } = this.options
    const selection = this.range.getTextLikeSelectionElementList()
    // 选区设置或设置换行处样式
    let renderOption: IDrawOption = {}
    let changeElementList: IElement[] = []
    if (selection?.length) {
      changeElementList = selection
      renderOption = { isSetCursor: false }
    } else {
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      // 设置默认样式
      const style = this.range.getDefaultStyle()
      const anchorSize = style?.size || enterElement.size || defaultSize
      this.range.setDefaultStyle({
        size: anchorSize + 2 > maxSize ? maxSize : anchorSize + 2
      })
      if (enterElement?.value === ZERO) {
        changeElementList.push(enterElement)
        renderOption = { curIndex: endIndex }
      } else {
        this.draw.render({
          curIndex: endIndex,
          isCompute: false,
          isSubmitHistory: false
        })
      }
    }
    if (!changeElementList.length) return
    let isExistUpdate = false
    changeElementList.forEach(el => {
      if (!el.size) {
        el.size = defaultSize
      }
      if (el.size >= maxSize) return
      if (el.size + 2 > maxSize) {
        el.size = maxSize
      } else {
        el.size += 2
      }
      isExistUpdate = true
    })
    if (isExistUpdate) {
      this.draw.render(renderOption)
    }
  }

  public sizeMinus(options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const { defaultSize, minSize } = this.options
    const selection = this.range.getTextLikeSelectionElementList()
    // 选区设置或设置换行处样式
    let renderOption: IDrawOption = {}
    let changeElementList: IElement[] = []
    if (selection?.length) {
      changeElementList = selection
      renderOption = { isSetCursor: false }
    } else {
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      const style = this.range.getDefaultStyle()
      const anchorSize = style?.size || enterElement.size || defaultSize
      this.range.setDefaultStyle({
        size: anchorSize - 2 < minSize ? minSize : anchorSize - 2
      })
      if (enterElement?.value === ZERO) {
        changeElementList.push(enterElement)
        renderOption = { curIndex: endIndex }
      } else {
        this.draw.render({
          curIndex: endIndex,
          isCompute: false,
          isSubmitHistory: false
        })
      }
    }
    if (!changeElementList.length) return
    let isExistUpdate = false
    changeElementList.forEach(el => {
      if (!el.size) {
        el.size = defaultSize
      }
      if (el.size <= minSize) return
      if (el.size - 2 < minSize) {
        el.size = minSize
      } else {
        el.size -= 2
      }
      isExistUpdate = true
    })
    if (isExistUpdate) {
      this.draw.render(renderOption)
    }
  }

  public bold(options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    if (selection?.length) {
      const noBoldIndex = selection.findIndex(s => !s.bold)
      selection.forEach(el => {
        el.bold = !!~noBoldIndex
      })
      this.draw.render({ isSetCursor: false })
    } else {
      let isSubmitHistory = true
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      this.range.setDefaultStyle({
        bold: !(this.range.getDefaultStyle()?.bold ?? enterElement.bold)
      })
      if (enterElement?.value === ZERO) {
        enterElement.bold = !enterElement.bold
      } else {
        isSubmitHistory = false
      }
      this.draw.render({
        isSubmitHistory,
        curIndex: endIndex,
        isCompute: false
      })
    }
  }

  public italic(options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    if (selection?.length) {
      const noItalicIndex = selection.findIndex(s => !s.italic)
      selection.forEach(el => {
        el.italic = !!~noItalicIndex
      })
      this.draw.render({ isSetCursor: false })
    } else {
      let isSubmitHistory = true
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      this.range.setDefaultStyle({
        italic: !(this.range.getDefaultStyle()?.italic ?? enterElement.italic)
      })
      if (enterElement?.value === ZERO) {
        enterElement.italic = !enterElement.italic
      } else {
        isSubmitHistory = false
      }
      this.draw.render({
        isSubmitHistory,
        curIndex: endIndex,
        isCompute: false
      })
    }
  }

  public underline(
    textDecoration?: ITextDecoration,
    options?: IRichtextOption
  ) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    if (selection?.length) {
      // 没有设置下划线、当前与之前有一个设置不存在、文本装饰不一致时重设下划线
      const isSetUnderline = selection.some(
        s =>
          !s.underline ||
          (!textDecoration && s.textDecoration) ||
          (textDecoration && !s.textDecoration) ||
          (textDecoration &&
            s.textDecoration &&
            !isObjectEqual(s.textDecoration, textDecoration))
      )
      selection.forEach(el => {
        el.underline = isSetUnderline
        if (isSetUnderline && textDecoration) {
          el.textDecoration = textDecoration
        } else {
          delete el.textDecoration
        }
      })
      this.draw.render({
        isSetCursor: false,
        isCompute: false
      })
    } else {
      let isSubmitHistory = true
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      this.range.setDefaultStyle({
        underline: !(
          this.range.getDefaultStyle()?.underline ?? enterElement?.underline
        )
      })
      if (enterElement?.value === ZERO) {
        enterElement.underline = !enterElement.underline
      } else {
        isSubmitHistory = false
      }
      this.draw.render({
        isSubmitHistory,
        curIndex: endIndex,
        isCompute: false
      })
    }
  }

  public strikeout(options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    if (selection?.length) {
      const noStrikeoutIndex = selection.findIndex(s => !s.strikeout)
      selection.forEach(el => {
        el.strikeout = !!~noStrikeoutIndex
      })
      this.draw.render({
        isSetCursor: false,
        isCompute: false
      })
    } else {
      let isSubmitHistory = true
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      this.range.setDefaultStyle({
        strikeout: !(
          this.range.getDefaultStyle()?.strikeout ?? enterElement.strikeout
        )
      })
      if (enterElement?.value === ZERO) {
        enterElement.strikeout = !enterElement.strikeout
      } else {
        isSubmitHistory = false
      }
      this.draw.render({
        isSubmitHistory,
        curIndex: endIndex,
        isCompute: false
      })
    }
  }

  public superscript(options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    if (!selection) return
    const superscriptIndex = selection.findIndex(
      s => s.type === ElementType.SUPERSCRIPT
    )
    selection.forEach(el => {
      // 取消上标
      if (~superscriptIndex) {
        if (el.type === ElementType.SUPERSCRIPT) {
          el.type = ElementType.TEXT
          delete el.actualSize
        }
      } else {
        // 设置上标
        if (
          !el.type ||
          el.type === ElementType.TEXT ||
          el.type === ElementType.SUBSCRIPT
        ) {
          el.type = ElementType.SUPERSCRIPT
        }
      }
    })
    this.draw.render({ isSetCursor: false })
  }

  public subscript(options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    if (!selection) return
    const subscriptIndex = selection.findIndex(
      s => s.type === ElementType.SUBSCRIPT
    )
    selection.forEach(el => {
      // 取消下标
      if (~subscriptIndex) {
        if (el.type === ElementType.SUBSCRIPT) {
          el.type = ElementType.TEXT
          delete el.actualSize
        }
      } else {
        // 设置下标
        if (
          !el.type ||
          el.type === ElementType.TEXT ||
          el.type === ElementType.SUPERSCRIPT
        ) {
          el.type = ElementType.SUBSCRIPT
        }
      }
    })
    this.draw.render({ isSetCursor: false })
  }

  public color(payload: string | null, options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    if (selection?.length) {
      selection.forEach(el => {
        if (payload) {
          el.color = payload
        } else {
          delete el.color
        }
      })
      this.draw.render({
        isSetCursor: false,
        isCompute: false
      })
    } else {
      let isSubmitHistory = true
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      this.range.setDefaultStyle({
        color: payload || undefined
      })
      if (enterElement?.value === ZERO) {
        if (payload) {
          enterElement.color = payload
        } else {
          delete enterElement.color
        }
      } else {
        isSubmitHistory = false
      }
      this.draw.render({
        isSubmitHistory,
        curIndex: endIndex,
        isCompute: false
      })
    }
  }

  public highlight(payload: string | null, options?: IRichtextOption) {
    const { isIgnoreDisabledRule = false } = options || {}
    const isDisabled =
      !isIgnoreDisabledRule &&
      (this.draw.isReadonly() || this.draw.isDisabled())
    if (isDisabled) return
    const selection = this.range.getSelectionElementList()
    if (selection?.length) {
      selection.forEach(el => {
        if (payload) {
          el.highlight = payload
        } else {
          delete el.highlight
        }
      })
      this.draw.render({
        isSetCursor: false,
        isCompute: false
      })
    } else {
      let isSubmitHistory = true
      const { endIndex } = this.range.getRange()
      if (!~endIndex) return
      const elementList = this.draw.getElementList()
      const enterElement = elementList[endIndex]
      this.range.setDefaultStyle({
        highlight: payload || undefined
      })
      if (enterElement?.value === ZERO) {
        if (payload) {
          enterElement.highlight = payload
        } else {
          delete enterElement.highlight
        }
      } else {
        isSubmitHistory = false
      }
      this.draw.render({
        isSubmitHistory,
        curIndex: endIndex,
        isCompute: false
      })
    }
  }

  public title(payload: TitleLevel | null) {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const elementList = this.draw.getElementList()
    // 需要改变的元素列表
    const changeElementList =
      startIndex === endIndex
        ? this.range.getRangeParagraphElementList()
        : elementList.slice(startIndex + 1, endIndex + 1)
    if (!changeElementList || !changeElementList.length) return
    // 设置值
    const titleId = getUUID()
    const titleOptions = this.draw.getOptions().title
    changeElementList.forEach(el => {
      if (!el.type && el.value === ZERO) return
      if (payload) {
        this.draw.setElementProperty(el, { level: payload, titleId })
        if (isTextLikeElement(el)) {
          this.draw.setElementProperty(el, {
            size: titleOptions[titleSizeMapping[payload]],
            bold: true
          })
        }
      } else {
        this.draw.deleteElementProperty(el, [
          'titleId',
          'title',
          'level',
          'size',
          'bold'
        ])
      }
    })
    // 光标定位
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public list(listType: ListType | null, listStyle?: ListStyle) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.draw.getListParticle().setList(listType, listStyle)
  }

  public rowFlex(payload: RowFlex) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const paragraphElementList = this.range.getRangeParagraphElementList()
    if (!paragraphElementList) return
    this.draw.setElementProperty(paragraphElementList, { rowFlex: payload })
    // 光标定位
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public direction(payload: TextDirection) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const paragraphElementList = this.range.getRangeParagraphElementList()
    if (!paragraphElementList) return
    this.draw.setElementProperty(paragraphElementList, { direction: payload })
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public getDirection(): TextDirection {
    return this.range.getDirection()
  }

  public rowMargin(payload: number) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const paragraphElementList = this.range.getRangeParagraphElementList()
    if (!paragraphElementList) return
    this.draw.setElementProperty(paragraphElementList, { rowMargin: payload })
    // 光标定位
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public spacingBefore(payload: number) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const paragraphElementList = this.range.getRangeParagraphElementList()
    if (!paragraphElementList) return
    paragraphElementList.forEach(element => {
      element.spacingBefore = payload
    })
    // 光标定位
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public spacingAfter(payload: number) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const paragraphElementList = this.range.getRangeParagraphElementList()
    if (!paragraphElementList) return
    paragraphElementList.forEach(element => {
      element.spacingAfter = payload
    })
    // 光标定位
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public indentLeft(payload: number) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const paragraphElementList = this.range.getRangeParagraphElementList()
    if (!paragraphElementList) return
    paragraphElementList.forEach(element => {
      element.indentLeft = payload
    })
    // 光标定位
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public indentRight(payload: number) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const paragraphElementList = this.range.getRangeParagraphElementList()
    if (!paragraphElementList) return
    paragraphElementList.forEach(element => {
      element.indentRight = payload
    })
    // 光标定位
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public indentFirstLine(payload: number) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const paragraphElementList = this.range.getRangeParagraphElementList()
    if (!paragraphElementList) return
    paragraphElementList.forEach(element => {
      element.indentFirstLine = payload
    })
    // 光标定位
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public setTabStops(payload: ITabStop[]) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const paragraphElementList = this.range.getRangeParagraphElementList()
    if (!paragraphElementList) return
    // 位点按位置有序；空数组清除属性。各元素独立拷贝，避免段间共享引用
    const stops = [...payload].sort((a, b) => a.position - b.position)
    paragraphElementList.forEach(element => {
      element.tabStops = stops.length
        ? stops.map(stop => ({ ...stop }))
        : undefined
    })
    // 光标定位
    const isSetCursor = startIndex === endIndex
    const curIndex = isSetCursor ? endIndex : startIndex
    this.draw.render({ curIndex, isSetCursor })
  }

  public insertTable(row: number, col: number, options?: IInsertTableOption) {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    const activeControl = this.control.getIsRangeWithinControl()
    if (activeControl) return
    this.tableOperate.insertTable(row, col, options)
  }

  public changeTableDisplay(tableDisplay: TableDisplay) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.changeTableDisplay(tableDisplay)
  }

  public insertTableTopRow() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.insertTableTopRow()
  }

  public insertTableBottomRow() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.insertTableBottomRow()
  }

  public insertTableLeftCol() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.insertTableLeftCol()
  }

  public insertTableRightCol() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.insertTableRightCol()
  }

  public deleteTableRow() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.deleteTableRow()
  }

  public deleteTableCol() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.deleteTableCol()
  }

  public deleteTable() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.deleteTable()
  }

  public mergeTableCell() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.mergeTableCell()
  }

  public cancelMergeTableCell() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.cancelMergeTableCell()
  }

  public splitVerticalTableCell() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.splitVerticalTableCell()
  }

  public splitHorizontalTableCell() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.splitHorizontalTableCell()
  }

  public tableTdVerticalAlign(payload: VerticalAlign) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableTdVerticalAlign(payload)
  }

  public tableBorderType(payload: TableBorder) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableBorderType(payload)
  }

  public tableBorderColor(payload: string) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableBorderColor(payload)
  }

  public tableTdBorderType(payload: TdBorder) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableTdBorderType(payload)
  }

  public tableTdBorderColor(payload: string) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableTdBorderColor(payload)
  }

  public tableTdBorderWidth(payload: number) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableTdBorderWidth(payload)
  }

  public tableTdSlashType(payload: TdSlash) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableTdSlashType(payload)
  }

  public tableTdBackgroundColor(payload: string) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableTdBackgroundColor(payload)
  }

  public tableAutoFitToContent() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableAutoFitToContent()
  }

  public tableAutoFitToPage() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    this.tableOperate.tableAutoFitToPage()
  }

  public tableSelectAll() {
    this.tableOperate.tableSelectAll()
  }

  public hyperlink(
    payload: Pick<IElement, 'valueList' | 'hyperlinkId' | 'url'>
  ) {
    const { valueList, url, hyperlinkId } = payload
    if (!url || !valueList?.length) return
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    const activeControl = this.control.getIsRangeWithinControl()
    if (activeControl) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    this.insertElementList([
      {
        type: ElementType.HYPERLINK,
        value: '',
        valueList,
        url,
        hyperlinkId: hyperlinkId || getUUID()
      }
    ])
  }

  public getHyperlinkRange(): [number, number] | null {
    let leftIndex = -1
    let rightIndex = -1
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return null
    const elementList = this.draw.getElementList()
    const startElement = elementList[startIndex]
    if (startElement.type !== ElementType.HYPERLINK) return null
    // 向左查找
    let preIndex = startIndex
    // 确保循环到第一个元素：避免超链接在开头
    while (preIndex >= 0) {
      const preElement = elementList[preIndex]
      if (preElement.hyperlinkId !== startElement.hyperlinkId) {
        leftIndex = preIndex + 1
        break
      }
      preIndex--
    }
    // 向右查找
    let nextIndex = startIndex + 1
    // 确保循环到最后一个元素：避免超链接在最后
    while (nextIndex <= elementList.length) {
      const nextElement = elementList[nextIndex]
      if (nextElement?.hyperlinkId !== startElement.hyperlinkId) {
        rightIndex = nextIndex - 1
        break
      }
      nextIndex++
    }
    if (!~leftIndex || !~rightIndex) return null
    return [leftIndex, rightIndex]
  }

  public deleteHyperlink() {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    // 获取超链接索引
    const hyperRange = this.getHyperlinkRange()
    if (!hyperRange) return
    const elementList = this.draw.getElementList()
    const [leftIndex, rightIndex] = hyperRange
    // 删除元素
    this.draw.deleteElementList(
      elementList,
      leftIndex,
      rightIndex - leftIndex + 1
    )
    this.draw.getHyperlinkParticle().clearHyperlinkPopup()
    // 重置画布
    const newIndex = leftIndex - 1
    this.range.setRange(newIndex, newIndex)
    this.draw.render({
      curIndex: newIndex
    })
  }

  public cancelHyperlink() {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    // 获取超链接索引
    const hyperRange = this.getHyperlinkRange()
    if (!hyperRange) return
    const elementList = this.draw.getElementList()
    const [leftIndex, rightIndex] = hyperRange
    // 删除属性
    for (let i = leftIndex; i <= rightIndex; i++) {
      const element = elementList[i]
      delete element.type
      delete element.url
      delete element.hyperlinkId
      delete element.underline
    }
    this.draw.getHyperlinkParticle().clearHyperlinkPopup()
    // 重置画布
    const { endIndex } = this.range.getRange()
    this.draw.render({
      curIndex: endIndex,
      isCompute: false
    })
  }

  public editHyperlink(payload: string) {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    // 获取超链接索引
    const hyperRange = this.getHyperlinkRange()
    if (!hyperRange) return
    const elementList = this.draw.getElementList()
    const [leftIndex, rightIndex] = hyperRange
    // 替换url
    for (let i = leftIndex; i <= rightIndex; i++) {
      const element = elementList[i]
      element.url = payload
    }
    this.draw.getHyperlinkParticle().clearHyperlinkPopup()
    // 重置画布
    const { endIndex } = this.range.getRange()
    this.draw.render({
      curIndex: endIndex,
      isCompute: false
    })
  }

  public separator(
    dashArray: number[],
    option?: { lineWidth?: number; color?: string }
  ) {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    const activeControl = this.control.getIsRangeWithinControl()
    if (activeControl) return
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return
    const elementList = this.draw.getElementList()
    let curIndex = -1
    // 光标存在分割线，则判断为修改线段逻辑
    const endElement = elementList[endIndex + 1]
    if (endElement && endElement.type === ElementType.SEPARATOR) {
      if (
        endElement.dashArray &&
        endElement.dashArray.join() === dashArray.join()
      ) {
        return
      }
      const separatorElement: IElement = {
        ...endElement,
        dashArray,
        ...option
      }
      delete separatorElement.trace
      this.draw.deleteElementList(elementList, endIndex + 1, 1)
      this.draw.getTraceParticle().markElementListInserted([separatorElement])
      this.draw.spliceElementList(elementList, endIndex + 1, 0, [
        separatorElement
      ])
      curIndex = endIndex
    } else {
      const newElement: IElement = {
        value: WRAP,
        type: ElementType.SEPARATOR,
        dashArray,
        ...option
      }
      // 从行头增加分割线
      formatElementContext(elementList, [newElement], startIndex, {
        editorOptions: this.options
      })
      if (startIndex !== 0 && elementList[startIndex].value === ZERO) {
        this.draw.spliceElementList(elementList, startIndex, 1, [newElement])
        curIndex = startIndex - 1
      } else {
        this.draw.spliceElementList(elementList, startIndex + 1, 0, [
          newElement
        ])
        curIndex = startIndex
      }
      this.draw.getTraceParticle().markElementListInserted([newElement])
    }
    this.range.setRange(curIndex, curIndex)
    this.draw.render({ curIndex })
  }

  public pageBreak() {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    const activeControl = this.control.getIsRangeWithinControl()
    if (activeControl) return
    this.insertElementList([
      {
        type: ElementType.PAGE_BREAK,
        value: WRAP
      }
    ])
  }

  public addWatermark(payload: IWatermark) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const options = this.draw.getOptions()
    const { color, size, opacity, font, gap, layer } = defaultWatermarkOption
    options.watermark.data = payload.data
    options.watermark.type = payload.type || WatermarkType.TEXT
    if (payload.width) {
      options.watermark.width = payload.width
    }
    if (payload.height) {
      options.watermark.height = payload.height
    }
    options.watermark.color = payload.color || color
    options.watermark.opacity = payload.opacity || opacity
    options.watermark.size = payload.size || size
    options.watermark.font = payload.font || font
    options.watermark.repeat = !!payload.repeat
    if (payload.numberType) {
      options.watermark.numberType = payload.numberType
    }
    options.watermark.gap = payload.gap || gap
    options.watermark.layer = payload.layer || layer
    this.draw.render({
      isSetCursor: false,
      isSubmitHistory: false,
      isCompute: false
    })
  }

  public deleteWatermark() {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const options = this.draw.getOptions()
    if (options.watermark && options.watermark.data) {
      options.watermark = { ...defaultWatermarkOption }
      this.draw.render({
        isSetCursor: false,
        isSubmitHistory: false,
        isCompute: false
      })
    }
  }

  public image(payload: IDrawImagePayload): string | null {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return null
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return null
    const imageId = payload.id || getUUID()
    const imageElement: IElement = {
      ...payload,
      id: imageId,
      type: ElementType.IMAGE
    }
    if (payload.width && payload.height) {
      this.insertElementList([imageElement])
      return imageId
    }
    // 缺宽高时先加载原始尺寸再插入
    loadImageSize(imageElement).then(() =>
      this.insertElementList([imageElement])
    )
    return imageId
  }

  public search(payload: string | null, options?: ISearchOption) {
    this.searchManager.setSearchKeyword(payload, options)
    // 搜索重绘时保留搜索框焦点，避免后续输入覆盖编辑器选区。
    this.draw.render({
      isSetCursor: false,
      isFocusSelection: false,
      isSubmitHistory: false
    })
  }

  public setSpellcheckRangeList(payload: ISpellcheckRange[] | null) {
    const shouldRender = this.draw
      .getSpellcheck()
      .setSpellcheckRangeList(payload)
    if (!shouldRender) return
    // 折叠光标原位恢复，选区则保持焦点避免选区被光标覆盖
    const cursorPosition = this.position.getCursorPosition()
    const isCollapsed = this.range.getIsCollapsed()
    this.draw.render({
      isCompute: false,
      isSubmitHistory: false,
      isSetCursor: isCollapsed && !!cursorPosition,
      curIndex: cursorPosition?.index
    })
  }

  public getSpellcheckWordList() {
    return this.draw.getSpellcheck().getSpellcheckWordList()
  }

  public searchNavigatePre() {
    const index = this.searchManager.searchNavigatePre()
    if (index === null) return
    this.draw.render({
      isSetCursor: false,
      isFocusSelection: false,
      isSubmitHistory: false,
      isCompute: false,
      isLazy: false
    })
  }

  public searchNavigateNext() {
    const index = this.searchManager.searchNavigateNext()
    if (index === null) return
    this.draw.render({
      isSetCursor: false,
      isFocusSelection: false,
      isSubmitHistory: false,
      isCompute: false,
      isLazy: false
    })
  }

  public getSearchNavigateInfo(): null | INavigateInfo {
    return this.searchManager.getSearchNavigateInfo()
  }

  public replace(payload: string, option?: IReplaceOption) {
    this.draw.getSearch().replace(payload, option)
  }

  public async print(option?: IPrintOption) {
    // 离屏渲染支持自定义data和option
    if (option?.offscreen) {
      const data = option.data ?? this.draw.getValue().data
      const options = option.options ?? this.draw.getOptions()
      const container = document.createElement('div')
      container.style.position = 'absolute'
      container.style.left = '-9999px'
      container.style.top = '0'
      container.style.visibility = 'hidden'
      document.body.append(container)
      const { default: Editor } = await import('../../index')
      let tempEditor: InstanceType<typeof Editor> | null = null
      try {
        tempEditor = new Editor(container, data, options)
        await tempEditor.command.executePrint()
      } finally {
        tempEditor?.destroy()
        container.remove()
      }
      return
    }
    const { scale, printPixelRatio, paperDirection, width, height } =
      this.options
    try {
      if (scale !== 1) {
        this.draw.setPageScale(1)
      }
      const printOptions = {
        width,
        height,
        direction: paperDirection,
        pageDirections: this.draw.getPageDirectionList(),
        iframeInfoList: this.draw.getBlockParticle().pickIframeInfo()
      }
      if (this.options.backend === BackendType.SVG) {
        const pageList = await this.draw.getSvgPageList(EditorMode.PRINT)
        await printSvg(pageList, printOptions)
      } else {
        const base64List = await this.draw.getDataURL({
          pixelRatio: printPixelRatio,
          mode: EditorMode.PRINT
        })
        await print(base64List, printOptions)
      }
    } finally {
      if (scale !== 1) {
        this.draw.setPageScale(scale)
      }
    }
  }

  public replaceImageElement(payload: string) {
    const { startIndex } = this.range.getRange()
    const elementList = this.draw.getElementList()
    const element = elementList[startIndex]
    if (!element || element.type !== ElementType.IMAGE) return
    element.value = payload
    this.draw.render({
      isSetCursor: false
    })
  }

  public saveAsImageElement() {
    const { startIndex } = this.range.getRange()
    const elementList = this.draw.getElementList()
    const element = elementList[startIndex]
    if (!element || element.type !== ElementType.IMAGE) return
    downloadFile(element.value, `${element.id!}.png`)
  }

  public setImageCrop(crop: IImageCrop) {
    const { startIndex } = this.range.getRange()
    const elementList = this.draw.getElementList()
    const element = elementList[startIndex]
    if (!element || element.type !== ElementType.IMAGE) return
    element.imgCrop = crop
    this.draw.render({
      isSetCursor: false,
      isCompute: false
    })
  }

  public setImageCaption(imgCaption: IImageCaption) {
    const { startIndex } = this.range.getRange()
    const elementList = this.draw.getElementList()
    const element = elementList[startIndex]
    if (element?.type !== ElementType.IMAGE) return
    element.imgCaption = imgCaption
    this.draw.render({
      isSetCursor: false
    })
  }

  public changeImageDisplay(element: IElement, display: ImageDisplay) {
    if (element.imgDisplay === display) return
    element.imgDisplay = display
    const { startIndex, endIndex } = this.range.getRange()
    if (
      display === ImageDisplay.SURROUND ||
      display === ImageDisplay.FLOAT_TOP ||
      display === ImageDisplay.FLOAT_BOTTOM
    ) {
      const positionList = this.position.getPositionList()
      const positionContext = this.position.getPositionContext()
      const {
        pageNo,
        coordinate: { leftTop }
      } = positionList[startIndex]
      const tablePosition = positionContext.isTable
        ? this.position.getOriginalPositionList()[positionContext.index!]
        : null
      // 表格内坐标相对表格可视原点（非独占行表格不贴行顶）
      const tableLeftTop = tablePosition
        ? getTableVisualLeftTop(
            this.draw.getOriginalElementList()[positionContext.index!],
            tablePosition
          )
        : null
      element.imgFloatPosition = {
        pageNo,
        x: tableLeftTop ? leftTop[0] - tableLeftTop[0] : leftTop[0],
        y: tableLeftTop ? leftTop[1] - tableLeftTop[1] : leftTop[1]
      }
    } else {
      delete element.imgFloatPosition
    }
    this.draw.getPreviewer().clearResizer()
    this.draw.render({
      isSetCursor: true,
      curIndex: endIndex
    })
  }

  public getImage(payload?: IGetImageOption): Promise<string[]> {
    return this.draw.getDataURL(payload)
  }

  public getOptions(): DeepRequired<IEditorOption> {
    return this.options
  }

  public getValue(options?: IGetValueOption): IEditorResult {
    return this.draw.getValue(options)
  }

  public getValueAsync(options?: IGetValueOption): Promise<IEditorResult> {
    return this.draw.getWorkerManager().getValue(options)
  }

  public getAreaValue(
    options?: IGetAreaValueOption
  ): IGetAreaValueResult | null {
    return this.draw.getArea().getAreaValue(options)
  }

  public getHTML(): IEditorHTML {
    const options = this.options
    const headerElementList = this.draw.getHeaderElementList()
    const mainElementList = this.draw.getOriginalMainElementList()
    const footerElementList = this.draw.getFooterElementList()
    return {
      header: createDomFromElementList(
        getNonDeletedElementList(headerElementList),
        options
      ).innerHTML,
      main: createDomFromElementList(
        getNonDeletedElementList(mainElementList),
        options
      ).innerHTML,
      footer: createDomFromElementList(
        getNonDeletedElementList(footerElementList),
        options
      ).innerHTML
    }
  }

  public getText(): IEditorText {
    const headerElementList = this.draw.getHeaderElementList()
    const mainElementList = this.draw.getOriginalMainElementList()
    const footerElementList = this.draw.getFooterElementList()
    return {
      header: getTextFromElementList(
        getNonDeletedElementList(headerElementList),
        { isClone: false }
      ),
      main: getTextFromElementList(getNonDeletedElementList(mainElementList), {
        isClone: false
      }),
      footer: getTextFromElementList(
        getNonDeletedElementList(footerElementList),
        { isClone: false }
      )
    }
  }

  public getWordCount(): Promise<number> {
    return this.workerManager.getWordCount()
  }

  public getCursorPosition(): IElementPosition | null {
    return this.position.getCursorPosition()
  }

  public getRemainingContentHeight(): number {
    if (!this.draw.getIsPagingMode()) return 0
    const pageRowList = this.draw.getPageRowList()
    const lastPageIndex = pageRowList.length - 1
    const rowList = pageRowList[lastPageIndex] || []
    const usedHeight = rowList.reduce(
      (pre, cur) => pre + cur.height + (cur.offsetY || 0),
      0
    )
    const height = this.draw.getHeight()
    const mainOuterHeight = this.draw.getMainOuterHeight(lastPageIndex)
    const remaining = height - (mainOuterHeight + usedHeight)
    return remaining > 0 ? remaining : 0
  }

  public computeElementListHeight(elementList: IElement[]): number {
    if (!elementList.length) return 0
    const innerWidth = this.draw.getInnerWidth()
    if (innerWidth <= 0) return 0
    const targetElementList = deepClone(elementList)
    formatElementList(targetElementList, {
      isHandleFirstElement: false,
      editorOptions: this.options
    })
    const surroundElementList = pickSurroundElementList(targetElementList)
    const rowList = this.draw.computeRowList({
      innerWidth,
      elementList: targetElementList,
      surroundElementList
    })
    return rowList.reduce(
      (pre, cur) => pre + cur.height + (cur.offsetY || 0),
      0
    )
  }

  public getRange(): IRange {
    return deepClone(this.range.getRange())
  }

  public getRangeText(): string {
    return this.range.toString()
  }

  // 查询指定选区的渲染矩形，不改变当前光标与选区
  public getRangeRects(range: IRange): RangeRect[] {
    const { startIndex, endIndex } = range
    const positionList = this.position.getPositionListByRange(range)
    if (
      !positionList.length ||
      startIndex < -1 ||
      endIndex < startIndex ||
      endIndex >= positionList.length
    ) {
      return []
    }
    if (startIndex === endIndex) {
      const position = positionList[endIndex] || positionList[0]
      const {
        coordinate: { leftTop, rightTop },
        pageNo,
        lineHeight
      } = position
      const pageOffset = this.draw.getPageOffset(pageNo, true)
      const x =
        endIndex < 0
          ? leftTop[0]
          : position.bidiLevel === undefined
            ? rightTop[0]
            : getBidiCaretX(
                position,
                range.bidiAffinity,
                positionList[endIndex + 1]
              )
      return [
        {
          x: x + pageOffset.x,
          y: leftTop[1] + pageOffset.y,
          width: 0,
          height: lineHeight
        }
      ]
    }
    const selectionPositionList = positionList.slice(
      startIndex + 1,
      endIndex + 1
    )
    return getVisualRangeRects(selectionPositionList).map(rect => {
      const { x, y, width, height, pageNo } = rect
      const pageOffset = this.draw.getPageOffset(pageNo, true)
      return {
        x: x + pageOffset.x,
        y: y + pageOffset.y,
        width,
        height
      }
    })
  }

  public getRangeContext(): RangeContext | null {
    const range = this.range.getRange()
    const { startIndex, endIndex } = range
    if (!~startIndex && !~endIndex) return null
    // 选区信息
    const isCollapsed = startIndex === endIndex && !range.isCrossRowCol
    const selectionText = this.range.toString()
    const selectionElementList = zipElementList(
      getNonDeletedElementList(this.range.getSelectionElementList() || []),
      { isClone: false }
    )
    // 元素信息
    const elementList = this.draw.getElementList()
    const startElement = pickElementAttr(
      elementList[startIndex === endIndex ? startIndex : startIndex + 1],
      {
        extraPickAttrs: ['id', 'controlComponent']
      }
    )
    const endElement = pickElementAttr(elementList[endIndex], {
      extraPickAttrs: ['id', 'controlComponent']
    })
    // 页码信息、行信息
    const rowList = this.draw.getRowList()
    const positionList = this.position.getPositionList()
    const startPosition = positionList[startIndex]
    const endPosition = positionList[endIndex]
    const startPageNo = startPosition.pageNo
    const endPageNo = endPosition.pageNo
    const startRowNo = startPosition.rowIndex
    const endRowNo = endPosition.rowIndex
    // 列信息
    const startRow = rowList[startRowNo]
    const endRow = rowList[endRowNo]
    let startColNo = 0
    let endColNo = 0
    // 以光标显示位置为准
    if (!this.draw.getCursor().getHitLineStartIndex()) {
      // 换行符不计算列数量
      startColNo =
        startRow.elementList[0]?.value === ZERO
          ? startPosition.index! - startRow.startIndex
          : startPosition.index! - startRow.startIndex + 1
    }
    // 光标闭合时列位置相同
    if (startPosition === endPosition) {
      endColNo = startColNo
    } else {
      endColNo =
        endRow.elementList[0]?.value === ZERO
          ? endPosition.index! - endRow.startIndex
          : endPosition.index! - endRow.startIndex + 1
    }

    // 坐标信息（相对编辑器书写区），与公共查询共用视觉选区算法
    const rangeRects: RangeRect[] = this.getRangeRects(range)
    // 区域信息
    const zone = this.draw.getZone().getZone()
    // 表格信息
    const { isTable, trIndex, tdIndex } = this.position.getPositionContext()
    const originTableElement = this.range.getRangeTableElement()
    const tableElement = originTableElement
      ? zipElementList([originTableElement])[0]
      : null
    // 标题信息
    let titleId: string | null = null
    let titleStartPageNo: number | null = null
    let start = startIndex
    while (start > 0) {
      const curElement = elementList[start]
      const preElement = elementList[start - 1]
      if (curElement.titleId && curElement.titleId !== preElement?.titleId) {
        titleId = curElement.titleId
        titleStartPageNo = positionList[start].pageNo
        break
      }
      start--
    }
    // 段落索引
    const startParagraphNo = getParagraphNo(elementList, startIndex)
    const endParagraphNo =
      startIndex === endIndex
        ? startParagraphNo
        : getParagraphNo(elementList, endIndex)
    return deepClone<RangeContext>({
      isCollapsed,
      startElement,
      endElement,
      startPageNo,
      endPageNo,
      startRowNo,
      endRowNo,
      startColNo,
      endColNo,
      rangeRects,
      zone,
      isTable,
      trIndex: trIndex ?? null,
      tdIndex: tdIndex ?? null,
      tableElement,
      selectionText,
      selectionElementList,
      titleId,
      titleStartPageNo,
      startParagraphNo,
      endParagraphNo
    })
  }

  public getRangeRow(): IElement[] | null {
    const rowElementList = this.range.getRangeRowElementList()
    return rowElementList
      ? zipElementList(getNonDeletedElementList(rowElementList), {
          isClone: false
        })
      : null
  }

  public getRangeParagraph(): IElement[] | null {
    const paragraphElementList = this.range.getRangeParagraphElementList()
    return paragraphElementList
      ? zipElementList(getNonDeletedElementList(paragraphElementList), {
          isClone: false
        })
      : null
  }

  public getSurroundElementList(
    option: IGetSurroundElementListOption = {}
  ): IElement[] | null {
    const { startIndex, endIndex } = this.range.getRange()
    if (!~startIndex && !~endIndex) return null
    const { direction = SurroundPosition.BEFORE, length = 1 } = option
    const elementList = this.draw.getElementList()
    // 光标位于元素startIndex与startIndex+1之间，前方向含startIndex自身
    let surroundElementList: IElement[]
    if (direction === SurroundPosition.BEFORE) {
      const end = startIndex + 1
      surroundElementList = elementList.slice(Math.max(0, end - length), end)
    } else {
      surroundElementList = elementList.slice(
        endIndex + 1,
        endIndex + 1 + length
      )
    }
    return zipElementList(getNonDeletedElementList(surroundElementList), {
      isClone: false
    })
  }

  public getKeywordRangeList(payload: string): IRange[] {
    return this.range.getKeywordRangeList(payload)
  }

  public getKeywordContext(payload: string): ISearchResultContext[] | null {
    const rangeList = this.getKeywordRangeList(payload)
    if (!rangeList.length) return null
    const searchResultContextList: ISearchResultContext[] = []
    const positionList = this.position.getOriginalPositionList()
    const elementList = this.draw.getOriginalElementList()
    for (let r = 0; r < rangeList.length; r++) {
      const range = rangeList[r]
      const { startIndex, endIndex, tableId, startTrIndex, startTdIndex } =
        range
      let keywordPositionList: IElementPosition[] = positionList
      if (range.tableId) {
        const tableElement = elementList.find(el => el.id === tableId)
        if (tableElement) {
          keywordPositionList =
            tableElement.trList?.[startTrIndex!]?.tdList?.[startTdIndex!]
              ?.positionList || []
        }
      }
      // 获取关键词始末位置
      const startPosition = deepClone(keywordPositionList[startIndex])
      const endPosition = deepClone(keywordPositionList[endIndex])
      searchResultContextList.push({
        range,
        startPosition,
        endPosition
      })
    }
    return searchResultContextList
  }

  public pageMode(payload: PageMode) {
    this.draw.setPageMode(payload)
  }

  public pageLayout(payload: PageLayout) {
    this.draw.setPageLayout(payload)
  }

  public setColumns(config: IColumnOption | null) {
    this.draw.setColumnConfig(config)
    this.draw.render({
      isSubmitHistory: false,
      isSetCursor: false
    })
  }

  public getColumns(): IColumnOption | null {
    const layout = this.draw.getColumnLayout()
    if (!layout) return null
    return {
      count: layout.count,
      gap: layout.gap,
      separator: layout.separator
    }
  }

  public pageScale(scale: number) {
    if (scale === this.options.scale) return
    this.draw.setPageScale(scale)
  }

  public pageScaleRecovery() {
    const { scale } = this.options
    if (scale !== 1) {
      this.draw.setPageScale(1)
    }
  }

  public pageScaleMinus() {
    const { scale } = this.options
    const nextScale = scale * 10 - 1
    if (nextScale >= 5) {
      this.draw.setPageScale(nextScale / 10)
    }
  }

  public pageScaleAdd() {
    const { scale } = this.options
    const nextScale = scale * 10 + 1
    if (nextScale <= 30) {
      this.draw.setPageScale(nextScale / 10)
    }
  }

  public paperSize(width: number, height: number) {
    this.draw.setPaperSize(width, height)
  }

  public paperDirection(payload: PaperDirection) {
    this.draw.setPaperDirection(payload)
  }

  public pageDirection(payload: PaperDirection | null) {
    this.draw.setPageDirection(payload)
  }

  public getPaperMargin(): number[] {
    return this.options.margins
  }

  public setPaperMargin(payload: IMargin) {
    return this.draw.setPaperMargin(payload)
  }

  public setMainBadge(payload: IBadge | null) {
    this.draw.getBadge().setMainBadge(payload)
    this.draw.render({
      isCompute: false,
      isSubmitHistory: false
    })
  }

  public setAreaBadge(payload: IAreaBadge[]) {
    this.draw.getBadge().setAreaBadgeMap(payload)
    this.draw.render({
      isCompute: false,
      isSubmitHistory: false
    })
  }

  public insertElementList(
    payload: IElement[],
    options: IInsertElementListOption = {}
  ) {
    if (!payload.length) return
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    const { isReplace = true, ignoreContextKeys } = options
    // 如果配置不替换时，需收缩选区至末尾
    if (!isReplace) {
      this.range.shrinkRange()
    }
    const cloneElementList = deepClone(payload)
    // 格式化上下文信息
    const { startIndex } = this.range.getRange()
    const elementList = this.draw.getElementList()
    formatElementContext(elementList, cloneElementList, startIndex, {
      ignoreContextKeys,
      isBreakWhenWrap: true,
      editorOptions: this.options
    })
    this.draw.insertElementList(cloneElementList, options)
  }

  public appendElementList(
    elementList: IElement[],
    options?: IAppendElementListOption
  ) {
    if (!elementList.length) return
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    const cloneElementList = deepClone(elementList)
    this.draw.appendElementList(cloneElementList, options)
  }

  public updateElementById(payload: IUpdateElementByIdOption) {
    const { id, conceptId } = payload
    if (!id && !conceptId) return
    const updateElementInfoList: {
      elementList: IElement[]
      index: number
    }[] = []
    function getElementInfoById(elementList: IElement[]) {
      let i = 0
      while (i < elementList.length) {
        const element = elementList[i]
        i++
        if (isElementTraceDeleted(element)) continue
        if (element.type === ElementType.TABLE) {
          const trList = element.trList!
          for (let r = 0; r < trList.length; r++) {
            const tr = trList[r]
            for (let d = 0; d < tr.tdList.length; d++) {
              const td = tr.tdList[d]
              getElementInfoById(td.value)
            }
          }
        }
        if (
          (!id || element.id === id) &&
          (!conceptId || element.conceptId === conceptId)
        ) {
          updateElementInfoList.push({
            elementList,
            index: i - 1
          })
        }
      }
    }
    // 优先正文再页眉页脚
    const data = [
      this.draw.getOriginalMainElementList(),
      this.draw.getHeaderElementList(),
      this.draw.getFooterElementList()
    ]
    for (const elementList of data) {
      getElementInfoById(elementList)
    }
    // 更新内容
    if (!updateElementInfoList.length) return
    const isStyleOnly = Object.keys(payload.properties).every(key =>
      EDITOR_ELEMENT_STYLE_ATTR.includes(key as keyof IElement)
    )
    for (let i = 0; i < updateElementInfoList.length; i++) {
      const { elementList, index } = updateElementInfoList[i]
      // 重新格式化元素
      const oldElement = elementList[index]
      // 纯样式更新保留原分组，避免逐字格式化拆分标题、超链接和日期
      if (
        isStyleOnly ||
        oldElement.type === ElementType.BLOCK ||
        oldElement.type === ElementType.IMAGE ||
        oldElement.type === ElementType.LATEX ||
        oldElement.type === ElementType.SHAPE
      ) {
        elementList[index] = {
          ...oldElement,
          ...payload.properties,
          type: oldElement.type
        }
      } else {
        const newElement = zipElementList(
          [
            {
              ...oldElement,
              ...payload.properties
            }
          ],
          {
            extraPickAttrs: ['id', 'controlId']
          }
        )
        // 区域上下文提取
        cloneProperty<IElement>(AREA_CONTEXT_ATTR, oldElement, newElement[0])
        formatElementList(newElement, {
          isHandleFirstElement: false,
          editorOptions: this.options
        })
        elementList[index] = newElement[0]
      }
    }
    this.draw.render({
      isSetCursor: false
    })
  }

  public deleteElementById(payload: IDeleteElementByIdOption) {
    const { id, conceptId } = payload
    if (!id && !conceptId) return
    let isExistDelete = false
    const deleteElement = (elementList: IElement[]) => {
      let i = 0
      while (i < elementList.length) {
        const element = elementList[i]
        if (element.type === ElementType.TABLE) {
          const trList = element.trList!
          for (let r = 0; r < trList.length; r++) {
            const tr = trList[r]
            for (let d = 0; d < tr.tdList.length; d++) {
              const td = tr.tdList[d]
              deleteElement(td.value)
            }
          }
        }
        if (
          (!id || element.id === id) &&
          (!conceptId || element.conceptId === conceptId)
        ) {
          isExistDelete = true
          const length = elementList.length
          this.draw.deleteElementList(elementList, i, 1, {
            isIgnoreDeletedRule: true
          })
          // 硬删除splice后下一元素滑入当前位置，i保持不变；软删除（留痕）元素保留原位才推进
          if (elementList.length === length) {
            i++
          }
          continue
        }
        i++
      }
    }
    // 优先正文再页眉页脚
    const data = [
      this.draw.getOriginalMainElementList(),
      this.draw.getHeaderElementList(),
      this.draw.getFooterElementList()
    ]
    for (const elementList of data) {
      deleteElement(elementList)
    }
    if (!isExistDelete) return
    this.draw.render({
      isSetCursor: false
    })
  }

  public getElementById(payload: IGetElementByIdOption): IElement[] {
    const { id, conceptId } = payload
    const result: IElement[] = []
    if (!id && !conceptId) return result
    const getElement = (elementList: IElement[]) => {
      let i = 0
      while (i < elementList.length) {
        const element = elementList[i]
        i++
        if (isElementTraceDeleted(element)) continue
        if (element.type === ElementType.TABLE) {
          const trList = element.trList!
          for (let r = 0; r < trList.length; r++) {
            const tr = trList[r]
            for (let d = 0; d < tr.tdList.length; d++) {
              const td = tr.tdList[d]
              getElement(td.value)
            }
          }
        }
        if (
          (id && element.id !== id) ||
          (conceptId && element.conceptId !== conceptId)
        ) {
          continue
        }
        result.push(element)
      }
    }
    const data = [
      this.draw.getHeaderElementList(),
      this.draw.getOriginalMainElementList(),
      this.draw.getFooterElementList()
    ]
    for (const elementList of data) {
      getElement(elementList)
    }
    return zipElementList(result, {
      extraPickAttrs: ['id']
    })
  }

  public setValue(payload: Partial<IEditorData>, options?: ISetValueOption) {
    this.draw.setValue(payload, options)
  }

  public removeControl(payload?: IRemoveControlOption) {
    if (payload?.id || payload?.conceptId) {
      const { id, conceptId } = payload
      let isExistRemove = false
      const remove = (elementList: IElement[]) => {
        let i = elementList.length - 1
        while (i >= 0) {
          const element = elementList[i]
          if (element.type === ElementType.TABLE) {
            const trList = element.trList!
            for (let r = 0; r < trList.length; r++) {
              const tr = trList[r]
              for (let d = 0; d < tr.tdList.length; d++) {
                const td = tr.tdList[d]
                remove(td.value)
              }
            }
          }
          i--
          if (
            !element.control ||
            (id && element.controlId !== id) ||
            (conceptId && element.control.conceptId !== conceptId)
          ) {
            continue
          }
          isExistRemove = true
          this.draw.deleteElementList(elementList, i + 1, 1, {
            isIgnoreDeletedRule: true
          })
        }
      }
      const data = [
        this.draw.getHeaderElementList(),
        this.draw.getOriginalMainElementList(),
        this.draw.getFooterElementList()
      ]
      for (const elementList of data) {
        remove(elementList)
      }
      if (isExistRemove) {
        this.draw.render({
          isSetCursor: false
        })
      }
    } else {
      const { startIndex, endIndex } = this.range.getRange()
      if (startIndex !== endIndex) return
      const elementList = this.draw.getElementList()
      const element = elementList[startIndex]
      if (!element.controlId) return
      // 删除控件
      const control = this.draw.getControl()
      const newIndex = control.removeControl(startIndex)
      if (newIndex === null) return
      // 重新渲染
      this.range.setRange(newIndex, newIndex)
      this.draw.render({
        curIndex: newIndex
      })
    }
  }

  public translate(path: string): string {
    return this.i18n.t(path)
  }

  public setLocale(payload: string) {
    this.i18n.setLocale(payload)
  }

  public getLocale(): string {
    return this.i18n.getLocale()
  }

  public getCatalog(): Promise<ICatalog | null> {
    return this.workerManager.getCatalog()
  }

  public locationCatalog(titleId: string) {
    const elementList = this.draw.getOriginalMainElementList()

    function getPosition(
      elementList: IElement[],
      titleId: string
    ): (IRange & IPositionContext) | null {
      for (let e = 0; e < elementList.length; e++) {
        const element = elementList[e]
        if (element.type === ElementType.TABLE) {
          const trList = element.trList!
          for (let r = 0; r < trList.length; r++) {
            const tr = trList[r]
            for (let d = 0; d < tr.tdList.length; d++) {
              const td = tr.tdList[d]
              const range = getPosition(td.value, titleId)
              if (range) {
                return {
                  ...range,
                  isTable: true,
                  index: e,
                  trIndex: r,
                  tdIndex: d,
                  tdId: td.id,
                  trId: tr.id,
                  tableId: element.id
                }
              }
            }
          }
        }
        // 找到标题末尾
        if (element.titleId === titleId) {
          let newIndex = e
          while (newIndex < elementList.length) {
            if (elementList[newIndex + 1]?.titleId !== titleId) {
              return {
                isTable: false,
                startIndex: newIndex,
                endIndex: newIndex
              }
            }
            newIndex++
          }
        }
      }
      return null
    }

    const context = getPosition(elementList, titleId)
    if (!context) return
    this.zone.setZone(EditorZone.MAIN)
    const {
      isTable,
      index,
      startTdIndex,
      endTdIndex,
      startTrIndex,
      endTrIndex,
      trIndex,
      tdIndex,
      tdId,
      trId,
      tableId,
      endIndex
    } = context
    this.position.setPositionContext({
      isTable,
      index,
      trIndex,
      tdIndex,
      tdId,
      trId,
      tableId
    })
    this.range.setRange(
      endIndex,
      endIndex,
      tableId,
      startTdIndex,
      endTdIndex,
      startTrIndex,
      endTrIndex
    )
    this.draw.render({
      curIndex: endIndex,
      isCompute: false,
      isSubmitHistory: false
    })
  }

  public wordTool() {
    if (this.draw.isReadonly()) return
    const elementList = this.draw.getMainElementList()
    let isApply = false
    let isLineStart = false
    for (let i = 0; i < elementList.length; i++) {
      const element = elementList[i]
      if (isElementTraceDeleted(element)) continue
      // 删除空行、行首空格
      if (isLineStart && (element.value === ZERO || element.value === NBSP)) {
        const mode = element.area?.mode ?? this.draw.getMode()
        if (mode === EditorMode.READONLY) continue
        const length = elementList.length
        const deleted = this.draw.deleteElementList(elementList, i)
        if (elementList.length < length) i--
        else if (!deleted.length) continue
        isApply = true
      } else {
        isLineStart = element.value === ZERO
      }
    }
    if (!isApply) {
      // 避免输入框光标丢失
      const isCollapsed = this.range.getIsCollapsed()
      this.draw.getCursor().drawCursor({
        isShow: isCollapsed
      })
    } else {
      this.draw.render({
        isSetCursor: false
      })
    }
  }

  public setHTML(payload: Partial<IEditorHTML>) {
    const { header, main, footer } = payload
    const innerWidth = this.draw.getOriginalInnerWidth()
    // 不设置值时数据为undefined，避免覆盖当前数据
    const getElementList = (htmlText?: string) =>
      htmlText !== undefined
        ? getElementListByHTML(htmlText, {
            innerWidth
          })
        : undefined
    this.setValue({
      header: getElementList(header),
      main: getElementList(main),
      footer: getElementList(footer)
    })
  }

  public setGroup(): string | null {
    return this.draw.getGroup().setGroup()
  }

  public deleteGroup(groupId: string) {
    this.draw.getGroup().deleteGroup(groupId)
  }

  public getGroupIds(): Promise<string[]> {
    return this.draw.getWorkerManager().getGroupIds()
  }

  public getGroupRectList(groupId: string): RangeRect[] | null {
    const elementList = this.draw.getOriginalMainElementList()
    const context = this.draw
      .getGroup()
      .getContextByGroupId(elementList, groupId)
    if (!context) return null
    const { isTable, endIndex } = context
    // 组所在的元素列表（主体或表格单元格内）
    const td = isTable
      ? this.position.getTableTdByContext(elementList, context)
      : null
    const groupElementList = td?.value ?? elementList
    // 组的起始索引
    let startIndex = endIndex
    while (
      startIndex > 0 &&
      groupElementList[startIndex - 1]?.groupIds?.includes(groupId)
    ) {
      startIndex--
    }
    // 组的位置信息列表
    const positionList = isTable
      ? td?.positionList || []
      : this.position.getOriginalMainPositionList()
    const groupPositionList = positionList.slice(startIndex, endIndex + 1)
    if (!groupPositionList.length) return null
    // 坐标信息（相对编辑器书写区，与 getRangeContext 的 rangeRects 坐标基准一致），
    // 跨行/跨页拆分为多个矩形
    const rectList: RangeRect[] = []
    let currentRowNo: number | null = null
    let currentPageNo: number | null = null
    let currentX = 0
    let rect: RangeRect | null = null
    for (let p = 0; p < groupPositionList.length; p++) {
      const {
        rowNo,
        pageNo,
        coordinate: { leftTop, rightTop },
        lineHeight
      } = groupPositionList[p]
      if (currentRowNo !== rowNo || currentPageNo !== pageNo) {
        if (rect) {
          rectList.push(rect)
        }
        const pageOffset = this.draw.getPageOffset(pageNo, true)
        rect = {
          x: leftTop[0] + pageOffset.x,
          y: leftTop[1] + pageOffset.y,
          width: rightTop[0] - leftTop[0],
          height: lineHeight
        }
        currentRowNo = rowNo
        currentPageNo = pageNo
        currentX = leftTop[0]
      } else {
        rect!.width = rightTop[0] - currentX
      }
    }
    if (rect) {
      rectList.push(rect)
    }
    return rectList
  }

  public locationGroup(groupId: string) {
    const elementList = this.draw.getOriginalMainElementList()
    const context = this.draw
      .getGroup()
      .getContextByGroupId(elementList, groupId)
    if (!context) return
    this.zone.setZone(EditorZone.MAIN)
    const { startIndex, endIndex, ...positionContext } = context
    this.position.setPositionContext(positionContext)
    this.range.setRange(startIndex, endIndex)
    this.draw.render({
      curIndex: endIndex,
      isCompute: false,
      isSubmitHistory: false
    })
  }

  public setZone(zone: EditorZone) {
    this.draw.getZone().setZone(zone)
  }

  public getControlValue(
    payload: IGetControlValueOption
  ): IGetControlValueResult | null {
    return this.draw.getControl().getValueById(payload)
  }

  public setControlValue(payload: ISetControlValueOption) {
    this.draw.getControl().setValueListById([payload])
  }

  public setControlValueList(payload: ISetControlValueOption[]) {
    this.draw.getControl().setValueListById(payload)
  }

  public setControlExtension(payload: ISetControlExtensionOption) {
    this.draw.getControl().setExtensionListById([payload])
  }

  public setControlExtensionList(payload: ISetControlExtensionOption[]) {
    this.draw.getControl().setExtensionListById(payload)
  }

  public setControlProperties(payload: ISetControlProperties) {
    this.draw.getControl().setPropertiesListById([payload])
  }

  public setControlPropertiesList(payload: ISetControlProperties[]) {
    this.draw.getControl().setPropertiesListById(payload)
  }

  public updateRuleContext(payload: RuleContext) {
    this.draw.getCascadeManager().updateRuleContext(payload)
  }

  public validate(payload?: IValidateOption): IControlValidateResult[] {
    return this.draw.getValidate().execute(payload)
  }

  public clearValidate() {
    this.draw.getValidate().clearHighlight()
  }

  public setControlHighlight(payload: ISetControlHighlightOption) {
    this.draw.getControl().setHighlightList(payload)
    this.draw.render({
      isSubmitHistory: false
    })
  }

  public setBackend(payload: BackendType): void {
    this.draw.setBackend(payload)
  }

  public updateOptions(payload: IUpdateOption) {
    const newOption = mergeOption(payload)
    Object.entries(newOption).forEach(([key, value]) => {
      Reflect.set(this.options, key, value)
    })
    this.forceUpdate()
  }

  public getControlList(): IElement[] {
    return this.draw.getControl().getList()
  }

  public locationControl(controlId: string, options?: ILocationControlOption) {
    function location(
      elementList: IElement[],
      zone: EditorZone
    ): ILocationPosition | null {
      let i = 0
      while (i < elementList.length) {
        const element = elementList[i]
        i++
        if (isElementTraceDeleted(element)) continue
        if (element.type === ElementType.TABLE) {
          const trList = element.trList!
          for (let r = 0; r < trList.length; r++) {
            const tr = trList[r]
            for (let d = 0; d < tr.tdList.length; d++) {
              const td = tr.tdList[d]
              const locationContext = location(td.value, zone)
              if (locationContext) {
                const { tablePath = [] } = locationContext.positionContext
                tablePath.unshift({
                  index: i - 1,
                  trIndex: r,
                  tdIndex: d,
                  tdId: td.id,
                  trId: tr.id,
                  tableId: element.id
                })
                return {
                  ...locationContext,
                  positionContext: {
                    ...tablePath.at(-1),
                    isTable: true,
                    index: i - 1,
                    tablePath
                  }
                }
              }
            }
          }
        }
        if (element?.controlId !== controlId) continue
        let curIndex = i - 1
        if (options?.position === LocationPosition.OUTER_AFTER) {
          // 控件外面最后
          if (
            !(
              element.controlComponent === ControlComponent.POSTFIX &&
              elementList[i + 1]?.controlComponent !==
                ControlComponent.POST_TEXT
            )
          ) {
            continue
          }
        } else if (options?.position === LocationPosition.OUTER_BEFORE) {
          // 控件外面最前
          curIndex -= 1
        } else if (options?.position === LocationPosition.AFTER) {
          // 控件内部最后
          curIndex -= 1
          if (
            element.controlComponent !== ControlComponent.PLACEHOLDER &&
            element.controlComponent !== ControlComponent.POSTFIX &&
            element.controlComponent !== ControlComponent.POST_TEXT
          ) {
            continue
          }
        } else {
          // 控件内部最前（默认）
          if (
            (element.controlComponent !== ControlComponent.PREFIX &&
              element.controlComponent !== ControlComponent.PRE_TEXT) ||
            elementList[i]?.controlComponent === ControlComponent.PREFIX ||
            elementList[i]?.controlComponent === ControlComponent.PRE_TEXT
          ) {
            continue
          }
        }
        return {
          zone,
          range: {
            startIndex: curIndex,
            endIndex: curIndex
          },
          positionContext: {
            isTable: false
          }
        }
      }
      return null
    }
    const data = [
      {
        zone: EditorZone.HEADER,
        elementList: this.draw.getHeaderElementList()
      },
      {
        zone: EditorZone.MAIN,
        elementList: this.draw.getOriginalMainElementList()
      },
      {
        zone: EditorZone.FOOTER,
        elementList: this.draw.getFooterElementList()
      }
    ]
    for (const context of data) {
      const locationContext = location(context.elementList, context.zone)
      if (locationContext) {
        // 设置区域、上下文、光标信息
        this.setZone(locationContext.zone)
        this.position.setPositionContext(locationContext.positionContext)
        this.range.replaceRange(locationContext.range)
        this.draw.render({
          curIndex: locationContext.range.startIndex,
          isCompute: false,
          isSubmitHistory: false
        })
        break
      }
    }
  }

  public insertControl(payload: IElement) {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    const cloneElement = deepClone(payload)
    // 格式化上下文信息
    const { startIndex } = this.range.getRange()
    const elementList = this.draw.getElementList()
    // 仅允许 TEXT 控件作为外层嵌套其他控件
    const anchorElement = elementList[startIndex]
    if (
      anchorElement?.controlId &&
      anchorElement.control?.type !== ControlType.TEXT &&
      cloneElement.type === ElementType.CONTROL &&
      elementList[startIndex + 1]?.controlId === anchorElement.controlId
    ) {
      return
    }
    const copyElement = getAnchorElement(elementList, startIndex)
    if (!copyElement) return
    const cloneAttr = [
      ...TABLE_CONTEXT_ATTR,
      ...EDITOR_ROW_ATTR,
      ...LIST_CONTEXT_ATTR,
      ...AREA_CONTEXT_ATTR
    ]
    cloneProperty<IElement>(cloneAttr, copyElement, cloneElement)
    // 插入控件
    this.draw.insertElementList([cloneElement])
  }

  public jumpControl(payload?: { direction?: MoveDirection }) {
    this.draw.getControl().initNextControl({
      direction: payload?.direction
    })
  }

  public getContainer(): HTMLDivElement {
    return this.draw.getContainer()
  }

  public getTitleValue(
    payload: IGetTitleValueOption
  ): IGetTitleValueResult | null {
    const { conceptId } = payload
    const result: IGetTitleValueResult = []
    const getValue = (elementList: IElement[], zone: EditorZone) => {
      let i = 0
      while (i < elementList.length) {
        const element = elementList[i]
        i++
        if (element.type === ElementType.TABLE) {
          const trList = element.trList!
          for (let r = 0; r < trList.length; r++) {
            const tr = trList[r]
            for (let d = 0; d < tr.tdList.length; d++) {
              const td = tr.tdList[d]
              getValue(td.value, zone)
            }
          }
        }
        if (isElementTraceDeleted(element)) continue
        if (element?.title?.conceptId !== conceptId) continue
        // 先查找到标题，后循环至同级或上级标题处停止
        const valueList: IElement[] = []
        for (; i < elementList.length; i++) {
          const nextElement = elementList[i]
          if (element.titleId === nextElement.titleId) continue
          if (
            nextElement.level &&
            !isElementTraceDeleted(nextElement) &&
            titleOrderNumberMapping[nextElement.level] <=
              titleOrderNumberMapping[element.level!]
          ) {
            break
          }
          valueList.push(nextElement)
        }
        const nonDeletedValueList = getNonDeletedElementList(valueList)
        result.push({
          ...element.title!,
          value: getTextFromElementList(nonDeletedValueList),
          elementList: zipElementList(nonDeletedValueList, { isClone: false }),
          zone
        })
      }
    }
    const data = [
      {
        zone: EditorZone.HEADER,
        elementList: this.draw.getHeaderElementList()
      },
      {
        zone: EditorZone.MAIN,
        elementList: this.draw.getOriginalMainElementList()
      },
      {
        zone: EditorZone.FOOTER,
        elementList: this.draw.getFooterElementList()
      }
    ]
    for (const { zone, elementList } of data) {
      getValue(elementList, zone)
    }
    return result
  }

  public getPositionContextByEvent(
    evt: MouseEvent,
    options: IPositionContextByEventOption = {}
  ): IPositionContextByEventResult | null {
    const pointer = getPagePointer(evt, this.draw.getPageContainer())
    if (!pointer) return null
    const { isMustDirectHit = true } = options
    const positionContext = this.position.getPositionByXY({
      x: pointer.x,
      y: pointer.y,
      pageNo: pointer.pageNo
    })
    const {
      isDirectHit,
      isTable,
      index,
      trIndex,
      tdIndex,
      tdValueIndex,
      zone
    } = positionContext
    // 非直接命中或选区不一致时返回空值
    if (
      (isMustDirectHit && !isDirectHit) ||
      (zone && zone !== this.zone.getZone())
    ) {
      return null
    }
    // 命中元素信息
    let tableInfo: ITableInfoByEvent | null = null
    let element: IElement | null = null
    const elementList = this.draw.getOriginalElementList()
    let position: IElementPosition | null = null
    const positionList = this.position.getOriginalPositionList()
    if (isTable) {
      const td = elementList[index!].trList?.[trIndex!].tdList[tdIndex!]
      element = td?.value[tdValueIndex!] || null
      position = td?.positionList?.[tdValueIndex!] || null
      tableInfo = {
        element: elementList[index!],
        trIndex: trIndex!,
        tdIndex: tdIndex!
      }
    } else {
      element = elementList[index] || null
      position = positionList[index] || null
    }
    // 元素包围信息
    let rangeRect: RangeRect | null = null
    if (position) {
      const {
        pageNo,
        coordinate: { leftTop, rightTop },
        lineHeight
      } = position
      const pageOffset = this.draw.getPageOffset(pageNo, true)
      rangeRect = {
        x: leftTop[0] + pageOffset.x,
        y: leftTop[1] + pageOffset.y,
        width: rightTop[0] - leftTop[0],
        height: lineHeight
      }
    }
    return {
      pageNo: pointer.pageNo,
      element,
      rangeRect,
      tableInfo
    }
  }

  public insertTitle(payload: IElement) {
    const isDisabled = this.draw.isReadonly() || this.draw.isDisabled()
    if (isDisabled) return
    const cloneElement = deepClone(payload)
    // 格式化上下文信息
    const { startIndex } = this.range.getRange()
    const elementList = this.draw.getElementList()
    const copyElement = getAnchorElement(elementList, startIndex)
    if (!copyElement) return
    const cloneAttr = [
      ...TABLE_CONTEXT_ATTR,
      ...EDITOR_ROW_ATTR,
      ...LIST_CONTEXT_ATTR,
      ...AREA_CONTEXT_ATTR
    ]
    cloneElement.valueList?.forEach(valueItem => {
      cloneProperty<IElement>(cloneAttr, copyElement, valueItem)
    })
    // 插入标题
    this.draw.insertElementList([cloneElement])
  }

  public focus(payload?: IFocusOption) {
    const {
      position = LocationPosition.AFTER,
      isMoveCursorToVisible = true,
      rowNo,
      range
    } = payload || {}
    let curIndex = -1
    if (range) {
      // 根据选区定位
      this.range.replaceRange(range)
      curIndex =
        position === LocationPosition.BEFORE ? range.startIndex : range.endIndex
    } else if (isNumber(rowNo)) {
      // 根据行号定位
      const row = this.draw.getRowList()[rowNo]
      if (!row) return
      curIndex =
        position === LocationPosition.BEFORE
          ? row.startIndex
          : row.startIndex + row.elementList.length - 1
      this.range.setRange(curIndex, curIndex)
    } else {
      // 默认文档首尾
      curIndex =
        position === LocationPosition.BEFORE
          ? 0
          : this.draw.getOriginalMainElementList().length - 1
      this.range.setRange(curIndex, curIndex)
    }
    // 光标存在且闭合时定位
    const renderParams: IDrawOption = {
      isCompute: false,
      isSetCursor: false,
      isSubmitHistory: false
    }
    if (isMoveCursorToVisible && ~curIndex && this.range.getIsCollapsed()) {
      renderParams.curIndex = curIndex
      renderParams.isSetCursor = true
    }
    this.draw.render(renderParams)
  }

  public insertArea(payload: IInsertAreaOption) {
    return this.draw.getArea().insertArea(payload)
  }

  public insertFootnote(payload: IInsertFootnoteOption) {
    return this.draw.getFootnote().insertFootnote(payload)
  }

  public setFootnoteValue(payload: ISetFootnoteValueOption) {
    return this.draw.getFootnote().setFootnoteValue(payload)
  }

  public getFootnoteValue(payload: IGetFootnoteValueOption) {
    return this.draw.getFootnote().getFootnoteValue(payload)
  }

  public locationFootnote(id: string, options?: ILocationFootnoteOption) {
    return this.draw.getFootnote().locationFootnote(id, options)
  }

  public insertTextBox(payload: IInsertTextBoxOption = {}) {
    return this.draw.getTextBox().insertTextBox(payload)
  }

  public setTextBoxValue(payload: ISetTextBoxValueOption) {
    this.draw.getTextBox().setTextBoxValue(payload)
  }

  public getTextBoxValue(payload: IGetTextBoxValueOption) {
    return this.draw.getTextBox().getTextBoxValue(payload)
  }

  public setTextBoxProperties(payload: ISetTextBoxPropertiesOption) {
    this.draw.getTextBox().setTextBoxProperties(payload)
  }

  public locationTextBox(id: string, options?: ILocationTextBoxOption) {
    this.draw.getTextBox().locationTextBox(id, options)
  }

  public deleteTextBox() {
    this.draw.getTextBox().deleteTextBox()
  }

  public insertShape(payload: IInsertShapeOption) {
    return this.draw.getShape().insertShape(payload)
  }

  public startShape(type: ShapeType | string) {
    return this.draw.getShape().startShape(type)
  }

  public setShapeProperties(payload: ISetShapePropertiesOption) {
    this.draw.getShape().setShapeProperties(payload)
  }

  public locationShape(id: string, options?: ILocationShapeOption) {
    this.draw.getShape().locationShape(id, options)
  }

  public deleteShape() {
    this.draw.getShape().deleteShape()
  }

  public changeShapeDisplay(element: IElement, display: ImageDisplay) {
    if (element.shapeDisplay === display) return
    element.shapeDisplay = display
    // 切换为浮动模式时，以锚点当前位置作为浮动起点
    if (
      display === ImageDisplay.FLOAT_TOP ||
      display === ImageDisplay.FLOAT_BOTTOM
    ) {
      const { scale } = this.options
      const index = this.draw.getOriginalElementList().indexOf(element)
      const position = this.position.getOriginalPositionList()[index]
      const [x, y] = position?.coordinate.leftTop || [0, 0]
      element.shape!.x = x / scale
      element.shape!.y = (y + (position?.ascent || 0)) / scale
    }
    this.draw.render({ isSetCursor: false })
  }

  public setAreaValue(payload: ISetAreaValueOption) {
    return this.draw.getArea().setAreaValue(payload)
  }

  public setAreaProperties(payload: ISetAreaPropertiesOption) {
    this.draw.getArea().setAreaProperties(payload)
  }

  public deleteArea(options?: IDeleteAreaOption) {
    this.draw.getArea().deleteArea(options)
  }

  public locationArea(areaId: string, options?: ILocationAreaOption) {
    // 区域在最后时，如果后面没有元素是否追加换行符
    if (
      options?.isAppendLastLineBreak &&
      options?.position === LocationPosition.OUTER_AFTER
    ) {
      const elementList = this.draw.getOriginalMainElementList()
      if (elementList[elementList.length - 1].areaId === areaId) {
        this.draw.appendElementList(
          [
            {
              value: ZERO
            }
          ],
          {
            isSubmitHistory: false
          }
        )
      }
    }
    // 获取区域位置
    const context = this.draw.getArea().getContextByAreaId(areaId, options)
    if (!context) return
    const {
      range: { endIndex }
    } = context
    this.position.setPositionContext({
      isTable: false
    })
    this.range.setRange(endIndex, endIndex)
    this.draw.render({
      curIndex: endIndex,
      isSetCursor: true,
      isCompute: false,
      isSubmitHistory: false
    })
  }

  // 清空涂鸦信息
  public clearGraffiti() {
    this.draw.getGraffiti().clear()
    // 涂鸦模式下重新渲染
    if (this.draw.isGraffitiMode()) {
      this.draw.render({
        isCompute: false,
        isSetCursor: false,
        isSubmitHistory: false
      })
    }
  }

  // 切换留痕记录开关；payload 省略时切换当前状态
  public toggleTrace(payload?: boolean) {
    const next =
      payload === undefined ? this.draw.getOptions().trace.disabled : payload
    this.draw.setTraceEnabled(next)
  }

  // 对比两个版本的文档数据，切换到留痕模式展示内容差异
  public compare(payload: IComparePayload) {
    // 缺省取当前编辑器内容时先清洗：剔除软删除元素、剥离留痕记录，保证幂等
    const newData =
      payload.newData ?? getNonTraceElementList(this.getValue().data.main)
    const merged = compareElementList(payload.oldData, newData)
    this.draw.setValue({ main: merged })
    this.draw.setMode(EditorMode.TRACE)
  }

  // 切换标尺显示；payload 省略时切换当前状态
  public toggleRuler(payload?: boolean) {
    const next =
      payload === undefined ? this.draw.getOptions().ruler.disabled : payload
    this.draw.setRulerEnabled(next)
  }
}
