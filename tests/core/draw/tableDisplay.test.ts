import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { Draw } from '@/editor/core/draw/Draw'
import { EventBus } from '@/editor/core/event/eventbus/EventBus'
import { Listener } from '@/editor/core/listener/Listener'
import { Override } from '@/editor/core/override/Override'
import { RangeManager } from '@/editor/core/range/RangeManager'
import { TextParticle } from '@/editor/core/draw/particle/TextParticle'
import { mergeOption } from '@/editor/utils/option'
import { formatElementList } from '@/editor/utils/element'
import { getTableTopOffset } from '@/editor/utils/table'
import { ZERO } from '@/editor/dataset/constant/Common'
import { ElementType } from '@/editor/dataset/enum/Element'
import { TableDisplay } from '@/editor/dataset/enum/table/Table'
import { EditorZone } from '@/editor/dataset/enum/Editor'
import { VerticalAlign } from '@/editor/dataset/enum/VerticalAlign'
import {
  IElement,
  IElementPosition,
  ITableRowFragment
} from '@/editor/interface/Element'
import { IRow } from '@/editor/interface/Row'
import { ITr } from '@/editor/interface/table/Tr'
import { createTestEditor } from '../../factories/editor'

interface ITableFragmentRow extends IRow {
  tableFragment: ITableRowFragment
}

// 页面：500 x 400，无页边距，禁用页眉页脚 => 版心 500 x 400
const PAGE_OPTION = {
  width: 500,
  height: 400,
  margins: [0, 0, 0, 0] as [number, number, number, number],
  header: { disabled: true },
  footer: { disabled: true }
}

// 可预期的文字度量：每字符 10 宽，上伸 10 / 下移 4
const TEXT_ASCENT = 10
const TEXT_DESCENT = 4
const CHAR_WIDTH = 10

// 两列各 100 宽的表格（行高取默认最小行高 42）
function buildTable(
  rowCount: number,
  options: {
    colWidths?: number[]
    display?: TableDisplay
    verticalAlign?: VerticalAlign
  } = {}
): IElement {
  const { colWidths = [100, 100], display, verticalAlign } = options
  const trList: ITr[] = []
  for (let r = 0; r < rowCount; r++) {
    trList.push({
      height: 0,
      // 空单元格：格式化后仅一个换行符元素（单行），行高取默认最小行高
      tdList: Array.from({ length: colWidths.length }, () => ({
        colspan: 1,
        rowspan: 1,
        value: [] as IElement[]
      }))
    })
  }
  return {
    type: ElementType.TABLE,
    value: '',
    colgroup: colWidths.map(width => ({ width })),
    trList,
    ...(display ? { tableDisplay: display } : {}),
    ...(verticalAlign ? { verticalAlign } : {})
  }
}

// 文字 + 表格 + 文字（首元素为格式化补充的上下文换行符，并入首个内容行）
function buildInlineContent(
  table: IElement,
  prefix = '检查报告',
  suffix = '备注'
): IElement[] {
  return [{ value: prefix }, table, { value: suffix }, { value: '\n' }]
}

function renderMain(
  main: IElement[],
  optionOverrides: Record<string, unknown> = {}
): Draw {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const options = mergeOption({ ...PAGE_OPTION, ...optionOverrides })
  formatElementList(main, {
    editorOptions: options,
    isForceCompensation: true
  })
  const draw = new Draw(
    container,
    options,
    { header: [{ value: '\n' }], main, footer: [{ value: '\n' }] },
    new Listener(),
    new EventBus(),
    new Override()
  )
  draw.render()
  return draw
}

function getTableIndex(draw: Draw): number {
  return draw
    .getOriginalElementList()
    .findIndex(element => element.type === ElementType.TABLE)
}

function getTablePosition(draw: Draw): IElementPosition {
  return draw.getPosition().getOriginalMainPositionList()[getTableIndex(draw)]
}

// 表格所在行（未跨页拆分时）
function getTableRow(draw: Draw) {
  return draw.getRowList()[getTablePosition(draw).rowIndex]
}

// 表格在行内的元素下标
function getTableRowElementIndex(draw: Draw): number {
  return getTableRow(draw).elementList.findIndex(
    element => element.type === ElementType.TABLE
  )
}

// 表格可视顶部（独占行贴行顶，非独占行按垂直对齐度量）
function getTableTop(draw: Draw): number {
  const tablePosition = getTablePosition(draw)
  return (
    tablePosition.coordinate.leftTop[1] +
    tablePosition.ascent -
    tablePosition.metrics.boundingBoxAscent
  )
}

// 文字度量固定为每字符 10 宽、上伸 10 / 下移 4
function mockTextMetrics() {
  vi.spyOn(TextParticle.prototype, 'measureText').mockImplementation(
    (_ctx, element) =>
      ({
        width: element.value.length * CHAR_WIDTH,
        actualBoundingBoxAscent: TEXT_ASCENT,
        actualBoundingBoxDescent: TEXT_DESCENT
      }) as any
  )
  vi.spyOn(TextParticle.prototype, 'measureBasisWord').mockImplementation(
    () =>
      ({
        width: 0,
        actualBoundingBoxAscent: TEXT_ASCENT,
        actualBoundingBoxDescent: TEXT_DESCENT
      }) as any
  )
}

describe('表格排版方式 tableDisplay', () => {
  beforeEach(() => {
    mockTextMetrics()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('未设置时保持独占行（默认行为不变）', () => {
    const draw = renderMain(buildInlineContent(buildTable(2)))
    const rows = draw.getRowList()
    // 文字行 + 表格行 + 文字行 + 结尾换行行
    expect(rows.length).toBe(4)
    expect(rows[0].elementList.map(element => element.value)).toEqual([
      ZERO,
      '检',
      '查',
      '报',
      '告'
    ])
    expect(rows[1].elementList.length).toBe(1)
    expect(rows[1].elementList[0].type).toBe(ElementType.TABLE)
    expect(rows[2].elementList.map(element => element.value)).toEqual([
      '备',
      '注'
    ])
    // 独占行表格贴行顶
    expect(
      getTableTopOffset(rows[1].elementList[0], getTablePosition(draw))
    ).toBe(0)
  })

  it('非独占行表格与前后文字同行', () => {
    const draw = renderMain(
      buildInlineContent(buildTable(2, { display: TableDisplay.BLOCK }))
    )
    const row = getTableRow(draw)
    expect(row.elementList.map(element => element.value)).toEqual([
      ZERO,
      '检',
      '查',
      '报',
      '告',
      '',
      '备',
      '注'
    ])
    const elementList = draw.getOriginalElementList()
    const positionList = draw.getPosition().getOriginalMainPositionList()
    expect(positionList.length).toBe(elementList.length)
    const tableIndex = getTableIndex(draw)
    const tablePosition = positionList[tableIndex]
    // 表格紧跟前缀文字，后缀文字紧跟表格
    expect(tablePosition.coordinate.leftTop[0]).toBeCloseTo(5 * CHAR_WIDTH)
    expect(positionList[tableIndex + 1].coordinate.leftTop[0]).toBeCloseTo(
      5 * CHAR_WIDTH + 200
    )
    // 顶端对齐：表格顶与文字行顶（行顶 + 行间距）对齐，文字基线不被表格压低
    const tableRowElement = row.elementList[getTableRowElementIndex(draw)]
    const rowMargin = draw.getElementRowMargin(tableRowElement)
    const rowTop = tablePosition.coordinate.leftTop[1]
    expect(getTableTopOffset(tableRowElement, tablePosition)).toBeCloseTo(
      rowMargin
    )
    expect(getTableTop(draw)).toBeCloseTo(rowTop + rowMargin)
    expect(tablePosition.ascent).toBeCloseTo(rowMargin + TEXT_ASCENT)
    // 行高 = 表格高度 + 上下行间距
    expect(row.height).toBeCloseTo(84 + rowMargin * 2)
    // 单元格内位置以表格可视原点计算（左内边距 5，上内边距 0）
    const td = elementList[tableIndex].trList![0].tdList[0]
    const [cellX, cellY] = td.positionList![0].coordinate.leftTop
    expect(cellX).toBeCloseTo(tablePosition.coordinate.leftTop[0] + 5)
    expect(cellY).toBeCloseTo(rowTop + rowMargin)
  })

  it('行尾放不下时整表换到下一行', () => {
    const draw = renderMain(
      buildInlineContent(
        buildTable(1, { display: TableDisplay.BLOCK }),
        'A'.repeat(15)
      ),
      { width: 300 }
    )
    const rows = draw.getRowList()
    // 文字行 + （表格 + 后缀）行 + 结尾换行行
    expect(rows.length).toBe(3)
    expect(
      rows[0].elementList.some(element => element.type === ElementType.TABLE)
    ).toBe(false)
    expect(rows[1].elementList[0].type).toBe(ElementType.TABLE)
    expect(rows[1].startIndex).toBe(getTableIndex(draw))
    expect(rows[1].elementList.map(element => element.value)).toEqual([
      '',
      '备',
      '注'
    ])
  })

  it('表格超过行宽时按可用宽度压缩列宽', () => {
    const draw = renderMain(
      buildInlineContent(
        buildTable(1, {
          display: TableDisplay.BLOCK,
          colWidths: [250, 250]
        }),
        'AB'
      ),
      { width: 300 }
    )
    const table = draw.getOriginalElementList()[getTableIndex(draw)]
    expect(table.width!).toBeCloseTo(300)
    expect(
      table.colgroup!.reduce((pre, cur) => pre + cur.width, 0)
    ).toBeCloseTo(300)
  })

  it('允许超出页面宽度时不压缩列宽', () => {
    const draw = renderMain(
      buildInlineContent(
        buildTable(1, {
          display: TableDisplay.BLOCK,
          colWidths: [250, 250]
        }),
        'AB'
      ),
      { width: 300, table: { overflow: true } }
    )
    const table = draw.getOriginalElementList()[getTableIndex(draw)]
    expect(table.width!).toBeCloseTo(500)
  })

  it.each([
    ['顶端', VerticalAlign.TOP],
    ['居中', VerticalAlign.MIDDLE],
    ['底端', VerticalAlign.BOTTOM]
  ])('垂直对齐-%s：按文字行盒计算表格度量与行高', (_, verticalAlign) => {
    const draw = renderMain(
      buildInlineContent(
        buildTable(2, { display: TableDisplay.BLOCK, verticalAlign })
      )
    )
    const row = getTableRow(draw)
    const tableRowElement = row.elementList[getTableRowElementIndex(draw)]
    const tableHeight = 84
    const rowMargin = draw.getElementRowMargin(tableRowElement)
    const expectedAscent =
      verticalAlign === VerticalAlign.MIDDLE
        ? (TEXT_ASCENT - TEXT_DESCENT + tableHeight) / 2
        : verticalAlign === VerticalAlign.BOTTOM
          ? tableHeight - TEXT_DESCENT
          : TEXT_ASCENT
    expect(tableRowElement.metrics.boundingBoxAscent).toBeCloseTo(
      expectedAscent
    )
    expect(tableRowElement.metrics.boundingBoxDescent).toBeCloseTo(
      expectedAscent + tableHeight
    )
    // 表格高于文字行盒：行高由表格决定，上下各留行间距
    expect(row.height).toBeCloseTo(tableHeight + rowMargin * 2)
    // 文字与表格的相对位置符合对齐方式（文字顶 = 基线 - 上伸）
    const tableTop = getTableTop(draw)
    const textTop =
      getTablePosition(draw).coordinate.leftTop[1] +
      getTablePosition(draw).ascent -
      TEXT_ASCENT
    const textBottom = textTop + TEXT_ASCENT + TEXT_DESCENT
    if (verticalAlign === VerticalAlign.TOP) {
      expect(tableTop).toBeCloseTo(textTop)
    } else if (verticalAlign === VerticalAlign.MIDDLE) {
      expect(tableTop + tableHeight / 2).toBeCloseTo((textTop + textBottom) / 2)
    } else {
      expect(tableTop + tableHeight).toBeCloseTo(textBottom)
    }
    // 单元格内容跟随表格可视顶部
    const table = draw.getOriginalElementList()[getTableIndex(draw)]
    expect(
      table.trList![0].tdList[0].positionList![0].coordinate.leftTop[1]
    ).toBeCloseTo(tableTop)
  })

  it('跨页拆分：首片段带前缀文字，中间片段仅表格，末片段带后缀文字', () => {
    const draw = renderMain(
      buildInlineContent(buildTable(20, { display: TableDisplay.BLOCK }))
    )
    const fragmentRows = draw
      .getRowList()
      .filter((row): row is ITableFragmentRow => !!row.tableFragment)
    // 每页 400，扣除预留后可放 9 行（42）=> [0,9) [9,18) [18,20)
    expect(
      fragmentRows.map(row => [
        row.tableFragment.startTrIndex,
        row.tableFragment.endTrIndex
      ])
    ).toEqual([
      [0, 9],
      [9, 18],
      [18, 20]
    ])
    // 首片段：前缀文字 + 表格；中间片段：仅表格；末片段：表格 + 后缀文字
    expect(fragmentRows[0].elementList.map(element => element.value)).toEqual([
      ZERO,
      '检',
      '查',
      '报',
      '告',
      ''
    ])
    expect(fragmentRows[1].elementList.map(element => element.value)).toEqual([
      ''
    ])
    expect(fragmentRows[2].elementList.map(element => element.value)).toEqual([
      '',
      '备',
      '注'
    ])
    const tableIndex = getTableIndex(draw)
    // 续片段从表格元素起始，前缀宽度转为横向偏移
    expect(fragmentRows[0].startIndex).toBe(0)
    expect(fragmentRows[1].startIndex).toBe(tableIndex)
    expect(fragmentRows[1].offsetX).toBeCloseTo(5 * CHAR_WIDTH)
    expect(fragmentRows[1].width).toBeCloseTo(
      fragmentRows[0].width - 5 * CHAR_WIDTH
    )
    // 片段分属三页
    const pageRowList = draw.getPageRowList()
    expect(pageRowList.length).toBe(3)
    pageRowList.forEach((rows, pageNo) => {
      expect(rows.includes(fragmentRows[pageNo])).toBe(true)
    })

    const elementList = draw.getOriginalElementList()
    const positionList = draw.getPosition().getOriginalMainPositionList()
    // 主位置列表与元素列表一一对应（仅首片段入主列表）
    expect(positionList.length).toBe(elementList.length)
    const pagingPositionList = draw.getPosition().getTablePagingPositionList()
    expect(pagingPositionList.length).toBe(3)
    // 表格横向位置在续片段保持一致
    const tableX = positionList[tableIndex].coordinate.leftTop[0]
    expect(tableX).toBeCloseTo(5 * CHAR_WIDTH)
    pagingPositionList.forEach(position => {
      expect(position.coordinate.leftTop[0]).toBeCloseTo(tableX)
      // 顶端对齐：表格可视顶部偏移（行间距）在各片段一致
      expect(getTableTopOffset(elementList[tableIndex], position)).toBeCloseTo(
        draw.getElementRowMargin(elementList[tableIndex])
      )
    })
    // 后缀文字位于末片段表格右侧
    const suffixPosition = positionList[tableIndex + 1]
    expect(suffixPosition.value).toBe('备')
    expect(suffixPosition.pageNo).toBe(2)
    expect(suffixPosition.coordinate.leftTop[0]).toBeCloseTo(tableX + 200)
  })

  it('命中：点击单元格进入表格，点击同行文字不进入', () => {
    const draw = renderMain(
      buildInlineContent(buildTable(2, { display: TableDisplay.BLOCK }))
    )
    const positionList = draw.getPosition().getOriginalMainPositionList()
    const tableIndex = getTableIndex(draw)
    const tablePosition = positionList[tableIndex]
    const table = draw.getOriginalElementList()[tableIndex]
    // 第一行第二个单元格内
    const cellResult = draw.getPosition().adjustPositionContext({
      x: tablePosition.coordinate.leftTop[0] + 150,
      y: getTableTop(draw) + 20
    })
    expect(cellResult?.isTable).toBe(true)
    expect(cellResult?.trIndex).toBe(0)
    expect(cellResult?.tdIndex).toBe(1)
    expect(draw.getElementList()).toBe(table.trList![0].tdList[1].value)
    // 前缀文字
    const textPosition = positionList[tableIndex - 1]
    const textResult = draw.getPosition().adjustPositionContext({
      x: textPosition.coordinate.leftTop[0] + 1,
      y: textPosition.coordinate.leftTop[1] + textPosition.ascent
    })
    expect(textResult?.isTable).toBeUndefined()
    expect(textResult?.index).toBe(tableIndex - 2)
  })

  it('选区从同行文字延伸到表格：文字选区起点不被表格覆盖', () => {
    const draw = renderMain(
      buildInlineContent(buildTable(2, { display: TableDisplay.BLOCK }))
    )
    const tableIndex = getTableIndex(draw)
    const positionList = draw.getPosition().getOriginalMainPositionList()
    // 选中：前缀第 3 个字符（下标 2）至表格，跨单元格选区
    Object.assign(draw.getRange().getRange(), {
      startIndex: 2,
      endIndex: tableIndex,
      isCrossRowCol: true,
      zone: EditorZone.MAIN
    })
    const rangeRenderSpy = vi.spyOn(RangeManager.prototype, 'render')
    draw.render({ isCompute: false, isLazy: false })
    // 引擎约定：选区起点元素后紧跟文字时不计入起点元素，选区自下一个元素起
    const rangeWidth = (tableIndex - 3) * CHAR_WIDTH + 200
    const rangeRect = rangeRenderSpy.mock.calls.find(
      args => Math.abs(args[3] - rangeWidth) < 0.001
    )
    expect(rangeRect).toBeDefined()
    // 选区从前缀文字起（而非表格左侧），覆盖整行内容高度
    expect(rangeRect![1]).toBeCloseTo(positionList[3].coordinate.leftTop[0])
    expect(rangeRect![2]).toBeCloseTo(positionList[3].coordinate.leftTop[1])
  })

  it.each([
    ['居中', VerticalAlign.MIDDLE],
    ['底端', VerticalAlign.BOTTOM]
  ])(
    '跨页拆分：垂直%s对齐时同行文字贴片段行顶，片段行高由片段内容决定',
    (_, verticalAlign) => {
      const draw = renderMain(
        buildInlineContent(
          buildTable(20, { display: TableDisplay.BLOCK, verticalAlign })
        )
      )
      const table = draw.getOriginalElementList()[getTableIndex(draw)]
      const rowMargin = draw.getElementRowMargin(table)
      const fragmentRows = draw
        .getRowList()
        .filter((row): row is ITableFragmentRow => !!row.tableFragment)
      // 每页 400，扣除预留后可放 9 行（42）=> [0,9) [9,18) [18,20)
      expect(fragmentRows.map(row => row.height)).toEqual(
        [9 * 42, 9 * 42, 2 * 42].map(height =>
          expect.closeTo(height + rowMargin * 2)
        )
      )
      const positionList = draw.getPosition().getOriginalMainPositionList()
      const tableIndex = getTableIndex(draw)
      // 表格前文字在首片段、表格后文字在末片段，基线均为行间距 + 文字上伸
      expect(positionList[tableIndex - 1].pageNo).toBe(0)
      expect(positionList[tableIndex + 1].pageNo).toBe(2)
      ;[positionList[tableIndex - 1], positionList[tableIndex + 1]].forEach(
        position => expect(position.ascent).toBeCloseTo(rowMargin + TEXT_ASCENT)
      )
      // 各片段表格可视顶部与同行文字行顶对齐（行间距）
      draw
        .getPosition()
        .getTablePagingPositionList()
        .forEach(position => {
          expect(getTableTopOffset(table, position)).toBeCloseTo(rowMargin)
        })
    }
  )

  it('数据导出保留 tableDisplay 与 verticalAlign', () => {
    const draw = renderMain(
      buildInlineContent(
        buildTable(1, {
          display: TableDisplay.BLOCK,
          verticalAlign: VerticalAlign.MIDDLE
        })
      )
    )
    const table = draw
      .getValue()
      .data.main!.find(element => element.type === ElementType.TABLE)!
    expect(table.tableDisplay).toBe(TableDisplay.BLOCK)
    expect(table.verticalAlign).toBe(VerticalAlign.MIDDLE)
  })
})

describe('表格排版方式命令与交互', () => {
  let ctx: ReturnType<typeof createTestEditor>
  // 编辑器默认选项：宽 794，左右边距各 120 => 版心宽 554
  const INNER_WIDTH = 554
  // 表格前的前缀文字
  const PREFIX = '检查报告检查报告检查报告'

  beforeEach(() => {
    mockTextMetrics()
  })

  afterEach(() => {
    ctx?.destroy()
    vi.restoreAllMocks()
  })

  function getMainTable(): IElement {
    return ctx.editor.command
      .getValue()
      .data.main!.find(element => element.type === ElementType.TABLE)!
  }

  function getTableWidth(table: IElement): number {
    return table.colgroup!.reduce((pre, cur) => pre + cur.width, 0)
  }

  function dispatchArrow(key: 'ArrowUp' | 'ArrowDown' | 'ArrowRight') {
    const input = ctx.container.querySelector('.ce-inputarea')!
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true
      })
    )
  }

  it('含表格的隐藏区域重载后可重新显示', () => {
    ctx = createTestEditor()
    const { command } = ctx.editor
    const table = buildTable(1)
    table.trList![0].tdList[0].value = [{ value: '内容' }]
    command.executeInsertArea({ id: 'a', area: {}, value: [table] })
    command.executeSetAreaProperties({ id: 'a', properties: { hide: true } })
    command.executeSetValue(command.getValue().data)
    command.executeSearch('内容')
    expect(command.getSearchNavigateInfo()?.count || 0).toBe(0)
    command.executeSetAreaProperties({ id: 'a', properties: { hide: false } })
    expect(command.getSearchNavigateInfo()?.count).toBe(1)
  })

  it('executeInsertTable 默认独占行并占满上下文宽度', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertTable(2, 2)
    const table = getMainTable()
    expect(table.tableDisplay).toBeUndefined()
    expect(getTableWidth(table)).toBeCloseTo(INNER_WIDTH)
  })

  it('executeInsertTable 指定非独占行：默认半宽，与光标前文字同行', () => {
    ctx = createTestEditor({
      data: { header: [], main: [{ value: '检查报告' }], footer: [] }
    })
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertTable(2, 2, {
      tableDisplay: TableDisplay.BLOCK
    })
    const main = ctx.editor.command.getValue().data.main!
    const tableIndex = main.findIndex(
      element => element.type === ElementType.TABLE
    )
    const table = main[tableIndex]
    expect(table.tableDisplay).toBe(TableDisplay.BLOCK)
    expect(getTableWidth(table)).toBeCloseTo(INNER_WIDTH / 2)
    // 光标移到表格前：所在行同时包含文字（导出时合并为一个元素）与表格
    ctx.editor.command.executeSetRange(tableIndex - 1, tableIndex - 1)
    const rowElementList = ctx.editor.command.getRangeRow()!
    expect(rowElementList.some(element => element.value === '检查报告')).toBe(
      true
    )
    expect(
      rowElementList.some(element => element.type === ElementType.TABLE)
    ).toBe(true)
  })

  it('executeInsertTable 支持指定表格宽度', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertTable(2, 2, {
      tableDisplay: TableDisplay.BLOCK,
      width: 200
    })
    expect(getTableWidth(getMainTable())).toBeCloseTo(200)
  })

  it('executeChangeTableDisplay 作用于光标所在表格', () => {
    // 文档：[换行符, a, b, 表格, 换行符]；光标在 b 后按 → 进入首个单元格
    ctx = createTestEditor({
      data: {
        header: [],
        main: [{ value: 'ab' }, buildTable(1), { value: '\n' }],
        footer: []
      }
    })
    ctx.editor.command.executeSetRange(2, 2)
    dispatchArrow('ArrowRight')
    expect(ctx.editor.command.getRangeContext()).toMatchObject({
      isTable: true,
      trIndex: 0,
      tdIndex: 0
    })
    ctx.editor.command.executeChangeTableDisplay(TableDisplay.BLOCK)
    expect(getMainTable().tableDisplay).toBe(TableDisplay.BLOCK)
    // 切回独占行
    ctx.editor.command.executeChangeTableDisplay(TableDisplay.INLINE)
    expect(getMainTable().tableDisplay).toBe(TableDisplay.INLINE)
  })

  it('光标不在表格内时 executeChangeTableDisplay 不生效', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertTable(1, 1)
    ctx.editor.command.executeChangeTableDisplay(TableDisplay.BLOCK)
    expect(getMainTable().tableDisplay).toBeUndefined()
  })

  // 上一行文字 + 换行 + 前缀文字（12 字符 = 120 宽）+ 非独占行表格（两列各 150 宽）
  function createEmbedTableEditor(firstRow: string) {
    const table = buildTable(2, {
      display: TableDisplay.BLOCK,
      colWidths: [150, 150]
    })
    ctx = createTestEditor({
      data: {
        header: [],
        main: [
          ...firstRow.split('').map(value => ({ value })),
          { value: '\n' },
          ...PREFIX.split('').map(value => ({ value })),
          table,
          { value: '\n' }
        ],
        footer: []
      }
    })
    // 格式化后：[换行符, ...首行字符, 换行符, ...前缀字符, 表格, 换行符]
    const tableIndex = firstRow.length + PREFIX.length + 2
    return { tableIndex, firstRowEndIndex: firstRow.length }
  }

  // 版心左边界 120：表格起点 x = 120 + 120 = 240，第一列 [240, 390)，第二列 [390, 540)
  // 首行行首换行符也占 10 宽：光标 x = 120 + 10 + 10 * 首行字符数
  it.each([
    // 光标 x = 330，落在第一列范围内
    [20, 0],
    // 光标 x = 530，落在第二列范围内
    [40, 1]
  ])(
    '向下键按表格实际横向位置进入单元格：首行 %i 个字符',
    (firstRowLength, expectedTdIndex) => {
      const { firstRowEndIndex } = createEmbedTableEditor(
        'a'.repeat(firstRowLength)
      )
      ctx.editor.command.executeSetRange(firstRowEndIndex, firstRowEndIndex)
      dispatchArrow('ArrowDown')
      expect(ctx.editor.command.getRangeContext()).toMatchObject({
        isTable: true,
        trIndex: 0,
        tdIndex: expectedTdIndex
      })
    }
  )

  it('向上键从首行单元格移出到表格前（同一行内）', () => {
    const { tableIndex, firstRowEndIndex } = createEmbedTableEditor(
      'a'.repeat(20)
    )
    ctx.editor.command.executeSetRange(firstRowEndIndex, firstRowEndIndex)
    dispatchArrow('ArrowDown')
    dispatchArrow('ArrowUp')
    expect(ctx.editor.command.getRangeContext()!.isTable).toBe(false)
    expect(ctx.editor.command.getRange().startIndex).toBe(tableIndex - 1)
  })
})
