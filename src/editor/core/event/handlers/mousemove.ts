import { ImageDisplay } from '../../../dataset/enum/Common'
import { ControlComponent } from '../../../dataset/enum/Control'
import { ElementType } from '../../../dataset/enum/Element'
import { CanvasEvent } from '../CanvasEvent'
import { getPagePointer } from '../pagePointer'

export function mousemove(evt: MouseEvent, host: CanvasEvent) {
  const draw = host.getDraw()
  // 留痕模式：hover 到带 trace 标记的元素时显示作者/时间浮窗
  draw.getTraceParticle().handleMouseMove(evt)
  // 悬浮提示：hover 到配置了 hint 的元素时显示提示浮窗
  draw.getHintParticle().handleMouseMove(evt)
  const pointer = getPagePointer(evt, draw.getPageContainer())
  if (!pointer) return
  // 是否是拖拽文字
  if (host.isAllowDrag) {
    if (host.paragraphDrag) {
      pointer.page.style.cursor = 'grabbing'
    }
    // 是否允许拖拽到选区
    const { x, y } = pointer
    const { startIndex, endIndex } = host.cacheRange!
    const positionList = host.cachePositionList!
    for (let p = startIndex + 1; p <= endIndex; p++) {
      const {
        coordinate: { leftTop, rightBottom }
      } = positionList[p]
      if (
        x >= leftTop[0] &&
        x <= rightBottom[0] &&
        y >= leftTop[1] &&
        y <= rightBottom[1]
      ) {
        return
      }
    }
    const cacheStartIndex = host.cacheRange?.startIndex
    if (cacheStartIndex) {
      // 浮动元素拖拽调整位置
      const dragElement = host.cacheElementList![cacheStartIndex]
      if (
        dragElement?.type === ElementType.IMAGE &&
        (dragElement.imgDisplay === ImageDisplay.SURROUND ||
          dragElement.imgDisplay === ImageDisplay.FLOAT_TOP ||
          dragElement.imgDisplay === ImageDisplay.FLOAT_BOTTOM)
      ) {
        draw.getPreviewer().clearResizer()
        draw.getImageParticle().dragFloatImage(evt.movementX, evt.movementY)
      }
    }
    host.dragover(evt)
    host.isAllowDrop = true
    return
  }
  if (!host.isAllowSelection) {
    const paragraphDragParticle = draw.getParagraphDragParticle()
    if (paragraphDragParticle.isEnabled()) {
      const hover = paragraphDragParticle.updateHover(
        pointer.x,
        pointer.y,
        pointer.pageNo
      )
      pointer.page.style.cursor = hover.isHit
        ? 'grab'
        : draw.getPainterStyle()
          ? 'copy'
          : 'text'
      if (hover.isChanged) {
        draw.render({
          isCompute: false,
          isSubmitHistory: false,
          isSetCursor: false
        })
      }
    }
  }
  if (!host.isAllowSelection || !host.mouseDownStartPosition) return
  draw.setPageNo(pointer.pageNo)
  // 结束位置
  const position = draw.getPosition()
  const positionResult = position.getPositionByXY({
    x: pointer.x,
    y: pointer.y,
    pageNo: pointer.pageNo
  })
  if (!~positionResult.index) return
  const {
    index,
    isTable,
    isFootnote,
    footnoteId,
    footnoteValueIndex,
    isTextBox,
    textBoxId,
    textBoxValueIndex,
    isShape,
    shapeId,
    shapeValueIndex,
    tdValueIndex,
    tdIndex,
    trIndex,
    tableId,
    trId,
    tdId,
    tablePath,
    bidiAffinity
  } = positionResult
  const {
    index: startIndex,
    isTable: startIsTable,
    isFootnote: startIsFootnote,
    footnoteId: startFootnoteId,
    isTextBox: startIsTextBox,
    textBoxId: startTextBoxId,
    isShape: startIsShape,
    shapeId: startShapeId,
    tdIndex: startTdIndex,
    trIndex: startTrIndex,
    tableId: startTableId
  } = host.mouseDownStartPosition
  // 正文、文本框、形状、脚注及各自之间的数据下标不共享，禁止跨上下文选区
  if (
    !!startIsTextBox !== !!isTextBox ||
    (isTextBox && startTextBoxId !== textBoxId) ||
    !!startIsShape !== !!isShape ||
    (isShape && startShapeId !== shapeId) ||
    !!startIsFootnote !== !!isFootnote ||
    (isFootnote && startFootnoteId !== footnoteId)
  ) {
    return
  }
  const endIndex = isTextBox
    ? textBoxValueIndex!
    : isShape
      ? shapeValueIndex!
      : isFootnote
        ? footnoteValueIndex!
        : isTable
          ? tdValueIndex!
          : index
  // 判断是否是表格跨行/列
  const rangeManager = draw.getRange()
  if (
    isTable &&
    startIsTable &&
    startTableId === tableId &&
    (tdIndex !== startTdIndex || trIndex !== startTrIndex)
  ) {
    rangeManager.setRange(
      endIndex,
      endIndex,
      tableId,
      startTdIndex,
      tdIndex,
      startTrIndex,
      trIndex
    )
    position.setPositionContext({
      isTable,
      index,
      trIndex,
      tdIndex,
      tdId,
      trId,
      tableId,
      tablePath
    })
  } else {
    let end = ~endIndex ? endIndex : 0
    // 开始或结束位置存在表格，但是非相同表格则忽略选区设置
    if ((startIsTable || isTable) && startTableId !== tableId) return
    // 开始位置
    let start = startIndex
    if (start > end) {
      ;[start, end] = [end, start]
    }
    if (start === end) return
    // 背景文本禁止选区
    const elementList = draw.getElementList()
    const startElement = elementList[start + 1]
    const endElement = elementList[end]
    if (
      startElement?.controlComponent === ControlComponent.PLACEHOLDER &&
      endElement?.controlComponent === ControlComponent.PLACEHOLDER &&
      startElement.controlId === endElement.controlId
    ) {
      return
    }
    rangeManager.setRange(start, end)
    rangeManager.setBidiAffinity(bidiAffinity)
  }
  // 绘制
  draw.render({
    isSubmitHistory: false,
    isSetCursor: false,
    isCompute: false
  })
}
