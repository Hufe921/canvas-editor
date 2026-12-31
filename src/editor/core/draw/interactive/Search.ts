import { ZERO } from '../../../dataset/constant/Common'
import { TEXTLIKE_ELEMENT_TYPE } from '../../../dataset/constant/Element'
import { AreaMode } from '../../../dataset/enum/Area'
import { ControlComponent, ControlType } from '../../../dataset/enum/Control'
import { EditorContext, EditorMode } from '../../../dataset/enum/Editor'
import { ElementType } from '../../../dataset/enum/Element'
import { IEditorOption } from '../../../interface/Editor'
import { IElement, IElementPosition } from '../../../interface/Element'
import {
  IReplaceOption,
  ISearchOption,
  ISearchResult,
  ISearchResultRestArgs
} from '../../../interface/Search'
import {
  getUUID,
  isNumber,
  normalizeLineBreak,
  splitText
} from '../../../utils'
import { Position } from '../../position/Position'
import { RangeManager } from '../../range/RangeManager'
import type { IRenderContext } from '../../render/model/RenderContext'
import { Draw } from '../Draw'

export interface INavigateInfo {
  index: number
  count: number
}

export class Search {
  private draw: Draw
  private options: Required<IEditorOption>
  private position: Position
  private range: RangeManager
  private searchScope?: { elements: IElement[]; start: number; end: number }
  private searchKeyword: string | null
  private searchNavigateIndex: number | null
  private searchOptions: ISearchOption | null
  private searchMatchList: ISearchResult[]

  constructor(draw: Draw) {
    this.draw = draw
    this.options = draw.getOptions()
    this.position = draw.getPosition()
    this.range = draw.getRange()
    this.searchNavigateIndex = null
    this.searchOptions = null
    this.searchKeyword = null
    this.searchMatchList = []
  }

  public getSearchKeyword(): string | null {
    return this.searchKeyword
  }

  public setSearchKeyword(payload: string | null, options?: ISearchOption) {
    this.searchKeyword = payload
    this.searchScope = undefined
    this.searchMatchList = []
    this.searchNavigateIndex = null
    this.searchOptions = options || null
  }

  private getSearchMatchGroupStartIndex(index: number): number | null {
    const searchMatch = this.searchMatchList[index]
    if (!searchMatch) return null
    let groupStartIndex = index
    while (
      groupStartIndex > 0 &&
      this.searchMatchList[groupStartIndex - 1].groupId === searchMatch.groupId
    ) {
      groupStartIndex--
    }
    return groupStartIndex
  }

  public searchNavigatePre(): number | null {
    if (!this.searchMatchList.length || !this.searchKeyword) return null
    if (this.searchNavigateIndex === null) {
      this.searchNavigateIndex = 0
    } else {
      let index = this.searchNavigateIndex - 1
      let isExistPre = false
      const searchNavigateId =
        this.searchMatchList[this.searchNavigateIndex].groupId
      while (index >= 0) {
        const match = this.searchMatchList[index]
        if (searchNavigateId !== match.groupId) {
          isExistPre = true
          this.searchNavigateIndex = this.getSearchMatchGroupStartIndex(index)
          break
        }
        index--
      }
      if (!isExistPre) {
        const lastSearchMatch =
          this.searchMatchList[this.searchMatchList.length - 1]
        if (lastSearchMatch.groupId === searchNavigateId) return null
        this.searchNavigateIndex = this.getSearchMatchGroupStartIndex(
          this.searchMatchList.length - 1
        )
      }
    }
    return this.searchNavigateIndex
  }

  public searchNavigateNext(): number | null {
    if (!this.searchMatchList.length || !this.searchKeyword) return null
    if (this.searchNavigateIndex === null) {
      this.searchNavigateIndex = 0
    } else {
      let index = this.searchNavigateIndex + 1
      let isExistNext = false
      const searchNavigateId =
        this.searchMatchList[this.searchNavigateIndex].groupId
      while (index < this.searchMatchList.length) {
        const match = this.searchMatchList[index]
        if (searchNavigateId !== match.groupId) {
          isExistNext = true
          this.searchNavigateIndex = index
          break
        }
        index++
      }
      if (!isExistNext) {
        const firstSearchMatch = this.searchMatchList[0]
        if (firstSearchMatch.groupId === searchNavigateId) return null
        this.searchNavigateIndex = 0
      }
    }
    return this.searchNavigateIndex
  }

  public searchNavigateScrollIntoView(position: IElementPosition) {
    const {
      coordinate: { leftTop, leftBottom, rightTop },
      pageNo
    } = position
    const { x: pageLeft, y: preY } = this.draw.getPageOffset(pageNo)
    // 创建定位锚点
    const anchor = document.createElement('div')
    anchor.style.position = 'absolute'
    // 扩大搜索词尺寸，使可视范围更广
    const ANCHOR_OVERFLOW_SIZE = 50
    anchor.style.width = `${rightTop[0] - leftTop[0] + ANCHOR_OVERFLOW_SIZE}px`
    anchor.style.height = `${
      leftBottom[1] - leftTop[1] + ANCHOR_OVERFLOW_SIZE
    }px`
    anchor.style.left = `${leftTop[0] + pageLeft}px`
    anchor.style.top = `${leftTop[1] + preY}px`
    this.draw.getContainer().append(anchor)
    // 移动到可视范围
    anchor.scrollIntoView(false)
    anchor.remove()
  }

  public getSearchNavigateIndexList() {
    if (this.searchNavigateIndex === null || !this.searchKeyword) return []
    const searchNavigate = this.searchMatchList[this.searchNavigateIndex]
    if (!searchNavigate) return []
    const indexList: number[] = []
    let index = this.searchNavigateIndex
    while (
      index < this.searchMatchList.length &&
      this.searchMatchList[index].groupId === searchNavigate.groupId
    ) {
      indexList.push(index)
      index++
    }
    return indexList
  }

  public getSearchMatchList(): ISearchResult[] {
    return this.searchMatchList
  }

  public getSearchNavigateInfo(): null | INavigateInfo {
    if (!this.searchKeyword || !this.searchMatchList.length) return null
    const searchNavigateId =
      this.searchNavigateIndex !== null
        ? this.searchMatchList[this.searchNavigateIndex]?.groupId
        : null
    let index = 0
    let count = 0
    let groupId = null
    for (let s = 0; s < this.searchMatchList.length; s++) {
      const match = this.searchMatchList[s]
      if (groupId === match.groupId) continue
      groupId = match.groupId
      count += 1
      if (searchNavigateId === groupId) {
        index = count
      }
    }
    return {
      index,
      count
    }
  }

  public getMatchList(
    payload: string,
    originalElementList: IElement[],
    options: ISearchOption = {}
  ): ISearchResult[] {
    if (!payload) return []
    const { isRegEnable, isIgnoreCase = true } = options
    const keyword =
      !isRegEnable && isIgnoreCase ? payload.toLocaleLowerCase() : payload
    let pattern: RegExp
    try {
      const source = isRegEnable
        ? payload
        : keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      pattern = new RegExp(source, isRegEnable && isIgnoreCase ? 'giu' : 'gu')
    } catch {
      return []
    }

    const searchMatchList: ISearchResult[] = []
    // 分组
    const elementListGroup: {
      type: EditorContext
      elementList: IElement[]
      index: number
    }[] = []
    const originalElementListLength = originalElementList.length
    // 查找表格所在位置
    const tableIndexList = []
    const traceParticle = this.draw.getTraceParticle()
    for (let e = 0; e < originalElementListLength; e++) {
      const element = originalElementList[e]
      if (element.type === ElementType.TABLE) {
        tableIndexList.push(e)
      }
    }
    let i = 0
    let elementIndex = 0
    while (elementIndex < originalElementListLength) {
      const endIndex = tableIndexList[i] ?? originalElementListLength
      const pageElement = originalElementList.slice(elementIndex, endIndex)
      if (pageElement.length) {
        elementListGroup.push({
          index: elementIndex,
          type: EditorContext.PAGE,
          elementList: pageElement
        })
      }
      const tableElement = originalElementList[endIndex]
      if (
        tableElement &&
        !options.isLimitSelection &&
        !tableElement.hide &&
        !tableElement.area?.hide &&
        !tableElement.control?.hide &&
        !traceParticle.isTraceHidden(tableElement)
      ) {
        elementListGroup.push({
          index: endIndex,
          type: EditorContext.TABLE,
          elementList: [tableElement]
        })
      }
      elementIndex = endIndex + 1
      i++
    }
    // 搜索文本
    function searchClosure(
      type: EditorContext,
      elementList: IElement[],
      restArgs?: ISearchResultRestArgs
    ) {
      const valueList = elementList.map(e =>
        (!e.type || TEXTLIKE_ELEMENT_TYPE.includes(e.type)) &&
        e.controlComponent !== ControlComponent.CHECKBOX &&
        e.controlComponent !== ControlComponent.RADIO &&
        !e.hide &&
        !e.control?.hide &&
        !e.area?.hide &&
        !traceParticle.isTraceHidden(e)
          ? e.value
          : ZERO
      )
      const shouldLowerCase = !isRegEnable && isIgnoreCase
      const normalizedValueList = valueList.map(value =>
        shouldLowerCase ? value.toLocaleLowerCase() : value
      )
      const text = normalizedValueList.join('')
      // 按实际参与搜索的文本长度建立元素索引映射
      const elementIndexList: number[] = []
      normalizedValueList.forEach((value, index) => {
        for (let i = 0; i < value.length; i++) {
          elementIndexList.push(index)
        }
      })
      // 图片、换行和隐藏内容是搜索边界，不能被正则匹配或删除。
      let offset = 0
      let nextIndex = 0
      for (const segment of text.split(ZERO)) {
        for (const match of segment.matchAll(pattern)) {
          const start = offset + match.index
          const firstIndex = elementIndexList[start]
          // 一个表情或组合字符可能包含多个码点，只处理一次。
          if (!match[0] || firstIndex < nextIndex) continue
          nextIndex = elementIndexList[start + match[0].length - 1] + 1
          const groupId = getUUID()
          for (let index = firstIndex; index < nextIndex; index++) {
            searchMatchList.push({
              type,
              index: index + (restArgs?.startIndex || 0),
              groupId,
              ...restArgs
            })
          }
        }
        offset += segment.length + 1
      }
    }
    for (let e = 0; e < elementListGroup.length; e++) {
      const group = elementListGroup[e]
      if (group.type === EditorContext.TABLE) {
        const tableElement = group.elementList[0]
        for (let t = 0; t < tableElement.trList!.length; t++) {
          const tr = tableElement.trList![t]
          for (let d = 0; d < tr.tdList.length; d++) {
            const td = tr.tdList[d]
            const restArgs: ISearchResultRestArgs = {
              tableId: tableElement.id,
              tableIndex: group.index,
              trIndex: t,
              tdIndex: d,
              tdId: td.id
            }
            searchClosure(group.type, td.value, restArgs)
          }
        }
      } else {
        searchClosure(group.type, group.elementList, {
          startIndex: group.index
        })
      }
    }
    return searchMatchList
  }

  private getSearchElementList() {
    return this.searchOptions?.isLimitSelection
      ? this.draw.getElementList()
      : this.draw.getOriginalElementList()
  }

  public refresh(isCompute = false) {
    if (!this.searchKeyword) return
    const elements = this.getSearchElementList()
    const range = this.searchOptions?.isLimitSelection
      ? this.range.getRange()
      : undefined
    // 选区左端是光标位置。跨单元格不属于同一个元素列表。
    const start = range ? range.startIndex + 1 : 0
    const end = range ? range.endIndex + 1 : elements.length
    if (
      start >= end ||
      end > elements.length ||
      range?.startTdIndex !== range?.endTdIndex ||
      range?.startTrIndex !== range?.endTrIndex
    ) {
      this.searchScope = undefined
      this.searchMatchList = []
      this.searchNavigateIndex = null
      return
    }
    // 切换区域或移动选区时可能只重绘，不重新排版。
    const scope = this.searchScope
    if (
      scope?.elements !== elements ||
      scope.start !== start ||
      scope.end !== end
    ) {
      this.searchScope = { elements, start, end }
      this.searchNavigateIndex = null
    } else if (!isCompute) {
      return
    }
    this.searchMatchList = this.getMatchList(
      this.searchKeyword,
      range ? elements.slice(start, end) : elements,
      this.searchOptions || {}
    )
    if (
      this.searchNavigateIndex !== null &&
      !this.searchMatchList[this.searchNavigateIndex]
    ) {
      this.searchNavigateIndex = null
    }
    if (range) {
      for (const match of this.searchMatchList) match.index += start
    }
  }

  public render(ctx: IRenderContext, pageIndex: number) {
    if (
      !this.searchMatchList ||
      !this.searchMatchList.length ||
      !this.searchKeyword
    ) {
      return
    }
    const { searchMatchAlpha, searchMatchColor, searchNavigateMatchColor } =
      this.options
    const positionList = this.searchOptions?.isLimitSelection
      ? this.position.getPositionList()
      : this.position.getOriginalPositionList()
    const elementList = this.getSearchElementList()
    const navigateIndexList = new Set(this.getSearchNavigateIndexList())
    ctx.save()
    ctx.globalAlpha = searchMatchAlpha
    for (let s = 0; s < this.searchMatchList.length; s++) {
      const searchMatch = this.searchMatchList[s]
      let position: IElementPosition | null = null
      if (searchMatch.type === EditorContext.TABLE) {
        const { tableIndex, trIndex, tdIndex, index } = searchMatch
        position =
          elementList[tableIndex!]?.trList![trIndex!].tdList[tdIndex!]
            ?.positionList![index]
      } else {
        position = positionList[searchMatch.index]
      }
      if (!position) continue
      const {
        coordinate: { leftTop, leftBottom, rightTop },
        pageNo
      } = position
      if (pageNo !== pageIndex) continue
      // 高亮并定位当前搜索词
      if (navigateIndexList.has(s)) {
        ctx.fillStyle = searchNavigateMatchColor
        // 是否是第一个字符，则移动到可视范围
        const preSearchMatch = this.searchMatchList[s - 1]
        if (!preSearchMatch || preSearchMatch.groupId !== searchMatch.groupId) {
          this.searchNavigateScrollIntoView(position)
        }
      } else {
        ctx.fillStyle = searchMatchColor
      }
      const x = leftTop[0]
      const y = leftTop[1]
      const width = rightTop[0] - leftTop[0]
      const height = leftBottom[1] - leftTop[1]
      ctx.fillRect(x, y, width, height)
    }
    ctx.restore()
  }

  public replace(payload: string, option?: IReplaceOption) {
    const isReadonly = this.draw.isReadonly()
    if (isReadonly) return
    if (payload === undefined || payload === null) return
    this.refresh()
    const matches = this.getSearchMatchList()
    if (!matches.length) return
    const matchGroupList: ISearchResult[][] = []
    for (const match of matches) {
      const lastGroup = matchGroupList[matchGroupList.length - 1]
      if (!lastGroup || lastGroup[0].groupId !== match.groupId) {
        matchGroupList.push([match])
      } else {
        lastGroup.push(match)
      }
    }
    const replaceIndex = option?.index
    const elementList = this.getSearchElementList()
    const isDesignMode = this.draw.isDesignMode()
    const isReadonlyMode = this.draw.getMode() === EditorMode.READONLY
    const isFormMode = this.draw.getMode() === EditorMode.FORM
    const currentTd = this.searchOptions?.isLimitSelection
      ? this.draw.getTd()
      : null
    // 按实际目标整组校验，避免只替换关键词的一部分。
    const groups = matchGroupList.filter((group, groupIndex) => {
      if (isNumber(replaceIndex) && groupIndex !== replaceIndex) return false
      const { tableIndex, trIndex, tdIndex, index } = group[0]
      const td =
        tableIndex === undefined
          ? currentTd
          : elementList[tableIndex].trList![trIndex!].tdList[tdIndex!]
      if (!isDesignMode && (td?.disabled || td?.deletable === false)) {
        return false
      }
      const elements = (td?.value || elementList).slice(
        index,
        index + group.length
      )
      if (elements.map(el => el.value).join('') === payload) return false
      return elements.every(
        el =>
          el.area?.mode !== AreaMode.READONLY &&
          (!isReadonlyMode ||
            el.area?.mode === AreaMode.EDIT ||
            el.area?.mode === AreaMode.FORM) &&
          el.control?.type !== ControlType.SELECT &&
          el.control?.type !== ControlType.NUMBER &&
          el.control?.type !== ControlType.RADIO &&
          el.control?.type !== ControlType.CHECKBOX &&
          ((el.type !== ElementType.CONTROL &&
            !isFormMode &&
            el.area?.mode !== AreaMode.FORM) ||
            el.controlComponent === ControlComponent.VALUE) &&
          (isDesignMode ||
            (!el.control?.disabled &&
              !el.title?.disabled &&
              this.draw.canDeleteElement(el)))
      )
    })
    if (!groups.length) return
    // 首次聚焦前保留原文。原地改字和单元格修改不会完整记录正文脏区间。
    if (this.draw.getHistoryManager().isStackEmpty()) {
      this.draw.submitHistory(undefined)
    }
    this.draw.getIncrementalRowComputer().markFullDirty()
    const payloadList = splitText(normalizeLineBreak(payload)).map(value =>
      value === '\n' ? ZERO : value
    )
    if (!this.draw.getOptions().trace.disabled) {
      this.replaceWithTrace(payloadList, groups)
      return
    }
    const matchList = groups.flat()
    // 保留控件首次命中前的位置，清空内容后仍可定位控件。
    const controlMap = new Map<string, { list: IElement[]; index: number }>()
    const recordControl = (list: IElement[], index: number) => {
      const { controlId } = list[index]
      if (controlId && !controlMap.has(controlId)) {
        controlMap.set(controlId, { list, index: index - 1 })
      }
    }
    // 匹配index变化的差值
    let pageDiffCount = 0
    let tableDiffCount = 0
    // 匹配搜索词的组标识
    let curGroupId = ''
    // 表格上下文
    let curTdId = ''
    // 搜索值 > 替换值：增加元素；搜索值 < 替换值：减少元素
    let firstMatchIndex = -1
    const options = { isIgnoreDeletedRule: true }
    for (let m = 0; m < matchList.length; m++) {
      const match = matchList[m]
      if (match.type === EditorContext.TABLE) {
        const { tableIndex, trIndex, tdIndex, index, tdId } = match
        if (curTdId && tdId !== curTdId) {
          tableDiffCount = 0
        }
        curTdId = tdId!
        const curTableIndex = tableIndex! + pageDiffCount
        const tableElementList =
          elementList[curTableIndex].trList![trIndex!].tdList[tdIndex!].value
        // 表格内元素
        const curIndex = index + tableDiffCount
        const tableElement = tableElementList[curIndex]
        recordControl(tableElementList, curIndex)
        if (payload === '') {
          this.draw.deleteElementList(tableElementList, curIndex, 1, options)
          tableDiffCount--
          if (!~firstMatchIndex) {
            firstMatchIndex = m
          }
          continue
        }
        if (curGroupId === match.groupId) {
          this.draw.deleteElementList(tableElementList, curIndex, 1, options)
          tableDiffCount--
          continue
        }
        if (!~firstMatchIndex) {
          firstMatchIndex = m
        }
        for (let p = 0; p < payloadList.length; p++) {
          const value = payloadList[p]
          if (p === 0) {
            tableElement.value = value
          } else {
            this.draw.spliceElementList(tableElementList, curIndex + p, 0, [
              {
                ...tableElement,
                value
              }
            ])
            tableDiffCount++
          }
        }
      } else {
        const curIndex = match.index + pageDiffCount
        const element = elementList[curIndex]
        recordControl(elementList, curIndex)
        if (payload === '') {
          this.draw.deleteElementList(elementList, curIndex, 1, options)
          pageDiffCount--
          if (!~firstMatchIndex) {
            firstMatchIndex = m
          }
          continue
        }
        if (!~firstMatchIndex) {
          firstMatchIndex = m
        }
        if (curGroupId === match.groupId) {
          this.draw.deleteElementList(elementList, curIndex, 1, options)
          pageDiffCount--
          continue
        }
        for (let p = 0; p < payloadList.length; p++) {
          const value = payloadList[p]
          if (p === 0) {
            element.value = value
          } else {
            this.draw.spliceElementList(elementList, curIndex + p, 0, [
              {
                ...element,
                value
              }
            ])
            pageDiffCount++
          }
        }
      }
      curGroupId = match.groupId
    }
    if (!~firstMatchIndex) return
    // 从后往前补占位符，避免影响其他控件的位置。
    const control = this.draw.getControl()
    for (const { list, index } of [...controlMap.values()].reverse()) {
      const context = {
        elementList: list,
        range: { startIndex: index, endIndex: index }
      }
      if (
        payload === '' &&
        !control.getIsExistValueByElementListIndex(list, index)
      ) {
        control.addPlaceholder(index, context)
      }
      control.emitControlContentChange({ controlElement: list[index], context })
    }
    // 定位-首个被匹配关键词后
    const firstMatch = matchList[firstMatchIndex]
    const firstIndex = firstMatch.index + (payloadList.length - 1)
    if (firstMatch.type === EditorContext.TABLE) {
      const { tableIndex, trIndex, tdIndex, tdId, tableId } = firstMatch
      this.position.setPositionContext({
        isTable: true,
        index: tableIndex,
        trIndex,
        tdIndex,
        tdId,
        trId: elementList[tableIndex!].trList![trIndex!].id,
        tableId
      })
    } else if (!this.searchOptions?.isLimitSelection) {
      this.position.setPositionContext({
        isTable: false
      })
    }
    this.draw.getRange().setRange(firstIndex, firstIndex)
    // 重新渲染
    this.draw.render({
      curIndex: firstIndex
    })
  }

  private replaceWithTrace(
    payloadList: string[],
    matchGroupList: ISearchResult[][]
  ) {
    const elementList = this.getSearchElementList()
    let firstReplacedMatch: ISearchResult | null = null
    let firstReplacedIndex = -1
    for (let g = matchGroupList.length - 1; g >= 0; g--) {
      const matchGroup = matchGroupList[g]
      const firstMatch = matchGroup[0]
      let targetElementList: IElement[]
      if (firstMatch.type === EditorContext.TABLE) {
        const { tableIndex, trIndex, tdIndex } = firstMatch
        const td = elementList[tableIndex!].trList![trIndex!].tdList[tdIndex!]
        targetElementList = td.value
      } else {
        targetElementList = elementList
      }
      const startIndex = firstMatch.index
      const deleteElementList =
        this.draw.deleteElementList(
          targetElementList,
          startIndex,
          matchGroup.length,
          { isIgnoreDeletedRule: true }
        ) || []
      const sourceElement = deleteElementList[0]
      if (!sourceElement) continue
      const replaceIndex = targetElementList.indexOf(sourceElement, startIndex)
      if (payloadList.length) {
        const insertElementList = payloadList.map(value => {
          const element: IElement = {
            ...sourceElement,
            value
          }
          delete element.trace
          return element
        })
        this.draw.getTraceParticle().markElementListInserted(insertElementList)
        this.draw.spliceElementList(
          targetElementList,
          replaceIndex,
          0,
          insertElementList
        )
      }
      firstReplacedMatch = firstMatch
      firstReplacedIndex = payloadList.length
        ? replaceIndex + payloadList.length - 1
        : Math.max(replaceIndex - 1, 0)
    }
    if (!firstReplacedMatch) return
    if (firstReplacedMatch.type === EditorContext.TABLE) {
      const { tableIndex, trIndex, tdIndex, tdId, tableId } = firstReplacedMatch
      this.position.setPositionContext({
        isTable: true,
        index: tableIndex,
        trIndex,
        tdIndex,
        tdId,
        trId: elementList[tableIndex!].trList![trIndex!].id,
        tableId
      })
    } else if (!this.searchOptions?.isLimitSelection) {
      this.position.setPositionContext({
        isTable: false
      })
    }
    this.draw.getRange().setRange(firstReplacedIndex, firstReplacedIndex)
    this.draw.render({
      curIndex: firstReplacedIndex
    })
  }
}
