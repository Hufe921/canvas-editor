import { afterEach, describe, expect, it } from 'vitest'
import { Command } from '@/editor/core/command/Command'
import { CommandAdapt } from '@/editor/core/command/CommandAdapt'
import { Draw } from '@/editor/core/draw/Draw'
import { EventBus } from '@/editor/core/event/eventbus/EventBus'
import { Listener } from '@/editor/core/listener/Listener'
import { Override } from '@/editor/core/override/Override'
import { ITextBoxLayout } from '@/editor/core/draw/interactive/TextBox'
import { ZERO } from '@/editor/dataset/constant/Common'
import { ElementType } from '@/editor/dataset/enum/Element'
import { IEditorOption } from '@/editor/interface/Editor'
import { IElement } from '@/editor/interface/Element'
import {
  formatElementList,
  getTextFromElementList,
  zipElementList
} from '@/editor/utils/element'
import { mergeOption } from '@/editor/utils/option'

function createDraw(
  data: IElement[],
  options: IEditorOption = {},
  header: IElement[] = [{ value: '\n' }]
) {
  const container = document.createElement('div')
  document.body.append(container)
  const editorOptions = mergeOption({
    width: 794,
    height: 1123,
    margins: [100, 120, 100, 120],
    ...options
  })
  formatElementList(data, {
    editorOptions,
    isForceCompensation: true
  })
  const draw = new Draw(
    container,
    editorOptions,
    {
      header,
      main: data,
      footer: [{ value: '\n' }]
    },
    new Listener(),
    new EventBus(),
    new Override()
  )
  draw.render({ isLazy: false, isSubmitHistory: false })
  const command = new Command(new CommandAdapt(draw))
  return { draw, command }
}

function createTextBoxElement(
  value: string,
  attr: Partial<IElement> = {}
): IElement {
  return {
    type: ElementType.TEXT_BOX,
    value: '',
    id: 'box-1',
    width: 200,
    height: 100,
    textBox: {
      x: 300,
      y: 400,
      borderColor: '#FF0000',
      borderWidth: 2,
      backgroundColor: '#FFFFFF',
      ...attr.textBox
    },
    valueList: value.split('').map(v => ({ value: v })),
    ...attr
  }
}

function getTextBoxText(element: IElement): string {
  return (element.valueList || [])
    .filter(item => item.value !== ZERO)
    .map(item => item.value)
    .join('')
}

// 点击文本框内坐标并返回位置上下文
function hitTextBox(draw: Draw, layout: ITextBoxLayout, x: number, y: number) {
  return draw
    .getPosition()
    .adjustPositionContext({ x, y, pageNo: layout.pageNo })!
}

describe('文本框', () => {
  let draw: Draw | null = null

  afterEach(() => {
    draw?.destroy()
    draw = null
    document.body.innerHTML = ''
  })

  it('锚点不占版面且序列化保留文本框属性与内容', () => {
    draw = createDraw([{ value: 'body' }, createTextBoxElement('hello')]).draw
    const mainElementList = draw.getOriginalMainElementList()
    const anchor = mainElementList.find(
      element => element.type === ElementType.TEXT_BOX
    )!
    const anchorIndex = mainElementList.indexOf(anchor)
    // 锚点零宽：行内其余元素宽度不受影响
    const anchorRowElement = draw
      .getOriginalRowList()
      .flatMap(row => row.elementList)
      .find(element => element.type === ElementType.TEXT_BOX)!
    expect(anchorRowElement.metrics.width).toBe(0)
    expect(anchorRowElement.metrics.height).toBe(0)
    // 位置信息沿用前一个元素
    const positionList = draw.getPosition().getOriginalMainPositionList()
    expect(positionList[anchorIndex].metrics).toBe(
      positionList[anchorIndex - 1].metrics
    )

    const zipped = zipElementList([anchor], { extraPickAttrs: ['id'] })[0]
    expect(zipped.type).toBe(ElementType.TEXT_BOX)
    expect(zipped.id).toBe('box-1')
    expect(zipped.width).toBe(200)
    expect(zipped.height).toBe(100)
    expect(zipped.textBox).toEqual({
      x: 300,
      y: 400,
      borderColor: '#FF0000',
      borderWidth: 2,
      backgroundColor: '#FFFFFF'
    })
    expect(getTextBoxText(zipped)).toBe('hello')
    expect(zipped.valueList).toHaveLength(1)
    expect(zipped.valueList?.[0].value).toBe('hello')
  })

  it('插入后定位到内容可直接输入，并支持读取、更新与定位', () => {
    const context = createDraw([{ value: 'body' }])
    draw = context.draw
    draw.getRange().setRange(2, 2)
    const id = context.command.executeInsertTextBox({
      value: [{ value: 'first' }]
    })

    const layout = draw.getTextBox().getLayoutById(id!)!
    expect(layout).not.toBeNull()
    // 插入在光标后
    expect(draw.getOriginalMainElementList()[layout.index].id).toBe(id)
    // 默认填充遮挡正文
    expect(layout.element.textBox?.backgroundColor).toBe('#F5F8FF')
    // 光标进入文本框内容末尾
    const positionContext = draw.getPosition().getPositionContext()
    expect(positionContext.isTextBox).toBe(true)
    expect(positionContext.index).toBe(layout.index)
    expect(
      draw
        .getElementList()
        .map(element => element.value)
        .join('')
    ).toBe(`${ZERO}first`)

    // 输入仅作用于文本框内容
    draw.insertElementList([{ value: 'X' }], { isSubmitHistory: false })
    expect(getTextBoxText(layout.element)).toBe('firstX')
    // 内嵌排版随内容刷新
    expect(layout.positionList.length).toBe(7)
    expect(
      draw
        .getOriginalMainElementList()
        .filter(element => element.type !== ElementType.TEXT_BOX)
        .some(element => element.value === 'X')
    ).toBe(false)

    context.command.executeSetTextBoxValue({
      id: id!,
      value: [{ value: 'after', italic: true }]
    })
    const result = context.command.getTextBoxValue({ id: id! })
    expect(result?.id).toBe(id)
    expect(getTextBoxText({ value: '', valueList: result?.value })).toBe(
      'after'
    )
    expect(result?.value.find(element => element.italic)?.italic).toBe(true)
    expect(getTextBoxText(draw.getTextBox().getLayoutById(id!)!.element)).toBe(
      'after'
    )

    // Esc：退出内容编辑改为选中文本框本身，再次 Esc 取消选中
    draw.getTextBox().exitTextBox()
    const objectContext = draw.getPosition().getPositionContext()
    expect(objectContext.isTextBox).toBeFalsy()
    expect(objectContext.isTextBoxObject).toBe(true)
    expect(objectContext.index).toBe(layout.index)
    expect(draw.getElementList()).toBe(draw.getOriginalMainElementList())
    draw.getTextBox().exitTextBox()
    expect(draw.getPosition().getPositionContext().isTextBoxObject).toBeFalsy()

    // 未指定坐标时默认定位到光标所在位置且不超出页面
    const { x, y } = layout.element.textBox!
    expect(x).toBeGreaterThanOrEqual(0)
    expect(x! + 200).toBeLessThanOrEqual(794)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y! + 100).toBeLessThanOrEqual(1123)
  })

  it('内容区命中定位到文本，边框命中选中文本框本身', () => {
    draw = createDraw([
      { value: 'body' },
      createTextBoxElement('hello world')
    ]).draw
    const layout = draw.getTextBox().getLayoutList()[0]
    const target = layout.positionList.find(position => position.value === 'w')!
    const { leftTop, rightTop, leftBottom } = target.coordinate
    const innerResult = hitTextBox(
      draw,
      layout,
      (leftTop[0] + rightTop[0]) / 2,
      (leftTop[1] + leftBottom[1]) / 2
    )
    expect(innerResult.isTextBox).toBe(true)
    expect(innerResult.textBoxId).toBe('box-1')
    expect(innerResult.index).toBe(layout.index)
    // 点击字符右半侧定位到字符后
    expect(innerResult.textBoxValueIndex).toBe(
      layout.positionList.indexOf(target)
    )

    // 点击内容下方空白定位到内容末尾（避开边框判定带）
    const blankResult = hitTextBox(
      draw,
      layout,
      layout.x + layout.width / 2,
      layout.y + layout.height - 6
    )
    expect(blankResult.isTextBox).toBe(true)
    expect(blankResult.textBoxValueIndex).toBe(layout.positionList.length - 1)

    // 点击边框选中文本框本身
    const borderResult = hitTextBox(draw, layout, layout.x + 1, layout.y + 1)
    expect(borderResult.isTextBoxObject).toBe(true)
    expect(borderResult.index).toBe(layout.index)
    expect(borderResult.isTextBox).toBeUndefined()

    // 点击文本框外回到正文
    const outsideResult = hitTextBox(
      draw,
      layout,
      layout.x + layout.width + 40,
      layout.y + layout.height + 40
    )
    expect(outsideResult.isTextBox).toBeUndefined()
    expect(outsideResult.isTextBoxObject).toBeUndefined()
  })

  it('正文编辑后文本框锚点下标同步刷新', () => {
    const context = createDraw([
      { value: 'body' },
      createTextBoxElement('hello')
    ])
    draw = context.draw
    const layout = draw.getTextBox().getLayoutList()[0]
    const oldIndex = layout.index
    draw.getRange().setRange(1, 1)
    context.command.executeInsertElementList([{ value: 'inserted' }])
    const nextLayout = draw.getTextBox().getLayoutList()[0]
    expect(nextLayout.element).toBe(layout.element)
    expect(nextLayout.index).toBe(oldIndex + 8)
    expect(nextLayout.positionList.length).toBe(layout.positionList.length)
  })

  it('粘贴或直接插入锚点元素时同样登记文本框', () => {
    draw = createDraw([{ value: 'body' }]).draw
    draw.getRange().setRange(2, 2)
    draw.insertElementList([createTextBoxElement('hello')], {
      isSubmitHistory: false
    })
    const layout = draw.getTextBox().getLayoutList()[0]
    expect(layout).toBeDefined()
    expect(draw.getOriginalMainElementList()[layout.index].id).toBe('box-1')
    expect(layout.positionList.length).toBe(6)
  })

  it('跨页拖动后锚点移动到目标页段落', () => {
    draw = createDraw([
      createTextBoxElement('hello'),
      { value: 'page one\n'.repeat(80) }
    ]).draw
    const layout = draw.getTextBox().getLayoutList()[0]
    const sourcePageNo = layout.pageNo
    expect(sourcePageNo).toBe(0)
    const targetPageNo = draw.getPageRowList().length - 1
    expect(targetPageNo).toBeGreaterThan(sourcePageNo)

    const targetIndex = draw
      .getTextBox()
      .moveAnchor(layout, 300, 200, targetPageNo)!
    expect(targetIndex).not.toBeNull()
    expect(draw.getOriginalMainElementList()[targetIndex]).toBe(layout.element)
    // 锚点移动到目标页段落末尾
    expect(draw.getOriginalMainElementList()[targetIndex + 1].value).toBe(ZERO)
    draw.render({ isLazy: false, isSubmitHistory: false })
    const nextLayout = draw.getTextBox().getLayoutList()[0]
    expect(nextLayout.pageNo).toBe(targetPageNo)
    expect(nextLayout.index).toBe(targetIndex)
  })

  it('拖到页眉区域时锚点落在目标页首段末尾', () => {
    draw = createDraw(
      [createTextBoxElement('hello'), { value: 'page one\n'.repeat(80) }],
      {},
      [{ value: 'header\n' }]
    ).draw
    const layout = draw.getTextBox().getLayoutList()[0]
    const targetPageNo = draw.getPageRowList().length - 1
    // 文本框拖出页面顶部，中心点落在页眉区域
    const targetIndex = draw
      .getTextBox()
      .moveAnchor(layout, 300, -40, targetPageNo)!
    expect(targetIndex).not.toBeNull()
    const firstRow = draw.getPageRowList()[targetPageNo][0]
    expect(targetIndex).toBeGreaterThanOrEqual(firstRow.startIndex)
    expect(draw.getOriginalMainElementList()[targetIndex + 1].value).toBe(ZERO)
    draw.render({ isLazy: false, isSubmitHistory: false })
    expect(draw.getTextBox().getLayoutList()[0].pageNo).toBe(targetPageNo)
  })

  it('属性更新与页面缩放同步到内嵌排版', () => {
    const context = createDraw([
      { value: 'body' },
      createTextBoxElement('hello world '.repeat(30))
    ])
    draw = context.draw
    const layout = draw.getTextBox().getLayoutList()[0]
    const rowCount = layout.rowList.length

    context.command.executeSetTextBoxProperties({
      id: 'box-1',
      x: 60,
      y: 80,
      width: 100,
      height: 50
    })
    const resized = draw.getTextBox().getLayoutList()[0]
    expect(resized.x).toBe(60)
    expect(resized.y).toBe(80)
    expect(resized.width).toBe(100)
    expect(resized.height).toBe(50)
    // 变窄后换行增多
    expect(resized.rowList.length).toBeGreaterThan(rowCount)
    expect(resized.positionList[0].coordinate.leftTop[0]).toBe(65)

    draw.setPageScale(2)
    draw.render({ isLazy: false, isSubmitHistory: false })
    const scaled = draw.getTextBox().getLayoutList()[0]
    expect(scaled.x).toBe(120)
    expect(scaled.width).toBe(200)
    expect(scaled.height).toBe(100)
    expect(scaled.positionList[0].coordinate.leftTop[0]).toBe(130)
  })

  it('删除文本框只移除锚点', () => {
    const context = createDraw([
      { value: 'body' },
      createTextBoxElement('hello')
    ])
    draw = context.draw
    const before = draw.getOriginalMainElementList().length
    context.command.executeLocationTextBox('box-1')
    context.command.executeDeleteTextBox()
    expect(
      draw
        .getOriginalMainElementList()
        .some(element => element.type === ElementType.TEXT_BOX)
    ).toBe(false)
    expect(draw.getOriginalMainElementList().length).toBe(before - 1)
    expect(draw.getTextBox().getLayoutList()).toHaveLength(0)
    expect(draw.getPosition().getPositionContext().isTextBox).toBeFalsy()
  })

  it('文本提取包含文本框内容', () => {
    const elementList = [{ value: 'body' }, createTextBoxElement('hello')]
    const editorOptions = mergeOption({})
    formatElementList(elementList, {
      editorOptions,
      isForceCompensation: true
    })
    expect(getTextFromElementList(elementList)).toContain('hello')
  })
})
