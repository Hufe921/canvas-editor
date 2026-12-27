import './style.css'
import prism from 'prismjs'
import Editor, {
  BackendType,
  BlockType,
  CheckboxMarkType,
  Command,
  ControlState,
  ControlType,
  EditorMode,
  EditorZone,
  ElementType,
  IBlock,
  ICatalogItem,
  IEditorData,
  IEditorResult,
  IElement,
  ITabStop,
  KeyMap,
  ListStyle,
  ListType,
  PageLayout,
  PageMode,
  PaperDirection,
  RowFlex,
  TabStopLeader,
  TabStopType,
  TextDecorationStyle,
  TextDirection,
  TitleLevel,
  SHAPE_CATALOG,
  getShapePathData,
  splitText
} from './editor'
import type { IControlNumberFormat } from './editor/interface/Control'
import type { ISetShapePropertiesOption } from './editor/interface/Shape'
import { Dialog } from './components/dialog/Dialog'
import request from './utils/request'
import { queryParams } from './utils'
import { formatPrismToken } from './utils/prism'
import { Signature } from './components/signature/Signature'
import { debounce, nextTick, scrollIntoView } from './utils'

const isApple =
  typeof navigator !== 'undefined' && /Mac OS X/.test(navigator.userAgent)

let contentChangeCount = 0
window.onbeforeunload = function () {
  return contentChangeCount > 1 ? false : null
}

window.onload = function () {
  init()
}

interface IComment {
  id: string
  content: string
  userName: string
  rangeText: string
  createdDate: string
}
type IResult = IEditorResult & {
  comment?: IComment[]
}

let id: number
let name: string
let user: string | null
async function init() {
  user = queryParams('user')
  // 菜单
  const articleList = await getArticleList()
  appendArticle(articleList)
  const articleAddDom = document.querySelector<HTMLDivElement>('.article-add')!
  articleAddDom.onclick = () => {
    createArticle()
  }
  const articleBtnDom = document.querySelector<HTMLDivElement>('.article-btn')!
  articleBtnDom.onclick = () => {
    document
      .querySelector<HTMLDivElement>('.article-container')!
      .classList.toggle('visible')
  }
  // 文章
  const idParam = queryParams('id')
  id = idParam ? Number(idParam) : articleList[0].id
  const article = await getArticleDetail(id)
  name = article.name
  let value: Partial<Omit<IResult, 'data'>> = {}
  let data: IEditorData = {
    main: []
  }
  try {
    const content = <IResult>JSON.parse(article.content)
    const { data: contentData, ...rest } = content
    const editorData = <IEditorData | IElement[]>contentData || []
    // 兼容无页眉时数据结构
    const isExistPageHeader = !Array.isArray(editorData)
    data = {
      header: isExistPageHeader ? editorData.header : [],
      main: isExistPageHeader ? editorData.main : editorData,
      footer: isExistPageHeader ? editorData.footer : []
    }
    if (!Array.isArray(rest.comment)) {
      rest.comment = []
    }
    value = rest
  } catch (error) {
    console.error('数据格式错误: ', error)
    alert('数据格式错误')
  }
  initEditorInstance(
    data,
    value.options ? { ...value.options, comment: value.comment } : value
  )
}

function initEditorInstance(
  data: IEditorData,
  options: Partial<Omit<IResult, 'data'>>
) {
  // 1. 初始化编辑器
  const container = document.querySelector<HTMLDivElement>('.editor')!
  const backend = new URLSearchParams(window.location.search).get('backend')
  const instance = new Editor(
    container,
    {
      header:
        data.header && data.header.length
          ? data.header
          : [
              {
                value: name,
                color: '#AAAAAA',
                rowFlex: RowFlex.CENTER
              }
            ],
      main: data.main,
      footer: data.footer
    },
    {
      ...options,
      maskMargin: [60, 0, 30, 0], // 菜单栏高度60，底部工具栏30为遮盖层
      ...(backend === BackendType.SVG || backend === BackendType.CANVAS
        ? { backend }
        : {})
    }
  )
  console.log('实例: ', instance)
  // cypress使用
  Reflect.set(window, 'editor', instance)
  // canvas-editor-devtools使用
  Reflect.set(window, '__CANVAS_EDITOR_INSTANCE__', instance)

  // 菜单弹窗销毁
  window.addEventListener(
    'click',
    evt => {
      const visibleDom = document.querySelector('.visible')
      if (!visibleDom || visibleDom.contains(<Node>evt.target)) return
      visibleDom.classList.remove('visible')
    },
    {
      capture: true
    }
  )

  // 2. | 撤销 | 重做 | 格式刷 | 清除格式 |
  const undoDom = document.querySelector<HTMLDivElement>('.menu-item__undo')!
  undoDom.title = `撤销(${isApple ? '⌘' : 'Ctrl'}+Z)`
  undoDom.onclick = function () {
    console.log('undo')
    instance.command.executeUndo()
  }

  const redoDom = document.querySelector<HTMLDivElement>('.menu-item__redo')!
  redoDom.title = `重做(${isApple ? '⌘' : 'Ctrl'}+Y)`
  redoDom.onclick = function () {
    console.log('redo')
    instance.command.executeRedo()
  }

  const painterDom = document.querySelector<HTMLDivElement>(
    '.menu-item__painter'
  )!

  let isFirstClick = true
  let painterTimeout: number
  painterDom.onclick = function () {
    if (isFirstClick) {
      isFirstClick = false
      painterTimeout = window.setTimeout(() => {
        console.log('painter-click')
        isFirstClick = true
        instance.command.executePainter({
          isDblclick: false
        })
      }, 200)
    } else {
      window.clearTimeout(painterTimeout)
    }
  }

  painterDom.ondblclick = function () {
    console.log('painter-dblclick')
    isFirstClick = true
    window.clearTimeout(painterTimeout)
    instance.command.executePainter({
      isDblclick: true
    })
  }

  document.querySelector<HTMLDivElement>('.menu-item__format')!.onclick =
    function () {
      console.log('format')
      instance.command.executeFormat()
    }

  // 3. | 字体 | 字体变大 | 字体变小 | 加粗 | 斜体 | 下划线 | 删除线 | 上标 | 下标 | 字体颜色 | 背景色 |
  const fontDom = document.querySelector<HTMLDivElement>('.menu-item__font')!
  const fontSelectDom = fontDom.querySelector<HTMLDivElement>('.select')!
  const fontOptionDom = fontDom.querySelector<HTMLDivElement>('.options')!
  fontDom.onclick = function () {
    console.log('font')
    fontOptionDom.classList.toggle('visible')
  }
  fontOptionDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    instance.command.executeFont(li.dataset.family!)
  }

  const sizeSetDom = document.querySelector<HTMLDivElement>('.menu-item__size')!
  const sizeSelectDom = sizeSetDom.querySelector<HTMLDivElement>('.select')!
  const sizeOptionDom = sizeSetDom.querySelector<HTMLDivElement>('.options')!
  sizeSetDom.title = `设置字号`
  sizeSetDom.onclick = function () {
    console.log('size')
    sizeOptionDom.classList.toggle('visible')
  }
  sizeOptionDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    instance.command.executeSize(Number(li.dataset.size!))
  }

  const sizeAddDom = document.querySelector<HTMLDivElement>(
    '.menu-item__size-add'
  )!
  sizeAddDom.title = `增大字号(${isApple ? '⌘' : 'Ctrl'}+[)`
  sizeAddDom.onclick = function () {
    console.log('size-add')
    instance.command.executeSizeAdd()
  }

  const sizeMinusDom = document.querySelector<HTMLDivElement>(
    '.menu-item__size-minus'
  )!
  sizeMinusDom.title = `减小字号(${isApple ? '⌘' : 'Ctrl'}+])`
  sizeMinusDom.onclick = function () {
    console.log('size-minus')
    instance.command.executeSizeMinus()
  }

  const boldDom = document.querySelector<HTMLDivElement>('.menu-item__bold')!
  boldDom.title = `加粗(${isApple ? '⌘' : 'Ctrl'}+B)`
  boldDom.onclick = function () {
    console.log('bold')
    instance.command.executeBold()
  }

  const italicDom =
    document.querySelector<HTMLDivElement>('.menu-item__italic')!
  italicDom.title = `斜体(${isApple ? '⌘' : 'Ctrl'}+I)`
  italicDom.onclick = function () {
    console.log('italic')
    instance.command.executeItalic()
  }

  const underlineDom = document.querySelector<HTMLDivElement>(
    '.menu-item__underline'
  )!
  underlineDom.title = `下划线(${isApple ? '⌘' : 'Ctrl'}+U)`
  const underlineOptionDom =
    underlineDom.querySelector<HTMLDivElement>('.options')!
  underlineDom.querySelector<HTMLSpanElement>('.select')!.onclick =
    function () {
      underlineOptionDom.classList.toggle('visible')
    }
  underlineDom.querySelector<HTMLElement>('i')!.onclick = function () {
    console.log('underline')
    instance.command.executeUnderline()
    underlineOptionDom.classList.remove('visible')
  }
  underlineDom.querySelector<HTMLUListElement>('ul')!.onmousedown = function (
    evt
  ) {
    const li = evt.target as HTMLLIElement
    const decorationStyle = <TextDecorationStyle>li.dataset.decorationStyle
    instance.command.executeUnderline({
      style: decorationStyle
    })
    underlineOptionDom.classList.remove('visible')
  }

  const strikeoutDom = document.querySelector<HTMLDivElement>(
    '.menu-item__strikeout'
  )!
  strikeoutDom.onclick = function () {
    console.log('strikeout')
    instance.command.executeStrikeout()
  }

  const superscriptDom = document.querySelector<HTMLDivElement>(
    '.menu-item__superscript'
  )!
  superscriptDom.title = `上标(${isApple ? '⌘' : 'Ctrl'}+Shift+,)`
  superscriptDom.onclick = function () {
    console.log('superscript')
    instance.command.executeSuperscript()
  }

  const subscriptDom = document.querySelector<HTMLDivElement>(
    '.menu-item__subscript'
  )!
  subscriptDom.title = `下标(${isApple ? '⌘' : 'Ctrl'}+Shift+.)`
  subscriptDom.onclick = function () {
    console.log('subscript')
    instance.command.executeSubscript()
  }

  const colorControlDom = document.querySelector<HTMLInputElement>('#color')!
  colorControlDom.oninput = function () {
    instance.command.executeColor(colorControlDom.value)
  }
  const colorDom = document.querySelector<HTMLDivElement>('.menu-item__color')!
  const colorSpanDom = colorDom.querySelector('span')!
  colorDom.onclick = function () {
    console.log('color')
    colorControlDom.click()
  }

  const highlightControlDom =
    document.querySelector<HTMLInputElement>('#highlight')!
  highlightControlDom.oninput = function () {
    instance.command.executeHighlight(highlightControlDom.value)
  }
  const highlightDom = document.querySelector<HTMLDivElement>(
    '.menu-item__highlight'
  )!
  const highlightSpanDom = highlightDom.querySelector('span')!
  highlightDom.onclick = function () {
    console.log('highlight')
    highlightControlDom?.click()
  }

  const titleDom = document.querySelector<HTMLDivElement>('.menu-item__title')!
  const titleSelectDom = titleDom.querySelector<HTMLDivElement>('.select')!
  const titleOptionDom = titleDom.querySelector<HTMLDivElement>('.options')!
  titleOptionDom.querySelectorAll('li').forEach((li, index) => {
    li.title = `Ctrl+${isApple ? 'Option' : 'Alt'}+${index}`
  })

  titleDom.onclick = function () {
    console.log('title')
    titleOptionDom.classList.toggle('visible')
  }
  titleOptionDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    const level = <TitleLevel>li.dataset.level
    instance.command.executeTitle(level || null)
  }

  const leftDom = document.querySelector<HTMLDivElement>('.menu-item__left')!
  leftDom.title = `左对齐(${isApple ? '⌘' : 'Ctrl'}+L)`
  leftDom.onclick = function () {
    console.log('left')
    instance.command.executeRowFlex(RowFlex.LEFT)
  }

  const centerDom =
    document.querySelector<HTMLDivElement>('.menu-item__center')!
  centerDom.title = `居中对齐(${isApple ? '⌘' : 'Ctrl'}+E)`
  centerDom.onclick = function () {
    console.log('center')
    instance.command.executeRowFlex(RowFlex.CENTER)
  }

  const rightDom = document.querySelector<HTMLDivElement>('.menu-item__right')!
  rightDom.title = `右对齐(${isApple ? '⌘' : 'Ctrl'}+R)`
  rightDom.onclick = function () {
    console.log('right')
    instance.command.executeRowFlex(RowFlex.RIGHT)
  }

  const alignmentDom = document.querySelector<HTMLDivElement>(
    '.menu-item__alignment'
  )!
  alignmentDom.title = `两端对齐(${isApple ? '⌘' : 'Ctrl'}+J)`
  alignmentDom.onclick = function () {
    console.log('alignment')
    instance.command.executeRowFlex(RowFlex.ALIGNMENT)
  }

  const justifyDom = document.querySelector<HTMLDivElement>(
    '.menu-item__justify'
  )!
  justifyDom.title = `分散对齐(${isApple ? '⌘' : 'Ctrl'}+Shift+J)`
  justifyDom.onclick = function () {
    console.log('justify')
    instance.command.executeRowFlex(RowFlex.JUSTIFY)
  }

  const rowMarginDom = document.querySelector<HTMLDivElement>(
    '.menu-item__row-margin'
  )!
  const rowOptionDom = rowMarginDom.querySelector<HTMLDivElement>('.options')!
  rowMarginDom.onclick = function () {
    console.log('row-margin')
    rowOptionDom.classList.toggle('visible')
  }
  rowOptionDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    instance.command.executeRowMargin(Number(li.dataset.rowmargin!))
  }

  const spacingDom = document.querySelector<HTMLDivElement>(
    '.menu-item__spacing'
  )!
  const spacingIconDom = spacingDom.querySelector<HTMLElement>('i')!
  const spacingOptionDom = spacingDom.querySelector<HTMLDivElement>('.options')!
  const spacingBeforeInputDom =
    spacingOptionDom.querySelector<HTMLInputElement>(
      '[data-spacingbefore-input]'
    )!
  const spacingAfterInputDom = spacingOptionDom.querySelector<HTMLInputElement>(
    '[data-spacingafter-input]'
  )!
  spacingIconDom.onclick = function () {
    console.log('spacing')
    const isVisible = spacingOptionDom.classList.toggle('visible')
    if (isVisible) renderTabStopRows(latestTabStops)
  }
  spacingOptionDom.onclick = function (evt) {
    evt.stopPropagation()
  }
  const changeSpacingBefore = (value: number) => {
    const spacing = Math.max(0, Math.round(value) || 0)
    spacingBeforeInputDom.value = `${spacing}`
    instance.command.executeSpacingBefore(spacing)
  }
  const changeSpacingAfter = (value: number) => {
    const spacing = Math.max(0, Math.round(value) || 0)
    spacingAfterInputDom.value = `${spacing}`
    instance.command.executeSpacingAfter(spacing)
  }
  spacingOptionDom.querySelector<HTMLButtonElement>(
    '[data-spacingbefore-decrease]'
  )!.onclick = () =>
    changeSpacingBefore(Number(spacingBeforeInputDom.value) - 6)
  spacingOptionDom.querySelector<HTMLButtonElement>(
    '[data-spacingbefore-increase]'
  )!.onclick = () =>
    changeSpacingBefore(Number(spacingBeforeInputDom.value) + 6)
  spacingOptionDom.querySelector<HTMLButtonElement>(
    '[data-spacingafter-decrease]'
  )!.onclick = () => changeSpacingAfter(Number(spacingAfterInputDom.value) - 6)
  spacingOptionDom.querySelector<HTMLButtonElement>(
    '[data-spacingafter-increase]'
  )!.onclick = () => changeSpacingAfter(Number(spacingAfterInputDom.value) + 6)
  spacingBeforeInputDom.onchange = () =>
    changeSpacingBefore(Number(spacingBeforeInputDom.value))
  spacingAfterInputDom.onchange = () =>
    changeSpacingAfter(Number(spacingAfterInputDom.value))

  // 段落缩进（与段落间距同弹窗维护）
  const indentInputMap: Record<string, HTMLInputElement> = {}
  const indentConfig = [
    {
      key: 'indentleft',
      execute: (value: number) => instance.command.executeIndentLeft(value),
      clampMin: 0
    },
    {
      key: 'indentright',
      execute: (value: number) => instance.command.executeIndentRight(value),
      clampMin: 0
    },
    {
      key: 'indentfirstline',
      execute: (value: number) => instance.command.executeIndentFirstLine(value)
    }
  ]
  indentConfig.forEach(({ key, execute, clampMin }) => {
    const input = spacingOptionDom.querySelector<HTMLInputElement>(
      `[data-${key}-input]`
    )!
    indentInputMap[key] = input
    const change = (value: number) => {
      let indent = Math.round(value) || 0
      if (clampMin !== undefined) indent = Math.max(clampMin, indent)
      input.value = `${indent}`
      execute(indent)
    }
    spacingOptionDom.querySelector<HTMLButtonElement>(
      `[data-${key}-decrease]`
    )!.onclick = () => change(Number(input.value) - 16)
    spacingOptionDom.querySelector<HTMLButtonElement>(
      `[data-${key}-increase]`
    )!.onclick = () => change(Number(input.value) + 16)
    input.onchange = () => change(Number(input.value))
  })

  // 制表位（结构化行编辑：位置 + 前导符；右上清除、底部添加）
  const tabStopRowsDom = spacingOptionDom.querySelector<HTMLDivElement>(
    '[data-tabstops-rows]'
  )!
  let latestTabStops: ITabStop[] = []
  const TABSTOP_TYPE_OPTIONS = [
    { value: TabStopType.LEFT, label: '左对齐' },
    { value: TabStopType.CENTER, label: '居中对齐' },
    { value: TabStopType.RIGHT, label: '右对齐' }
  ]
  const TABSTOP_LEADER_OPTIONS = [
    { value: '', label: '无' },
    { value: 'dot', label: '点线' },
    { value: 'hyphen', label: '横线' },
    { value: 'underline', label: '下划线' }
  ]
  const TABSTOP_DELETE_ICON =
    '<svg viewBox="0 0 1024 1024" width="12" height="12"><path fill="currentColor" d="M820.1 68.3H649V42.5c0-23.6-19.1-42.7-42.7-42.7H417.7c-23.6 0-42.7 19.1-42.7 42.7v25.8H203.9c-23.6 0-42.7 19.1-42.7 42.7v68.3c0 23.6 19.1 42.7 42.7 42.7h616.2c23.6 0 42.7-19.1 42.7-42.7V111c0-23.6-19.1-42.7-42.7-42.7zM853.9 264.7H170.1c-28.3 0-51.2 22.9-51.2 51.2v34.1c0 28.3 22.9 51.2 51.2 51.2h17.1v563.2c0 32.5 26.3 59.7 59.7 59.7h529.1c32.5 0 59.7-26.3 59.7-59.7V401.1h17.1c28.3 0 51.2-22.9 51.2-51.2v-34.1c0-28.3-22.9-51.2-51.2-51.2z"/></svg>'
  function renderTabStopRows(stops: ITabStop[]) {
    tabStopRowsDom.innerHTML = ''
    stops.forEach(stop => {
      const row = document.createElement('div')
      row.className = 'tabstop-row'
      const positionInput = document.createElement('input')
      positionInput.type = 'number'
      positionInput.min = '1'
      positionInput.placeholder = '位置'
      positionInput.className = 'tabstop-row__position'
      positionInput.value = `${stop.position}`
      const typeSelect = document.createElement('select')
      typeSelect.className = 'tabstop-row__type'
      TABSTOP_TYPE_OPTIONS.forEach(({ value, label }) => {
        const option = document.createElement('option')
        option.value = value
        option.text = label
        if ((stop.type || TabStopType.LEFT) === value) option.selected = true
        typeSelect.appendChild(option)
      })
      const leaderSelect = document.createElement('select')
      leaderSelect.className = 'tabstop-row__leader'
      TABSTOP_LEADER_OPTIONS.forEach(({ value, label }) => {
        const option = document.createElement('option')
        option.value = value
        option.text = label
        if ((stop.leader || '') === value) option.selected = true
        leaderSelect.appendChild(option)
      })
      const deleteButton = document.createElement('button')
      deleteButton.type = 'button'
      deleteButton.className = 'tabstop-row__delete'
      deleteButton.title = '删除'
      deleteButton.innerHTML = TABSTOP_DELETE_ICON
      row.append(positionInput, typeSelect, leaderSelect, deleteButton)
      tabStopRowsDom.appendChild(row)
    })
  }
  const collectTabStops = (): ITabStop[] => {
    const stops: ITabStop[] = []
    tabStopRowsDom.querySelectorAll('.tabstop-row').forEach(row => {
      const position = Number(
        row.querySelector<HTMLInputElement>('.tabstop-row__position')!.value
      )
      if (!(position > 0)) return
      const type = (<HTMLSelectElement>row.querySelector('.tabstop-row__type')!)
        .value as TabStopType
      const leader = (<HTMLSelectElement>(
        row.querySelector('.tabstop-row__leader')!
      )).value as TabStopLeader
      stops.push({
        position: Math.round(position),
        type,
        ...(leader ? { leader } : {})
      })
    })
    return stops.sort((a, b) => a.position - b.position)
  }
  const applyTabStops = () => {
    instance.command.executeSetTabStops(collectTabStops())
  }
  tabStopRowsDom.addEventListener('change', applyTabStops)
  tabStopRowsDom.addEventListener('click', evt => {
    const deleteButton = (evt.target as HTMLElement).closest(
      '.tabstop-row__delete'
    )
    if (!deleteButton) return
    deleteButton.closest('.tabstop-row')!.remove()
    applyTabStops()
  })
  spacingOptionDom
    .querySelector<HTMLButtonElement>('[data-tabstops-clear]')!
    .addEventListener('click', () => {
      renderTabStopRows([])
      instance.command.executeSetTabStops([])
    })
  spacingOptionDom
    .querySelector<HTMLButtonElement>('[data-tabstops-add]')!
    .addEventListener('click', () => {
      const stops = collectTabStops()
      const lastPosition = stops.length ? stops[stops.length - 1].position : 0
      renderTabStopRows([
        ...stops,
        { position: lastPosition + 64, type: TabStopType.LEFT }
      ])
    })

  const listDom = document.querySelector<HTMLDivElement>('.menu-item__list')!
  listDom.title = `列表(${isApple ? '⌘' : 'Ctrl'}+Shift+U)`
  const listOptionDom = listDom.querySelector<HTMLDivElement>('.options')!
  listDom.onclick = function () {
    console.log('list')
    listOptionDom.classList.toggle('visible')
  }
  listOptionDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    const listType = <ListType>li.dataset.listType || null
    const listStyle = <ListStyle>(<unknown>li.dataset.listStyle)
    instance.command.executeList(listType, listStyle)
  }

  // 4. | 表格 | 图片 | 超链接 | 分割线 | 水印 | 代码块 | 分隔符 | 控件 | 复选框 | LaTeX | 日期选择器
  const tableDom = document.querySelector<HTMLDivElement>('.menu-item__table')!
  const tablePanelContainer = document.querySelector<HTMLDivElement>(
    '.menu-item__table__collapse'
  )!
  const tableClose = document.querySelector<HTMLDivElement>('.table-close')!
  const tableTitle = document.querySelector<HTMLDivElement>('.table-select')!
  const tablePanel = document.querySelector<HTMLDivElement>('.table-panel')!
  // 绘制行列
  const tableCellList: HTMLDivElement[][] = []
  for (let i = 0; i < 10; i++) {
    const tr = document.createElement('tr')
    tr.classList.add('table-row')
    const trCellList: HTMLDivElement[] = []
    for (let j = 0; j < 10; j++) {
      const td = document.createElement('td')
      td.classList.add('table-cel')
      tr.append(td)
      trCellList.push(td)
    }
    tablePanel.append(tr)
    tableCellList.push(trCellList)
  }
  let colIndex = 0
  let rowIndex = 0
  // 移除所有格选择
  function removeAllTableCellSelect() {
    tableCellList.forEach(tr => {
      tr.forEach(td => td.classList.remove('active'))
    })
  }
  // 设置标题内容
  function setTableTitle(payload: string) {
    tableTitle.innerText = payload
  }
  // 恢复初始状态
  function recoveryTable() {
    // 还原选择样式、标题、选择行列
    removeAllTableCellSelect()
    setTableTitle('插入')
    colIndex = 0
    rowIndex = 0
    // 隐藏panel
    tablePanelContainer.style.display = 'none'
  }
  tableDom.onclick = function () {
    console.log('table')
    tablePanelContainer!.style.display = 'block'
  }
  tablePanel.onmousemove = function (evt) {
    const celSize = 16
    const rowMarginTop = 10
    const celMarginRight = 6
    const { offsetX, offsetY } = evt
    // 移除所有选择
    removeAllTableCellSelect()
    colIndex = Math.ceil(offsetX / (celSize + celMarginRight)) || 1
    rowIndex = Math.ceil(offsetY / (celSize + rowMarginTop)) || 1
    // 改变选择样式
    tableCellList.forEach((tr, trIndex) => {
      tr.forEach((td, tdIndex) => {
        if (tdIndex < colIndex && trIndex < rowIndex) {
          td.classList.add('active')
        }
      })
    })
    // 改变表格标题
    setTableTitle(`${rowIndex}×${colIndex}`)
  }
  tableClose.onclick = function () {
    recoveryTable()
  }
  tablePanel.onclick = function () {
    // 应用选择
    instance.command.executeInsertTable(rowIndex, colIndex)
    recoveryTable()
  }

  const imageDom = document.querySelector<HTMLDivElement>('.menu-item__image')!
  const imageFileDom = document.querySelector<HTMLInputElement>('#image')!
  imageDom.onclick = function () {
    imageFileDom.click()
  }
  imageFileDom.onchange = function () {
    const file = imageFileDom.files![0]!
    const fileReader = new FileReader()
    fileReader.readAsDataURL(file)
    fileReader.onload = function () {
      // 计算宽高
      const image = new Image()
      const value = fileReader.result as string
      image.src = value
      image.onload = function () {
        instance.command.executeImage({
          value,
          width: image.width,
          height: image.height
        })
        imageFileDom.value = ''
      }
    }
  }

  const shapeDom = document.querySelector<HTMLDivElement>('.menu-item__shape')!
  const shapePanelDom = shapeDom.querySelector<HTMLDivElement>('.shape-panel')!
  const shapeCatalogDom =
    shapeDom.querySelector<HTMLDivElement>('.shape-catalog')!
  const shapeFormatDom =
    shapeDom.querySelector<HTMLDivElement>('.shape-format')!
  let activeShapeElement: IElement | null = null
  shapeDom.onclick = evt => {
    if ((evt.target as HTMLElement).closest('.shape-panel')) return
    const element = instance.command.getRangeContext()?.startElement
    updateShapeFormat(element?.type === ElementType.SHAPE ? element : null)
    shapePanelDom.classList.toggle('visible')
  }
  const appendShapeGroup = (
    groupName: string,
    items: { type: string; name: string; isLine?: boolean }[]
  ) => {
    const section = document.createElement('section')
    const title = document.createElement('div')
    title.className = 'shape-group__title'
    title.textContent = groupName
    const list = document.createElement('div')
    list.className = 'shape-group__list'
    items.forEach(item => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'shape-catalog__item'
      button.title = item.name
      button.setAttribute('aria-label', item.name)
      if (item.isLine) button.dataset.line = 'true'
      const path = getShapePathData(item.type, 10, 10, 80, 60)
      button.innerHTML = `<svg viewBox="0 0 100 80"><path d="${path}"></path></svg>`
      const name = document.createElement('span')
      name.textContent = item.name
      button.append(name)
      button.onclick = evt => {
        evt.stopPropagation()
        if (instance.command.executeStartShape(item.type)) {
          shapeDom.classList.add('active')
          shapePanelDom.classList.remove('visible')
        }
      }
      list.append(button)
    })
    section.append(title, list)
    shapeCatalogDom.append(section)
  }
  SHAPE_CATALOG.forEach(group => {
    const groupName = instance.command.executeTranslate(
      `shape.category.${group.category}`
    )
    const items = group.children.map(item => ({
      type: item.type,
      name: instance.command.executeTranslate(`shape.type.${item.type}`),
      isLine: group.category === 'line'
    }))
    appendShapeGroup(groupName, items)
  })
  const updateShapeFormat = (element: IElement | null) => {
    activeShapeElement = element
    shapeFormatDom.classList.toggle('visible', !!element)
  }
  const openShapeDialog = (element: IElement | null, command: Command) => {
    const shape = element?.shape
    const id = element?.id
    if (!element || !shape || !id) return
    const toTransparency = (value?: number) =>
      String(Math.round((1 - (value ?? 1)) * 100))
    const strokeMode =
      shape.strokeWidth === 0
        ? 'none'
        : shape.dashArray?.length
          ? shape.dashArray.join(',') === '2,2'
            ? 'dot'
            : 'dash'
          : 'solid'
    new Dialog({
      title: '形状属性',
      className: 'shape-dialog',
      data: [
        {
          type: 'select',
          label: '填充方式',
          name: 'fillMode',
          value: shape.fillColor === 'transparent' ? 'none' : 'solid',
          options: [
            { label: '纯色', value: 'solid' },
            { label: '无填充', value: 'none' }
          ]
        },
        {
          type: 'select',
          label: '边框线型',
          name: 'strokeMode',
          value: strokeMode,
          options: [
            { label: '实线', value: 'solid' },
            { label: '长虚线', value: 'dash' },
            { label: '点线', value: 'dot' },
            { label: '无边框', value: 'none' }
          ]
        },
        {
          type: 'color',
          label: '填充颜色',
          name: 'fillColor',
          value:
            !shape.fillColor || shape.fillColor === 'transparent'
              ? '#dbeafe'
              : shape.fillColor
        },
        {
          type: 'color',
          label: '边框颜色',
          name: 'strokeColor',
          value: shape.strokeColor || '#2b6cb0'
        },
        {
          type: 'number',
          label: '填充透明度（%）',
          name: 'fillOpacity',
          value: toTransparency(shape.fillOpacity),
          min: 0,
          max: 100
        },
        {
          type: 'number',
          label: '边框透明度（%）',
          name: 'strokeOpacity',
          value: toTransparency(shape.strokeOpacity),
          min: 0,
          max: 100
        },
        {
          type: 'number',
          label: '线条粗细（px）',
          name: 'strokeWidth',
          value: String(shape.strokeWidth ?? 2),
          min: 0,
          step: 1
        },
        {
          type: 'number',
          label: '整体透明度（%）',
          name: 'opacity',
          value: toTransparency(shape.opacity),
          min: 0,
          max: 100
        },
        {
          type: 'number',
          label: '宽度（px）',
          name: 'width',
          value: String(element.width || 0),
          min: 2
        },
        {
          type: 'number',
          label: '高度（px）',
          name: 'height',
          value: String(element.height || 0),
          min: 2
        },
        {
          type: 'number',
          label: '水平位置（px）',
          name: 'x',
          value: String(shape.x ?? 0)
        },
        {
          type: 'number',
          label: '垂直位置（px）',
          name: 'y',
          value: String(shape.y ?? 0)
        },
        {
          type: 'number',
          label: '旋转角度（°）',
          name: 'rotation',
          value: String(shape.rotation ?? 0),
          step: 15
        },
        {
          type: 'number',
          label: '文字字号（px）',
          name: 'fontSize',
          value: String(shape.fontSize ?? 16),
          min: 6
        },
        {
          type: 'textarea',
          label: '文字内容',
          name: 'text',
          value: shape.text || '',
          height: 56
        },
        {
          type: 'color',
          label: '文字颜色',
          name: 'textColor',
          value: shape.textColor || '#1f2937'
        }
      ],
      onConfirm: payload => {
        const values = Object.fromEntries(
          payload.map(item => [item.name, item.value])
        )
        const numberFields = [
          'fillOpacity',
          'strokeOpacity',
          'strokeWidth',
          'opacity',
          'width',
          'height',
          'x',
          'y',
          'rotation',
          'fontSize'
        ]
        if (
          numberFields.some(
            name =>
              !values[name].trim() || !Number.isFinite(Number(values[name]))
          )
        ) {
          return
        }
        const next: ISetShapePropertiesOption = {
          id,
          fillColor:
            values.fillMode === 'none' ? 'transparent' : values.fillColor,
          fillOpacity: 1 - Number(values.fillOpacity) / 100,
          strokeColor: values.strokeColor,
          strokeWidth:
            values.strokeMode === 'none' ? 0 : Number(values.strokeWidth),
          strokeOpacity: 1 - Number(values.strokeOpacity) / 100,
          dashArray:
            values.strokeMode === 'dash'
              ? [6, 3]
              : values.strokeMode === 'dot'
                ? [2, 2]
                : [],
          opacity: 1 - Number(values.opacity) / 100,
          width: Number(values.width),
          height: Number(values.height),
          x: Number(values.x),
          y: Number(values.y),
          rotation: Number(values.rotation),
          text: values.text,
          textColor: values.textColor,
          fontSize: Number(values.fontSize)
        }
        command.executeSetShapeProperties(next)
        shapePanelDom.classList.remove('visible')
        updateShapeFormat(null)
      }
    })
  }
  shapeFormatDom
    .querySelectorAll<HTMLButtonElement>('[data-shape-flip]')
    .forEach(button => {
      button.onclick = () => {
        const shape = activeShapeElement?.shape
        const id = activeShapeElement?.id
        if (!shape || !id) return
        const isHorizontal = button.dataset.shapeFlip === 'horizontal'
        const key = isHorizontal ? 'flipHorizontal' : 'flipVertical'
        instance.command.executeSetShapeProperties({
          id,
          [key]: !shape[key]
        })
      }
    })
  shapeFormatDom.querySelector<HTMLButtonElement>(
    '[data-shape-delete]'
  )!.onclick = () => {
    instance.command.executeDeleteShape()
    shapePanelDom.classList.remove('visible')
    shapeDom.classList.remove('active')
    updateShapeFormat(null)
  }

  const hyperlinkDom = document.querySelector<HTMLDivElement>(
    '.menu-item__hyperlink'
  )!
  hyperlinkDom.onclick = function () {
    console.log('hyperlink')
    new Dialog({
      title: '超链接',
      data: [
        {
          type: 'text',
          label: '文本',
          name: 'name',
          required: true,
          placeholder: '请输入文本',
          value: instance.command.getRangeText()
        },
        {
          type: 'text',
          label: '链接',
          name: 'url',
          required: true,
          placeholder: '请输入链接'
        }
      ],
      onConfirm: payload => {
        const name = payload.find(p => p.name === 'name')?.value
        if (!name) return
        const url = payload.find(p => p.name === 'url')?.value
        if (!url) return
        instance.command.executeHyperlink({
          url,
          valueList: splitText(name).map(n => ({
            value: n,
            size: 16
          }))
        })
      }
    })
  }

  const separatorDom = document.querySelector<HTMLDivElement>(
    '.menu-item__separator'
  )!
  const separatorOptionDom =
    separatorDom.querySelector<HTMLDivElement>('.options')!
  separatorDom.onclick = function () {
    console.log('separator')
    separatorOptionDom.classList.toggle('visible')
  }
  separatorOptionDom.onmousedown = function (evt) {
    let payload: number[] = []
    const li = evt.target as HTMLLIElement
    const separatorDash = li.dataset.separator?.split(',').map(Number)
    if (separatorDash) {
      const isSingleLine = separatorDash.every(d => d === 0)
      if (!isSingleLine) {
        payload = separatorDash
      }
    }
    instance.command.executeSeparator(payload)
  }

  const pageBreakDom = document.querySelector<HTMLDivElement>(
    '.menu-item__page-break'
  )!
  pageBreakDom.onclick = function () {
    console.log('pageBreak')
    instance.command.executePageBreak()
  }

  const watermarkDom = document.querySelector<HTMLDivElement>(
    '.menu-item__watermark'
  )!
  const watermarkOptionDom =
    watermarkDom.querySelector<HTMLDivElement>('.options')!
  watermarkDom.onclick = function () {
    console.log('watermark')
    watermarkOptionDom.classList.toggle('visible')
  }
  watermarkOptionDom.onmousedown = function (evt) {
    const li = evt.target as HTMLLIElement
    const menu = li.dataset.menu!
    watermarkOptionDom.classList.toggle('visible')
    if (menu === 'add') {
      new Dialog({
        title: '水印',
        data: [
          {
            type: 'text',
            label: '内容',
            name: 'data',
            required: true,
            placeholder: '请输入内容'
          },
          {
            type: 'color',
            label: '颜色',
            name: 'color',
            required: true,
            value: '#AEB5C0'
          },
          {
            type: 'number',
            label: '字体大小',
            name: 'size',
            required: true,
            value: '120'
          },
          {
            type: 'number',
            label: '透明度',
            name: 'opacity',
            required: true,
            value: '0.3'
          },
          {
            type: 'select',
            label: '重复',
            name: 'repeat',
            value: '0',
            required: false,
            options: [
              {
                label: '不重复',
                value: '0'
              },
              {
                label: '重复',
                value: '1'
              }
            ]
          },
          {
            type: 'number',
            label: '水平间隔',
            name: 'horizontalGap',
            required: false,
            value: '10'
          },
          {
            type: 'number',
            label: '垂直间隔',
            name: 'verticalGap',
            required: false,
            value: '10'
          }
        ],
        onConfirm: payload => {
          const nullableIndex = payload.findIndex(p => !p.value)
          if (~nullableIndex) return
          const watermark = payload.reduce(
            (pre, cur) => {
              pre[cur.name] = cur.value
              return pre
            },
            <any>{}
          )
          const repeat = watermark.repeat === '1'
          instance.command.executeAddWatermark({
            data: watermark.data,
            color: watermark.color,
            size: Number(watermark.size),
            opacity: Number(watermark.opacity),
            repeat,
            gap:
              repeat && watermark.horizontalGap && watermark.verticalGap
                ? [
                    Number(watermark.horizontalGap),
                    Number(watermark.verticalGap)
                  ]
                : undefined
          })
        }
      })
    } else {
      instance.command.executeDeleteWatermark()
    }
  }

  const codeblockDom = document.querySelector<HTMLDivElement>(
    '.menu-item__codeblock'
  )!
  codeblockDom.onclick = function () {
    new Dialog({
      title: '代码块',
      data: [
        {
          type: 'textarea',
          label: '代码',
          name: 'codeblock',
          placeholder: '请输入代码',
          width: 500,
          height: 300
        }
      ],
      onConfirm: payload => {
        const codeblock = payload.find(p => p.name === 'codeblock')?.value
        if (!codeblock) return
        const tokenList = prism.tokenize(codeblock, prism.languages.javascript)
        const formatTokenList = formatPrismToken(tokenList)
        const elementList: IElement[] = []
        for (let i = 0; i < formatTokenList.length; i++) {
          const formatToken = formatTokenList[i]
          const tokenStringList = splitText(formatToken.content)
          for (let j = 0; j < tokenStringList.length; j++) {
            const value = tokenStringList[j]
            const element: IElement = {
              value
            }
            if (formatToken.color) {
              element.color = formatToken.color
            }
            if (formatToken.bold) {
              element.bold = true
            }
            if (formatToken.italic) {
              element.italic = true
            }
            elementList.push(element)
          }
        }
        // 保留原有语法高亮渲染，外层通过区域添加背景
        instance.command.executeInsertArea({
          area: {
            backgroundColor: '#f5f5f5'
          },
          value: elementList,
          range: instance.command.getRange()
        })
      }
    })
  }

  const controlDom = document.querySelector<HTMLDivElement>(
    '.menu-item__control'
  )!
  const controlOptionDom = controlDom.querySelector<HTMLDivElement>('.options')!
  controlDom.onclick = function () {
    console.log('control')
    controlOptionDom.classList.toggle('visible')
  }
  controlOptionDom.onmousedown = function (evt) {
    controlOptionDom.classList.toggle('visible')
    const li = evt.target as HTMLLIElement
    const type = <ControlType>li.dataset.control
    switch (type) {
      case ControlType.TEXT:
        new Dialog({
          title: '文本控件',
          data: [
            {
              type: 'text',
              label: '占位符',
              name: 'placeholder',
              required: true,
              placeholder: '请输入占位符'
            },
            {
              type: 'text',
              label: '默认值',
              name: 'value',
              placeholder: '请输入默认值'
            }
          ],
          onConfirm: payload => {
            const placeholder = payload.find(
              p => p.name === 'placeholder'
            )?.value
            if (!placeholder) return
            const value = payload.find(p => p.name === 'value')?.value || ''
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                value: value
                  ? [
                      {
                        value
                      }
                    ]
                  : null,
                placeholder
              }
            })
          }
        })
        break
      case ControlType.SELECT:
        new Dialog({
          title: '列举控件',
          data: [
            {
              type: 'text',
              label: '占位符',
              name: 'placeholder',
              required: true,
              placeholder: '请输入占位符'
            },
            {
              type: 'text',
              label: '默认值',
              name: 'code',
              placeholder: '请输入默认值'
            },
            {
              type: 'textarea',
              label: '值集',
              name: 'valueSets',
              required: true,
              height: 100,
              placeholder: `请输入值集JSON，例：\n[{\n"value":"有",\n"code":"98175"\n}]`
            }
          ],
          onConfirm: payload => {
            const placeholder = payload.find(
              p => p.name === 'placeholder'
            )?.value
            if (!placeholder) return
            const valueSets = payload.find(p => p.name === 'valueSets')?.value
            if (!valueSets) return
            const code = payload.find(p => p.name === 'code')?.value
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                code,
                value: null,
                placeholder,
                valueSets: JSON.parse(valueSets)
              }
            })
          }
        })
        break
      case ControlType.CHECKBOX:
        new Dialog({
          title: '复选框控件',
          data: [
            {
              type: 'text',
              label: '默认值',
              name: 'code',
              placeholder: '请输入默认值，多个值以英文逗号分割'
            },
            {
              type: 'textarea',
              label: '值集',
              name: 'valueSets',
              required: true,
              height: 100,
              placeholder: `请输入值集JSON，例：\n[{\n"value":"有",\n"code":"98175"\n}]`
            },
            {
              type: 'select',
              label: '样式',
              name: 'markType',
              value: CheckboxMarkType.CHECK,
              required: true,
              options: [
                {
                  label: '对勾',
                  value: CheckboxMarkType.CHECK
                },
                {
                  label: '叉',
                  value: CheckboxMarkType.CROSS
                }
              ]
            }
          ],
          onConfirm: payload => {
            const valueSets = payload.find(p => p.name === 'valueSets')?.value
            if (!valueSets) return
            const code = payload.find(p => p.name === 'code')?.value
            const markType = <CheckboxMarkType>(
              payload.find(p => p.name === 'markType')?.value
            )
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                code,
                value: null,
                valueSets: JSON.parse(valueSets),
                markType
              }
            })
          }
        })
        break
      case ControlType.RADIO:
        new Dialog({
          title: '单选框控件',
          data: [
            {
              type: 'text',
              label: '默认值',
              name: 'code',
              placeholder: '请输入默认值'
            },
            {
              type: 'textarea',
              label: '值集',
              name: 'valueSets',
              required: true,
              height: 100,
              placeholder: `请输入值集JSON，例：\n[{\n"value":"有",\n"code":"98175"\n}]`
            }
          ],
          onConfirm: payload => {
            const valueSets = payload.find(p => p.name === 'valueSets')?.value
            if (!valueSets) return
            const code = payload.find(p => p.name === 'code')?.value
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                code,
                value: null,
                valueSets: JSON.parse(valueSets)
              }
            })
          }
        })
        break
      case ControlType.DATE:
        new Dialog({
          title: '日期控件',
          data: [
            {
              type: 'text',
              label: '占位符',
              name: 'placeholder',
              required: true,
              placeholder: '请输入占位符'
            },
            {
              type: 'text',
              label: '默认值',
              name: 'value',
              placeholder: '请输入默认值'
            },
            {
              type: 'select',
              label: '日期格式',
              name: 'dateFormat',
              value: 'yyyy-MM-dd HH:mm:ss',
              required: true,
              options: [
                {
                  label: 'yyyy-MM-dd HH:mm:ss',
                  value: 'yyyy-MM-dd HH:mm:ss'
                },
                {
                  label: 'yyyy-MM-dd',
                  value: 'yyyy-MM-dd'
                },
                {
                  label: 'yyyy年MM月dd日 HH时mm分ss秒',
                  value: 'yyyy年MM月dd日 HH时mm分ss秒'
                }
              ]
            }
          ],
          onConfirm: payload => {
            const placeholder = payload.find(
              p => p.name === 'placeholder'
            )?.value
            if (!placeholder) return
            const value = payload.find(p => p.name === 'value')?.value || ''
            const dateFormat =
              payload.find(p => p.name === 'dateFormat')?.value || ''
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                dateFormat,
                value: value
                  ? [
                      {
                        value
                      }
                    ]
                  : null,
                placeholder
              }
            })
          }
        })
        break
      case ControlType.NUMBER:
        new Dialog({
          title: '数值控件',
          data: [
            {
              type: 'text',
              label: '占位符',
              name: 'placeholder',
              required: true,
              placeholder: '请输入占位符'
            },
            {
              type: 'text',
              label: '默认值',
              name: 'value',
              placeholder: '请输入默认值'
            },
            {
              type: 'select',
              label: '千分位',
              name: 'thousandsSeparator',
              value: '',
              options: [
                { label: '不启用', value: '' },
                { label: '逗号 ,', value: ',' },
                { label: '点号 .', value: '.' },
                { label: '空格', value: ' ' }
              ]
            },
            {
              type: 'number',
              label: '小数位数',
              name: 'decimalPlaces',
              min: 0,
              max: 10,
              placeholder: '不填则不固定'
            },
            {
              type: 'select',
              label: '小数符号',
              name: 'decimalSeparator',
              value: '.',
              options: [
                { label: '点号 .', value: '.' },
                { label: '逗号 ,', value: ',' }
              ]
            }
          ],
          onConfirm: payload => {
            const placeholder = payload.find(
              p => p.name === 'placeholder'
            )?.value
            if (!placeholder) return
            const value = payload.find(p => p.name === 'value')?.value || ''
            const thousandsSeparator = payload.find(
              p => p.name === 'thousandsSeparator'
            )?.value
            const decimalPlaces = payload.find(
              p => p.name === 'decimalPlaces'
            )?.value
            const decimalSeparator = payload.find(
              p => p.name === 'decimalSeparator'
            )?.value
            const format: IControlNumberFormat = {
              ...(thousandsSeparator ? { thousandsSeparator } : {}),
              ...(decimalPlaces
                ? { decimalPlaces: Number(decimalPlaces) }
                : {}),
              ...(decimalSeparator !== '.' ? { decimalSeparator } : {})
            }
            instance.command.executeInsertControl({
              type: ElementType.CONTROL,
              value: '',
              control: {
                type,
                value: value
                  ? [
                      {
                        value
                      }
                    ]
                  : null,
                placeholder,
                ...(Object.keys(format).length
                  ? { numberExclusiveOptions: { format } }
                  : {})
              }
            })
          }
        })
        break
      default:
        break
    }
  }

  const checkboxDom = document.querySelector<HTMLDivElement>(
    '.menu-item__checkbox'
  )!
  checkboxDom.onclick = function () {
    console.log('checkbox')
    instance.command.executeInsertElementList([
      {
        type: ElementType.CHECKBOX,
        checkbox: {
          value: false
        },
        value: ''
      }
    ])
  }

  const radioDom = document.querySelector<HTMLDivElement>('.menu-item__radio')!
  radioDom.onclick = function () {
    console.log('radio')
    instance.command.executeInsertElementList([
      {
        type: ElementType.RADIO,
        checkbox: {
          value: false
        },
        value: ''
      }
    ])
  }

  const latexDom = document.querySelector<HTMLDivElement>('.menu-item__latex')!
  latexDom.onclick = function () {
    console.log('LaTeX')
    new Dialog({
      title: 'LaTeX',
      data: [
        {
          type: 'textarea',
          height: 100,
          name: 'value',
          placeholder: '请输入LaTeX文本'
        }
      ],
      onConfirm: payload => {
        const value = payload.find(p => p.name === 'value')?.value
        if (!value) return
        instance.command.executeInsertElementList([
          {
            type: ElementType.LATEX,
            value
          }
        ])
      }
    })
  }

  const dateDom = document.querySelector<HTMLDivElement>('.menu-item__date')!
  const dateDomOptionDom = dateDom.querySelector<HTMLDivElement>('.options')!
  dateDom.onclick = function () {
    console.log('date')
    dateDomOptionDom.classList.toggle('visible')
    // 定位调整
    const bodyRect = document.body.getBoundingClientRect()
    const dateDomOptionRect = dateDomOptionDom.getBoundingClientRect()
    if (dateDomOptionRect.left + dateDomOptionRect.width > bodyRect.width) {
      dateDomOptionDom.style.right = '0px'
      dateDomOptionDom.style.left = 'unset'
    } else {
      dateDomOptionDom.style.right = 'unset'
      dateDomOptionDom.style.left = '0px'
    }
    // 当前日期
    const date = new Date()
    const year = date.getFullYear().toString()
    const month = (date.getMonth() + 1).toString().padStart(2, '0')
    const day = date.getDate().toString().padStart(2, '0')
    const hour = date.getHours().toString().padStart(2, '0')
    const minute = date.getMinutes().toString().padStart(2, '0')
    const second = date.getSeconds().toString().padStart(2, '0')
    const dateString = `${year}-${month}-${day}`
    const dateTimeString = `${dateString} ${hour}:${minute}:${second}`
    dateDomOptionDom.querySelector<HTMLLIElement>('li:first-child')!.innerText =
      dateString
    dateDomOptionDom.querySelector<HTMLLIElement>('li:last-child')!.innerText =
      dateTimeString
  }
  dateDomOptionDom.onmousedown = function (evt) {
    const li = evt.target as HTMLLIElement
    const dateFormat = li.dataset.format!
    dateDomOptionDom.classList.toggle('visible')
    instance.command.executeInsertElementList([
      {
        type: ElementType.DATE,
        value: '',
        dateFormat,
        valueList: [
          {
            value: li.innerText.trim()
          }
        ]
      }
    ])
  }

  const blockDom = document.querySelector<HTMLDivElement>('.menu-item__block')!
  blockDom.onclick = function () {
    console.log('block')
    new Dialog({
      title: '内容块',
      data: [
        {
          type: 'select',
          label: '类型',
          name: 'type',
          value: 'iframe',
          required: true,
          options: [
            {
              label: '网址',
              value: 'iframe'
            },
            {
              label: '视频',
              value: 'video'
            }
          ]
        },
        {
          type: 'number',
          label: '宽度',
          name: 'width',
          placeholder: '请输入宽度（默认页面内宽度）'
        },
        {
          type: 'number',
          label: '高度',
          name: 'height',
          required: true,
          placeholder: '请输入高度'
        },
        {
          type: 'input',
          label: '地址',
          name: 'src',
          required: false,
          placeholder: '请输入地址'
        },
        {
          type: 'textarea',
          label: 'HTML',
          height: 100,
          name: 'srcdoc',
          required: false,
          placeholder: '请输入HTML代码（仅网址类型有效）'
        }
      ],
      onConfirm: payload => {
        const type = payload.find(p => p.name === 'type')?.value
        if (!type) return
        const width = payload.find(p => p.name === 'width')?.value
        const height = payload.find(p => p.name === 'height')?.value
        if (!height) return
        // 地址或HTML代码至少存在一项
        const src = payload.find(p => p.name === 'src')?.value
        const srcdoc = payload.find(p => p.name === 'srcdoc')?.value
        const block: IBlock = {
          type: <BlockType>type
        }
        if (block.type === BlockType.IFRAME) {
          if (!src && !srcdoc) return
          block.iframeBlock = {
            src,
            srcdoc
          }
        } else if (block.type === BlockType.VIDEO) {
          if (!src) return
          block.videoBlock = {
            src
          }
        }
        const blockElement: IElement = {
          type: ElementType.BLOCK,
          value: '',
          height: Number(height),
          block
        }
        if (width) {
          blockElement.width = Number(width)
        }
        instance.command.executeInsertElementList([blockElement])
      }
    })
  }

  // 5. | 搜索&替换 | 打印 |
  const searchCollapseDom = document.querySelector<HTMLDivElement>(
    '.menu-item__search__collapse'
  )!
  const searchInputDom = document.querySelector<HTMLInputElement>(
    '.menu-item__search__collapse__search input'
  )!
  const replaceInputDom = document.querySelector<HTMLInputElement>(
    '.menu-item__search__collapse__replace input'
  )!
  const searchRegInputDom =
    document.querySelector<HTMLInputElement>('#option-reg')!
  const searchCaseInputDom =
    document.querySelector<HTMLInputElement>('#option-case')!
  const searchSelectionInputDom =
    document.querySelector<HTMLInputElement>('#option-selection')!
  const searchDom =
    document.querySelector<HTMLDivElement>('.menu-item__search')!
  searchDom.title = `搜索与替换(${isApple ? '⌘' : 'Ctrl'}+F)`
  const searchResultDom =
    searchCollapseDom.querySelector<HTMLLabelElement>('.search-result')!
  function setSearchResult() {
    const result = instance.command.getSearchNavigateInfo()
    if (result) {
      const { index, count } = result
      searchResultDom.innerText = `${index}/${count}`
    } else {
      searchResultDom.innerText = ''
    }
  }
  searchDom.onclick = function () {
    console.log('search')
    searchCollapseDom.style.display = 'block'
    const bodyRect = document.body.getBoundingClientRect()
    const searchRect = searchDom.getBoundingClientRect()
    const searchCollapseRect = searchCollapseDom.getBoundingClientRect()
    if (searchRect.left + searchCollapseRect.width > bodyRect.width) {
      searchCollapseDom.style.right = '0px'
      searchCollapseDom.style.left = 'unset'
    } else {
      searchCollapseDom.style.right = 'unset'
    }
    searchInputDom.focus()
  }
  searchCollapseDom.querySelector<HTMLSpanElement>('span')!.onclick =
    function () {
      searchCollapseDom.style.display = 'none'
      searchInputDom.value = ''
      replaceInputDom.value = ''
      instance.command.executeSearch(null)
      setSearchResult()
    }

  function emitSearch() {
    instance.command.executeSearch(searchInputDom.value || null, {
      isRegEnable: searchRegInputDom.checked,
      isIgnoreCase: searchCaseInputDom.checked,
      isLimitSelection: searchSelectionInputDom.checked
    })
    setSearchResult()
  }

  searchInputDom.oninput = emitSearch
  searchRegInputDom.onchange = emitSearch
  searchCaseInputDom.onchange = emitSearch
  searchSelectionInputDom.onchange = emitSearch
  searchInputDom.onkeydown = function (evt) {
    if (evt.key === 'Enter') {
      emitSearch()
    }
  }
  searchCollapseDom.querySelector<HTMLButtonElement>('button')!.onclick =
    function () {
      const searchValue = searchInputDom.value
      const replaceValue = replaceInputDom.value
      if (searchValue && searchValue !== replaceValue) {
        instance.command.executeReplace(replaceValue)
      }
    }
  searchCollapseDom.querySelector<HTMLDivElement>('.arrow-left')!.onclick =
    function () {
      instance.command.executeSearchNavigatePre()
      setSearchResult()
    }
  searchCollapseDom.querySelector<HTMLDivElement>('.arrow-right')!.onclick =
    function () {
      instance.command.executeSearchNavigateNext()
      setSearchResult()
    }

  const printDom = document.querySelector<HTMLDivElement>('.menu-item__print')!
  printDom.title = `打印(${isApple ? '⌘' : 'Ctrl'}+P)`
  printDom.onclick = function () {
    console.log('print')
    instance.command.executePrint()
  }

  // 6. 目录显隐 | 页面模式 | 纸张缩放 | 纸张大小 | 纸张方向 | 页边距 | 全屏 | 设置
  const editorOptionDom =
    document.querySelector<HTMLDivElement>('.editor-option')!
  editorOptionDom.onclick = function () {
    const options = instance.command.getOptions()
    new Dialog({
      title: '编辑器配置',
      data: [
        {
          type: 'textarea',
          name: 'option',
          width: 350,
          height: 300,
          required: true,
          value: JSON.stringify(options, null, 2),
          placeholder: '请输入编辑器配置'
        }
      ],
      onConfirm: payload => {
        const newOptionValue = payload.find(p => p.name === 'option')?.value
        if (!newOptionValue) return
        const newOption = JSON.parse(newOptionValue)
        instance.command.executeUpdateOptions(newOption)
      }
    })
  }

  async function updateCatalog() {
    const catalog = await instance.command.getCatalog()
    const catalogMainDom =
      document.querySelector<HTMLDivElement>('.catalog__main')!
    catalogMainDom.innerHTML = ''
    if (catalog) {
      const appendCatalog = (
        parent: HTMLDivElement,
        catalogItems: ICatalogItem[]
      ) => {
        for (let c = 0; c < catalogItems.length; c++) {
          const catalogItem = catalogItems[c]
          const catalogItemDom = document.createElement('div')
          catalogItemDom.classList.add('catalog-item')
          // 渲染
          const catalogItemContentDom = document.createElement('div')
          catalogItemContentDom.classList.add('catalog-item__content')
          const catalogItemContentSpanDom = document.createElement('span')
          catalogItemContentSpanDom.innerText = catalogItem.name
          catalogItemContentDom.append(catalogItemContentSpanDom)
          // 定位
          catalogItemContentDom.onclick = () => {
            instance.command.executeLocationCatalog(catalogItem.id)
          }
          catalogItemDom.append(catalogItemContentDom)
          if (catalogItem.subCatalog && catalogItem.subCatalog.length) {
            appendCatalog(catalogItemDom, catalogItem.subCatalog)
          }
          // 追加
          parent.append(catalogItemDom)
        }
      }
      appendCatalog(catalogMainDom, catalog)
    }
  }
  let isCatalogShow = true
  const catalogDom = document.querySelector<HTMLElement>('.catalog')!
  const catalogModeDom =
    document.querySelector<HTMLDivElement>('.catalog-mode')!
  const catalogHeaderCloseDom = document.querySelector<HTMLDivElement>(
    '.catalog__header__close'
  )!
  const switchCatalog = () => {
    isCatalogShow = !isCatalogShow
    if (isCatalogShow) {
      catalogDom.style.display = 'block'
      updateCatalog()
    } else {
      catalogDom.style.display = 'none'
    }
  }
  catalogModeDom.onclick = switchCatalog
  catalogHeaderCloseDom.onclick = switchCatalog

  const pageModeDom = document.querySelector<HTMLDivElement>('.page-mode')!
  const pageModeOptionsDom =
    pageModeDom.querySelector<HTMLDivElement>('.options')!
  pageModeDom.onclick = function () {
    pageModeOptionsDom.classList.toggle('visible')
  }
  pageModeOptionsDom.onclick = function (evt) {
    const li = (evt.target as HTMLElement).closest<HTMLLIElement>('li')
    if (!li) return
    if (li.dataset.pageMode) {
      instance.command.executePageMode(<PageMode>li.dataset.pageMode)
    } else if (li.dataset.pageLayout) {
      instance.command.executePageLayout(<PageLayout>li.dataset.pageLayout)
    }
  }

  document.querySelector<HTMLDivElement>('.page-scale-percentage')!.onclick =
    function () {
      console.log('page-scale-recovery')
      instance.command.executePageScaleRecovery()
    }

  document.querySelector<HTMLDivElement>('.page-scale-minus')!.onclick =
    function () {
      console.log('page-scale-minus')
      instance.command.executePageScaleMinus()
    }

  document.querySelector<HTMLDivElement>('.page-scale-add')!.onclick =
    function () {
      console.log('page-scale-add')
      instance.command.executePageScaleAdd()
    }

  // 纸张大小
  const paperSizeDom = document.querySelector<HTMLDivElement>('.paper-size')!
  const paperSizeDomOptionsDom =
    paperSizeDom.querySelector<HTMLDivElement>('.options')!
  paperSizeDom.onclick = function () {
    paperSizeDomOptionsDom.classList.toggle('visible')
  }
  paperSizeDomOptionsDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    const paperType = li.dataset.paperSize!
    const [width, height] = paperType.split('*').map(Number)
    instance.command.executePaperSize(width, height)
    // 纸张状态回显
    paperSizeDomOptionsDom
      .querySelectorAll('li')
      .forEach(child => child.classList.remove('active'))
    li.classList.add('active')
  }

  // 纸张方向
  const paperDirectionDom =
    document.querySelector<HTMLDivElement>('.paper-direction')!
  const paperDirectionDomOptionsDom =
    paperDirectionDom.querySelector<HTMLDivElement>('.options')!
  paperDirectionDom.onclick = function () {
    paperDirectionDomOptionsDom.classList.toggle('visible')
  }
  paperDirectionDomOptionsDom.onclick = function (evt) {
    const li = evt.target as HTMLLIElement
    if (li.tagName !== 'LI' || li.classList.contains('option-caption')) return
    const { paperDirection, sectionDirection } = li.dataset
    if (sectionDirection) {
      // 指定页面方向（本节）
      instance.command.executePageDirection(
        sectionDirection === 'inherit' ? null : <PaperDirection>sectionDirection
      )
    } else if (paperDirection) {
      instance.command.executePaperDirection(<PaperDirection>paperDirection)
    }
    // 纸张方向状态回显
    paperDirectionDomOptionsDom
      .querySelectorAll('li')
      .forEach(child => child.classList.remove('active'))
    li.classList.add('active')
  }

  // 页面边距
  const paperMarginDom =
    document.querySelector<HTMLDivElement>('.paper-margin')!
  paperMarginDom.onclick = function () {
    const [topMargin, rightMargin, bottomMargin, leftMargin] =
      instance.command.getPaperMargin()
    new Dialog({
      title: '页边距',
      data: [
        {
          type: 'text',
          label: '上边距',
          name: 'top',
          required: true,
          value: `${topMargin}`,
          placeholder: '请输入上边距'
        },
        {
          type: 'text',
          label: '下边距',
          name: 'bottom',
          required: true,
          value: `${bottomMargin}`,
          placeholder: '请输入下边距'
        },
        {
          type: 'text',
          label: '左边距',
          name: 'left',
          required: true,
          value: `${leftMargin}`,
          placeholder: '请输入左边距'
        },
        {
          type: 'text',
          label: '右边距',
          name: 'right',
          required: true,
          value: `${rightMargin}`,
          placeholder: '请输入右边距'
        }
      ],
      onConfirm: payload => {
        const top = payload.find(p => p.name === 'top')?.value
        if (!top) return
        const bottom = payload.find(p => p.name === 'bottom')?.value
        if (!bottom) return
        const left = payload.find(p => p.name === 'left')?.value
        if (!left) return
        const right = payload.find(p => p.name === 'right')?.value
        if (!right) return
        instance.command.executeSetPaperMargin([
          Number(top),
          Number(right),
          Number(bottom),
          Number(left)
        ])
      }
    })
  }

  // 分栏配置
  const columnConfigDom =
    document.querySelector<HTMLDivElement>('.column-config')!
  columnConfigDom.onclick = function () {
    const current = instance.command.getColumns()
    const count = current?.count ?? 1
    const gap = current?.gap ?? 20
    const separator = current?.separator ? 'true' : 'false'
    new Dialog({
      title: '分栏',
      data: [
        {
          type: 'select',
          label: '栏数',
          name: 'count',
          required: true,
          value: `${count}`,
          options: [
            { value: '1', label: '1（关闭）' },
            { value: '2', label: '2' },
            { value: '3', label: '3' },
            { value: '4', label: '4' },
            { value: '5', label: '5' }
          ]
        },
        {
          type: 'text',
          label: '栏间距',
          name: 'gap',
          required: true,
          value: `${gap}`,
          placeholder: '请输入栏间距（像素）'
        },
        {
          type: 'select',
          label: '分隔线',
          name: 'separator',
          required: true,
          value: separator,
          options: [
            { value: 'false', label: '不显示' },
            { value: 'true', label: '显示' }
          ]
        }
      ],
      onConfirm: payload => {
        const countValue = payload.find(p => p.name === 'count')?.value
        if (!countValue) return
        const gapValue = payload.find(p => p.name === 'gap')?.value
        if (!gapValue) return
        const separatorValue = payload.find(p => p.name === 'separator')?.value
        if (!separatorValue) return
        instance.command.executeSetColumns({
          count: Number(countValue),
          gap: Number(gapValue),
          separator: separatorValue === 'true'
        })
      }
    })
  }

  // 标尺开关
  const rulerToggleDom =
    document.querySelector<HTMLDivElement>('.ruler-toggle')!
  rulerToggleDom.onclick = function () {
    instance.command.executeToggleRuler()
  }

  // 渲染后端切换
  const backendSwitchDom =
    document.querySelector<HTMLDivElement>('.backend-switch')!
  const backendOptionDom = backendSwitchDom.querySelector('.options')!
  const backendOptionList =
    backendSwitchDom.querySelectorAll<HTMLLIElement>('[data-backend]')
  const updateBackendOption = () => {
    const backend = instance.command.getOptions().backend
    backendSwitchDom.title = `渲染后端：${backend === BackendType.SVG ? 'SVG' : 'Canvas'}`
    backendOptionList.forEach(option => {
      option.classList.toggle('active', option.dataset.backend === backend)
    })
  }
  updateBackendOption()
  backendSwitchDom.querySelector('i')!.onclick = () => {
    backendOptionDom.classList.toggle('visible')
  }
  backendOptionList.forEach(option => {
    option.onclick = () => {
      instance.command.executeSetBackend(option.dataset.backend as BackendType)
      updateBackendOption()
      backendOptionDom.classList.remove('visible')
    }
  })

  // 文字方向
  const textDirectionDom =
    document.querySelector<HTMLDivElement>('.text-direction')!
  const textDirectionOptionDom =
    textDirectionDom.querySelector<HTMLDivElement>('.options')!
  const textDirectionOptionList =
    textDirectionDom.querySelectorAll<HTMLLIElement>('[data-text-direction]')
  let previousTextDirection: TextDirection | null = null
  const updateTextDirectionOption = (direction: TextDirection) => {
    // 光标在同方向文本内移动时不重复写 DOM
    if (previousTextDirection === direction) return
    previousTextDirection = direction
    textDirectionDom.dataset.direction =
      direction === TextDirection.RTL ? TextDirection.RTL : TextDirection.LTR
    textDirectionOptionList.forEach(option => {
      option.classList.toggle(
        'active',
        option.dataset.textDirection === direction
      )
    })
  }
  updateTextDirectionOption(instance.command.getDirection())
  textDirectionDom.querySelector('i')!.onclick = () => {
    textDirectionOptionDom.classList.toggle('visible')
  }
  textDirectionOptionList.forEach(option => {
    option.onclick = () => {
      const direction = option.dataset.textDirection as TextDirection
      instance.command.executeDirection(direction)
      updateTextDirectionOption(direction)
      textDirectionOptionDom.classList.remove('visible')
    }
  })

  // 全屏
  const fullscreenDom = document.querySelector<HTMLDivElement>('.fullscreen')!
  fullscreenDom.onclick = toggleFullscreen
  window.addEventListener('keydown', evt => {
    if (evt.key === 'F11') {
      toggleFullscreen()
      evt.preventDefault()
    }
  })
  document.addEventListener('fullscreenchange', () => {
    fullscreenDom.classList.toggle('exist')
  })
  function toggleFullscreen() {
    console.log('fullscreen')
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen()
    } else {
      document.exitFullscreen()
    }
  }

  // 7. 编辑器使用模式
  const modeList = [
    {
      mode: EditorMode.EDIT,
      name: '编辑模式'
    },
    {
      mode: EditorMode.CLEAN,
      name: '清洁模式'
    },
    {
      mode: EditorMode.READONLY,
      name: '只读模式'
    },
    {
      mode: EditorMode.FORM,
      name: '表单模式'
    },
    {
      mode: EditorMode.PRINT,
      name: '打印模式'
    },
    {
      mode: EditorMode.DESIGN,
      name: '设计模式'
    },
    {
      mode: EditorMode.GRAFFITI,
      name: '涂鸦模式'
    },
    {
      mode: EditorMode.TRACE,
      name: '留痕模式'
    }
  ]
  const modeElement = document.querySelector<HTMLDivElement>('.editor-mode')!
  const modeOptionsElement =
    modeElement.querySelector<HTMLUListElement>('.options')!
  const modeTextElement = modeElement.querySelector<HTMLSpanElement>('.text')!
  const modeTextMap = modeList.reduce<Record<string, string>>((acc, item) => {
    acc[item.mode] = item.name
    return acc
  }, {})
  // 初始 active 与 .text 对齐当前模式
  const currentMode = instance.command.getOptions().mode
  modeTextElement.innerText =
    modeTextMap[currentMode] || modeTextMap[EditorMode.EDIT]
  modeOptionsElement.querySelectorAll<HTMLLIElement>('li').forEach(li => {
    li.classList.toggle('active', li.dataset.mode === currentMode)
  })

  // 留痕记录开关（仅 "留痕模式" 行可见；留痕查看模式下禁用）
  const traceToggleDom = document.querySelector<HTMLInputElement>(
    '.trace-toggle__input'
  )!
  traceToggleDom.checked = !instance.command.getOptions().trace?.disabled
  traceToggleDom.disabled = currentMode === EditorMode.TRACE
  traceToggleDom.onchange = function () {
    instance.command.executeToggleTrace(traceToggleDom.checked)
  }

  const applyMode = (mode: EditorMode) => {
    modeTextElement.innerText = modeTextMap[mode]
    instance.command.executeMode(mode)
    // 更新 active 高亮
    modeOptionsElement.querySelectorAll<HTMLLIElement>('li').forEach(li => {
      li.classList.toggle('active', li.dataset.mode === mode)
    })
    // 设置菜单栏权限视觉反馈
    const isReadonly = mode === EditorMode.READONLY || mode === EditorMode.TRACE
    const enableMenuList = ['search', 'print']
    document.querySelectorAll<HTMLDivElement>('.menu-item>div').forEach(dom => {
      const menu = dom.dataset.menu
      isReadonly && (!menu || !enableMenuList.includes(menu))
        ? dom.classList.add('disable')
        : dom.classList.remove('disable')
    })
    // 留痕查看模式禁止切回记录态
    traceToggleDom.disabled = mode === EditorMode.TRACE
  }
  modeElement.onclick = function (evt) {
    // 点击 li 时不重复 toggle 弹窗（交由 options 处理）
    if ((evt.target as HTMLElement).tagName === 'LI') return
    modeOptionsElement.classList.toggle('visible')
  }
  modeOptionsElement.onclick = function (evt) {
    const target = evt.target as HTMLElement
    if (target.closest('.trace-toggle')) return
    const li = target.closest('li')
    if (!li) return
    const mode = li.dataset.mode as EditorMode
    if (!modeTextMap[mode]) return
    applyMode(mode)
    modeOptionsElement.classList.remove('visible')
  }

  const spellcheckDom = document.querySelector<HTMLDivElement>('.spellcheck')!
  const spellcheckOptionsDom =
    spellcheckDom.querySelector<HTMLDivElement>('.options')!
  const spellcheckToggleDom = spellcheckDom.querySelector<HTMLInputElement>(
    '.spellcheck-toggle__input'
  )!
  spellcheckToggleDom.checked =
    !instance.command.getOptions().spellcheck.disabled
  spellcheckDom.onclick = function (evt) {
    const target = evt.target as HTMLElement
    if (target.closest('.spellcheck-toggle')) return
    spellcheckOptionsDom.classList.toggle('visible')
  }
  let spellcheckPluginPromise: Promise<void> | null = null
  const loadSpellcheckPlugin = () => {
    if (!spellcheckPluginPromise) {
      spellcheckPluginPromise = import('./plugins/spellcheck')
        .then(({ spellcheckPlugin }) => {
          instance.use(spellcheckPlugin)
        })
        .catch(error => {
          spellcheckPluginPromise = null
          throw error
        })
    }
    return spellcheckPluginPromise
  }
  spellcheckToggleDom.onchange = async function () {
    if (spellcheckToggleDom.checked) {
      try {
        await loadSpellcheckPlugin()
      } catch {
        spellcheckToggleDom.checked = false
      }
    }
    const currentOptions = instance.command.getOptions()
    instance.command.executeUpdateOptions({
      ...currentOptions,
      spellcheck: {
        ...currentOptions.spellcheck,
        disabled: !spellcheckToggleDom.checked
      }
    })
    spellcheckOptionsDom.classList.remove('visible')
  }

  // 模拟批注
  const commentList = options.comment!
  const commentDom = document.querySelector<HTMLDivElement>('.comment')!
  async function updateComment() {
    const groupIds = await instance.command.getGroupIds()
    for (const comment of options.comment!) {
      const activeCommentDom = commentDom.querySelector<HTMLDivElement>(
        `.comment-item[data-id='${comment.id}']`
      )
      // 编辑器是否存在对应成组id
      if (groupIds.includes(comment.id)) {
        // 当前dom是否存在-不存在则追加
        if (!activeCommentDom) {
          const commentItem = document.createElement('div')
          commentItem.classList.add('comment-item')
          commentItem.setAttribute('data-id', comment.id)
          commentItem.onclick = () => {
            instance.command.executeLocationGroup(comment.id)
          }
          commentDom.append(commentItem)
          // 选区信息
          const commentItemTitle = document.createElement('div')
          commentItemTitle.classList.add('comment-item__title')
          commentItemTitle.append(document.createElement('span'))
          const commentItemTitleContent = document.createElement('span')
          commentItemTitleContent.innerText = comment.rangeText
          commentItemTitle.append(commentItemTitleContent)
          const closeDom = document.createElement('i')
          closeDom.onclick = () => {
            instance.command.executeDeleteGroup(comment.id)
          }
          commentItemTitle.append(closeDom)
          commentItem.append(commentItemTitle)
          // 基础信息
          const commentItemInfo = document.createElement('div')
          commentItemInfo.classList.add('comment-item__info')
          const commentItemInfoName = document.createElement('span')
          commentItemInfoName.innerText = comment.userName
          const commentItemInfoDate = document.createElement('span')
          commentItemInfoDate.innerText = comment.createdDate
          commentItemInfo.append(commentItemInfoName)
          commentItemInfo.append(commentItemInfoDate)
          commentItem.append(commentItemInfo)
          // 详细评论
          const commentItemContent = document.createElement('div')
          commentItemContent.classList.add('comment-item__content')
          commentItemContent.innerText = comment.content
          commentItem.append(commentItemContent)
          commentDom.append(commentItem)
        }
      } else {
        // 编辑器内不存在对应成组id则dom则移除
        activeCommentDom?.remove()
      }
    }
    // 按批注文字在文档中的位置排序批注卡片，避免连接线交叉
    const orderedCommentItemList = commentList
      .map(comment => {
        const commentItemDom = commentDom.querySelector<HTMLDivElement>(
          `.comment-item[data-id='${comment.id}']`
        )
        const rectList = instance.command.getGroupRectList(comment.id)
        return commentItemDom && rectList?.length
          ? { commentItemDom, anchor: rectList[0] }
          : null
      })
      .filter(item => !!item)
      .sort((a, b) => a.anchor.y - b.anchor.y || a.anchor.x - b.anchor.x)
    orderedCommentItemList.forEach(item =>
      commentDom.append(item.commentItemDom)
    )
    drawCommentLines()
  }
  // 批注连接线（在编辑器外绘制：通过 getGroupRectList 获取成组坐标）
  const commentLineSvg = document.createElementNS(
    'http://www.w3.org/2000/svg',
    'svg'
  )
  commentLineSvg.classList.add('comment-line')
  document.body.append(commentLineSvg)
  // 连接线开关（默认关闭）
  let isCommentLineVisible = false
  const commentLineSwitch = document.querySelector<HTMLInputElement>(
    '#comment-line-switch'
  )!
  commentLineSwitch.onchange = () => {
    isCommentLineVisible = commentLineSwitch.checked
    drawCommentLines()
  }
  function drawCommentLines() {
    // 清空已有连线
    while (commentLineSvg.firstChild) {
      commentLineSvg.firstChild.remove()
    }
    if (!isCommentLineVisible) return
    const pageContainer =
      container.querySelector<HTMLDivElement>('.ce-page-container')
    if (!pageContainer) return
    const pageRect = pageContainer.getBoundingClientRect()
    for (const comment of commentList) {
      const commentItemDom = commentDom.querySelector<HTMLDivElement>(
        `.comment-item[data-id='${comment.id}']`
      )
      if (!commentItemDom) continue
      // 成组元素矩形信息（相对编辑器书写区，已包含缩放）
      const rectList = instance.command.getGroupRectList(comment.id)
      if (!rectList?.length) continue
      const firstRect = rectList[0]
      // 起点：批注文字首行右端中点；终点：批注卡片左端中点
      const startX = pageRect.left + firstRect.x + firstRect.width
      const startY = pageRect.top + firstRect.y + firstRect.height / 2
      const itemRect = commentItemDom.getBoundingClientRect()
      const endX = itemRect.left
      const endY = itemRect.top + itemRect.height / 2
      const controlOffset = Math.max((endX - startX) / 2, 0)
      const path = document.createElementNS(
        'http://www.w3.org/2000/svg',
        'path'
      )
      path.setAttribute(
        'd',
        `M ${startX} ${startY} C ${startX + controlOffset} ${startY}, ${
          endX - controlOffset
        } ${endY}, ${endX} ${endY}`
      )
      if (commentItemDom.classList.contains('active')) {
        path.classList.add('active')
      }
      commentLineSvg.append(path)
    }
  }
  // 滚动/缩放时实时重绘（requestAnimationFrame 节流）
  let commentLineRafId = 0
  function requestDrawCommentLines() {
    cancelAnimationFrame(commentLineRafId)
    commentLineRafId = requestAnimationFrame(drawCommentLines)
  }
  window.addEventListener('scroll', requestDrawCommentLines, true)
  window.addEventListener('resize', requestDrawCommentLines)
  // 8. 内部事件监听
  instance.listener.rangeStyleChange = function (payload) {
    // 控件类型
    payload.type === ElementType.SUBSCRIPT
      ? subscriptDom.classList.add('active')
      : subscriptDom.classList.remove('active')
    payload.type === ElementType.SUPERSCRIPT
      ? superscriptDom.classList.add('active')
      : superscriptDom.classList.remove('active')
    payload.type === ElementType.SEPARATOR
      ? separatorDom.classList.add('active')
      : separatorDom.classList.remove('active')
    separatorOptionDom
      .querySelectorAll('li')
      .forEach(li => li.classList.remove('active'))
    if (payload.type === ElementType.SEPARATOR) {
      const separator = payload.dashArray.join(',') || '0,0'
      const curSeparatorDom = separatorOptionDom.querySelector<HTMLLIElement>(
        `[data-separator='${separator}']`
      )!
      if (curSeparatorDom) {
        curSeparatorDom.classList.add('active')
      }
    }

    // 富文本
    fontOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    const curFontDom = fontOptionDom.querySelector<HTMLLIElement>(
      `[data-family='${payload.font}']`
    )
    if (curFontDom) {
      fontSelectDom.innerText = curFontDom.innerText
      fontSelectDom.style.fontFamily = payload.font
      curFontDom.classList.add('active')
    }
    sizeOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    const curSizeDom = sizeOptionDom.querySelector<HTMLLIElement>(
      `[data-size='${payload.size}']`
    )
    if (curSizeDom) {
      sizeSelectDom.innerText = curSizeDom.innerText
      curSizeDom.classList.add('active')
    } else {
      sizeSelectDom.innerText = `${payload.size}`
    }
    payload.bold
      ? boldDom.classList.add('active')
      : boldDom.classList.remove('active')
    payload.italic
      ? italicDom.classList.add('active')
      : italicDom.classList.remove('active')
    payload.underline
      ? underlineDom.classList.add('active')
      : underlineDom.classList.remove('active')
    payload.strikeout
      ? strikeoutDom.classList.add('active')
      : strikeoutDom.classList.remove('active')
    if (payload.color) {
      colorDom.classList.add('active')
      colorControlDom.value = payload.color
      colorSpanDom.style.backgroundColor = payload.color
    } else {
      colorDom.classList.remove('active')
      colorControlDom.value = '#000000'
      colorSpanDom.style.backgroundColor = '#000000'
    }
    if (payload.highlight) {
      highlightDom.classList.add('active')
      highlightControlDom.value = payload.highlight
      highlightSpanDom.style.backgroundColor = payload.highlight
    } else {
      highlightDom.classList.remove('active')
      highlightControlDom.value = '#ffff00'
      highlightSpanDom.style.backgroundColor = '#ffff00'
    }

    // 行布局
    leftDom.classList.remove('active')
    centerDom.classList.remove('active')
    rightDom.classList.remove('active')
    alignmentDom.classList.remove('active')
    justifyDom.classList.remove('active')
    if (payload.rowFlex && payload.rowFlex === 'right') {
      rightDom.classList.add('active')
    } else if (payload.rowFlex && payload.rowFlex === 'center') {
      centerDom.classList.add('active')
    } else if (payload.rowFlex && payload.rowFlex === 'alignment') {
      alignmentDom.classList.add('active')
    } else if (payload.rowFlex && payload.rowFlex === 'justify') {
      justifyDom.classList.add('active')
    } else {
      leftDom.classList.add('active')
    }

    // 文字方向
    updateTextDirectionOption(payload.direction)

    // 行间距
    rowOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    const curRowMarginDom = rowOptionDom.querySelector<HTMLLIElement>(
      `[data-rowmargin='${payload.rowMargin}']`
    )!
    curRowMarginDom.classList.add('active')

    // 段落间距
    if (document.activeElement !== spacingBeforeInputDom) {
      spacingBeforeInputDom.value = `${payload.spacingBefore ?? 0}`
    }
    if (document.activeElement !== spacingAfterInputDom) {
      spacingAfterInputDom.value = `${payload.spacingAfter ?? 0}`
    }

    // 段落缩进
    const reflectIndent = (key: string, value: number) => {
      const input = indentInputMap[key]
      if (input && document.activeElement !== input) {
        input.value = `${value}`
      }
    }
    reflectIndent('indentleft', payload.indentLeft ?? 0)
    reflectIndent('indentright', payload.indentRight ?? 0)
    reflectIndent('indentfirstline', payload.indentFirstLine ?? 0)

    // 制表位（弹窗打开且未在编辑行时刷新行，避免编辑中被回显打断）
    latestTabStops = payload.tabStops || []
    if (
      spacingOptionDom.classList.contains('visible') &&
      !tabStopRowsDom.contains(document.activeElement)
    ) {
      renderTabStopRows(latestTabStops)
    }

    // 功能
    payload.undo
      ? undoDom.classList.remove('no-allow')
      : undoDom.classList.add('no-allow')
    payload.redo
      ? redoDom.classList.remove('no-allow')
      : redoDom.classList.add('no-allow')
    payload.painter
      ? painterDom.classList.add('active')
      : painterDom.classList.remove('active')

    // 标题
    titleOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    if (payload.level) {
      const curTitleDom = titleOptionDom.querySelector<HTMLLIElement>(
        `[data-level='${payload.level}']`
      )!
      titleSelectDom.innerText = curTitleDom.innerText
      curTitleDom.classList.add('active')
    } else {
      titleSelectDom.innerText = '正文'
      titleOptionDom.querySelector('li:first-child')!.classList.add('active')
    }

    // 列表
    listOptionDom
      .querySelectorAll<HTMLLIElement>('li')
      .forEach(li => li.classList.remove('active'))
    if (payload.listType) {
      listDom.classList.add('active')
      const listType = payload.listType
      const listStyle =
        payload.listType === ListType.OL ? ListStyle.DECIMAL : payload.listType
      const curListDom = listOptionDom.querySelector<HTMLLIElement>(
        `[data-list-type='${listType}'][data-list-style='${listStyle}']`
      )
      if (curListDom) {
        curListDom.classList.add('active')
      }
    } else {
      listDom.classList.remove('active')
    }

    // 批注
    commentDom
      .querySelectorAll<HTMLDivElement>('.comment-item')
      .forEach(commentItemDom => {
        commentItemDom.classList.remove('active')
      })
    if (payload.groupIds) {
      const [id] = payload.groupIds
      const activeCommentDom = commentDom.querySelector<HTMLDivElement>(
        `.comment-item[data-id='${id}']`
      )
      if (activeCommentDom) {
        activeCommentDom.classList.add('active')
        scrollIntoView(commentDom, activeCommentDom)
      }
    }
    // 批注激活状态变化时重绘连接线
    requestDrawCommentLines()

    // 行列信息
    const rangeContext = instance.command.getRangeContext()
    if (rangeContext) {
      document.querySelector<HTMLSpanElement>('.row-no')!.innerText = `${
        rangeContext.startRowNo + 1
      }`
      document.querySelector<HTMLSpanElement>('.col-no')!.innerText = `${
        rangeContext.startColNo + 1
      }`
    }
  }

  instance.listener.visiblePageNoListChange = function (payload) {
    const text = payload.map(i => i + 1).join('、')
    document.querySelector<HTMLSpanElement>('.page-no-list')!.innerText = text
  }

  instance.listener.pageSizeChange = function (payload) {
    document.querySelector<HTMLSpanElement>('.page-size')!.innerText =
      `${payload}`
  }

  instance.listener.intersectionPageNoChange = function (payload) {
    document.querySelector<HTMLSpanElement>('.page-no')!.innerText = `${
      payload + 1
    }`
  }

  instance.listener.pageScaleChange = function (payload) {
    document.querySelector<HTMLSpanElement>(
      '.page-scale-percentage'
    )!.innerText = `${Math.floor(payload * 10 * 10)}%`
    requestDrawCommentLines()
  }

  instance.listener.controlChange = function (payload) {
    const disableMenusInControlContext = [
      'table',
      'hyperlink',
      'separator',
      'page-break',
      'control'
    ]
    // 菜单操作权限
    disableMenusInControlContext.forEach(menu => {
      const menuDom = document.querySelector<HTMLDivElement>(
        `.menu-item__${menu}`
      )!
      payload.state === ControlState.ACTIVE
        ? menuDom.classList.add('disable')
        : menuDom.classList.remove('disable')
    })
  }

  const updatePageViewOption = (attribute: string, payload: string) => {
    pageModeOptionsDom.querySelectorAll(`[${attribute}]`).forEach(li => {
      li.classList.toggle('active', li.getAttribute(attribute) === payload)
    })
  }
  instance.listener.pageModeChange = payload => {
    updatePageViewOption('data-page-mode', payload)
  }
  instance.listener.pageLayoutChange = payload => {
    updatePageViewOption('data-page-layout', payload)
  }

  const handleContentChange = async function () {
    contentChangeCount++
    // 字数
    const wordCount = await instance.command.getWordCount()
    document.querySelector<HTMLSpanElement>('.word-count')!.innerText = `${
      wordCount || 0
    }`
    // 目录
    if (isCatalogShow) {
      nextTick(() => {
        updateCatalog()
      })
    }
    // 批注
    nextTick(() => {
      updateComment()
    })
  }
  instance.listener.contentChange = debounce(handleContentChange, 200)
  handleContentChange()

  instance.listener.saved = function (payload) {
    contentChangeCount = 1
    Reflect.set(payload, 'comment', options.comment)
    updateArticle(payload)
  }

  // 9. 右键菜单注册
  // 宏：从 localStorage 恢复已保存的宏
  const MACRO_STORAGE_KEY = 'canvas-editor:macros'
  const saved = localStorage.getItem(MACRO_STORAGE_KEY)
  if (saved) {
    instance.macro.importMacros(saved)
  }
  instance.register.contextMenuList([
    {
      name: '添加脚注',
      when: payload => {
        return (
          !payload.isReadonly &&
          payload.editorTextFocus &&
          payload.zone === EditorZone.MAIN &&
          !payload.isInTable &&
          !payload.isInTextBox
        )
      },
      callback: (command: Command) => {
        new Dialog({
          title: '添加脚注',
          data: [
            {
              type: 'textarea',
              label: '内容',
              name: 'value',
              height: 100,
              required: true,
              placeholder: '请输入脚注内容'
            }
          ],
          onConfirm: payload => {
            const value = payload.find(p => p.name === 'value')?.value
            if (!value) return
            command.executeInsertFootnote({
              value: splitText(value).map(n => ({ value: n }))
            })
          }
        })
      }
    },
    {
      name: '插入文本框',
      when: payload => {
        return (
          !payload.isReadonly &&
          payload.editorTextFocus &&
          payload.zone === EditorZone.MAIN &&
          !payload.isInTable &&
          !payload.isInTextBox
        )
      },
      callback: (command: Command) => {
        command.executeInsertTextBox()
      }
    },
    {
      name: '删除文本框',
      when: payload => !payload.isReadonly && payload.isInTextBox,
      callback: (command: Command) => {
        command.executeDeleteTextBox()
      }
    },
    {
      name: '设置属性',
      when: payload =>
        !payload.isReadonly && payload.startElement?.type === ElementType.SHAPE,
      callback: (command: Command, context) => {
        openShapeDialog(context.startElement, command)
      }
    },
    {
      name: '删除形状',
      when: payload =>
        !payload.isReadonly && payload.startElement?.type === ElementType.SHAPE,
      callback: (command: Command) => {
        command.executeDeleteShape()
      }
    },
    {
      name: '批注',
      when: payload => {
        return (
          !payload.isReadonly &&
          payload.editorHasSelection &&
          payload.zone === EditorZone.MAIN
        )
      },
      callback: (command: Command) => {
        new Dialog({
          title: '批注',
          data: [
            {
              type: 'textarea',
              label: '批注',
              height: 100,
              name: 'value',
              required: true,
              placeholder: '请输入批注'
            }
          ],
          onConfirm: payload => {
            const value = payload.find(p => p.name === 'value')?.value
            if (!value) return
            const groupId = command.executeSetGroup()
            if (!groupId) return
            options.comment!.push({
              id: groupId,
              content: value,
              userName: 'Hufe',
              rangeText: command.getRangeText(),
              createdDate: new Date().toLocaleString()
            })
          }
        })
      }
    },
    {
      name: '新增题注',
      icon: 'caption',
      when: payload => {
        return (
          !payload.isReadonly &&
          payload.startElement?.type === ElementType.IMAGE &&
          !payload.startElement?.imgCaption
        )
      },
      callback: (command: Command) => {
        new Dialog({
          title: '新增题注',
          data: [
            {
              type: 'text',
              label: '题注内容',
              name: 'value',
              required: true,
              placeholder: '请输入题注内容，使用{imageNo}表示图片序号'
            }
          ],
          onConfirm: payload => {
            const value = payload.find(p => p.name === 'value')?.value
            if (!value) return
            command.executeSetImageCaption({
              value
            })
          }
        })
      }
    },
    {
      name: '修改题注',
      icon: 'caption',
      when: payload => {
        return (
          !payload.isReadonly &&
          payload.startElement?.type === ElementType.IMAGE &&
          !!payload.startElement?.imgCaption
        )
      },
      callback: (command: Command, context) => {
        const currentCaption = context.startElement?.imgCaption
        new Dialog({
          title: '修改题注',
          data: [
            {
              type: 'text',
              label: '题注内容',
              name: 'value',
              required: true,
              value: currentCaption?.value,
              placeholder: '请输入题注内容，使用{imageNo}表示图片序号'
            }
          ],
          onConfirm: payload => {
            const value = payload.find(p => p.name === 'value')?.value
            command.executeSetImageCaption({
              ...currentCaption,
              value: value || ''
            })
          }
        })
      }
    },
    {
      name: '签名',
      icon: 'signature',
      when: payload => {
        return !payload.isReadonly && payload.editorTextFocus
      },
      callback: (command: Command) => {
        new Signature({
          onConfirm(payload) {
            if (!payload) return
            const { value, width, height } = payload
            if (!value || !width || !height) return
            command.executeInsertElementList([
              {
                value,
                width,
                height,
                type: ElementType.IMAGE
              }
            ])
          }
        })
      }
    },
    {
      name: '格式整理',
      icon: 'word-tool',
      when: payload => {
        return !payload.isReadonly
      },
      callback: (command: Command) => {
        command.executeWordTool()
      }
    },
    {
      name: '百度搜索：%s',
      when: payload => {
        return payload.editorHasSelection
      },
      callback: (command: Command) => {
        const text = command.getRangeText()
        if (text) {
          window.open(`https://www.baidu.com/s?ie=UTF-8&wd=${text}`, '_blank')
        }
      }
    },
    {
      name: '清空涂鸦信息',
      when: payload => {
        return payload.options.mode === EditorMode.GRAFFITI
      },
      callback: (command: Command) => {
        command.executeClearGraffiti()
      }
    },
    {
      name: '宏',
      when: payload => !payload.isReadonly,
      childMenus: [
        {
          name: '录制宏',
          icon: 'record',
          when: () => !instance.macro.isRecording(),
          callback: () => {
            instance.macro.startRecording()
          }
        },
        {
          name: '停止录制宏',
          icon: 'stop',
          when: () => instance.macro.isRecording(),
          callback: () => {
            new Dialog({
              title: '保存宏',
              data: [
                {
                  type: 'text',
                  label: '宏名称',
                  name: 'name',
                  required: true,
                  placeholder: '请输入宏名称'
                }
              ],
              onConfirm: payload => {
                const name = payload.find(p => p.name === 'name')?.value
                if (!name) return
                const macro = instance.macro.stopRecording(name)
                if (!macro) return
                localStorage.setItem(
                  MACRO_STORAGE_KEY,
                  instance.macro.exportMacros()
                )
              },
              onCancel: () => {
                instance.macro.cancelRecording()
              }
            })
          }
        },
        {
          name: '回放宏',
          when: () =>
            !instance.macro.isRecording() &&
            instance.macro.getMacros().length > 0,
          callback: () => {
            const macros = instance.macro.getMacros()
            new Dialog({
              title: '回放宏',
              data: [
                {
                  type: 'select',
                  label: '选择宏',
                  name: 'macroId',
                  required: true,
                  options: macros.map(m => ({
                    label: `${m.name} (${m.type})`,
                    value: m.id
                  }))
                }
              ],
              onConfirm: async payload => {
                const id = payload.find(p => p.name === 'macroId')?.value
                if (!id) return
                await instance.macro.play(id)
              }
            })
          }
        },
        {
          name: '管理宏',
          when: () =>
            !instance.macro.isRecording() &&
            instance.macro.getMacros().length > 0,
          callback: () => {
            const macros = instance.macro.getMacros()
            new Dialog({
              title: '管理宏',
              data: [
                {
                  type: 'select',
                  label: '选择要删除的宏',
                  name: 'macroId',
                  options: macros.map(m => ({
                    label: `${m.name} (${m.type})`,
                    value: m.id
                  }))
                }
              ],
              onConfirm: payload => {
                const id = payload.find(p => p.name === 'macroId')?.value
                if (!id) return
                if (instance.macro.removeMacro(id)) {
                  localStorage.setItem(
                    MACRO_STORAGE_KEY,
                    instance.macro.exportMacros()
                  )
                }
              }
            })
          }
        }
      ]
    }
  ])

  // 10. 快捷键注册
  instance.register.shortcutList([
    {
      key: KeyMap.P,
      mod: true,
      isGlobal: true,
      callback: (command: Command) => {
        command.executePrint()
      }
    },
    {
      key: KeyMap.F,
      mod: true,
      isGlobal: true,
      callback: (command: Command) => {
        const text = command.getRangeText()
        searchDom.click()
        if (text) {
          searchInputDom.value = text
          instance.command.executeSearch(text)
          setSearchResult()
        }
      }
    },
    {
      key: KeyMap.MINUS,
      ctrl: true,
      isGlobal: true,
      callback: (command: Command) => {
        command.executePageScaleMinus()
      }
    },
    {
      key: KeyMap.EQUAL,
      ctrl: true,
      isGlobal: true,
      callback: (command: Command) => {
        command.executePageScaleAdd()
      }
    },
    {
      key: KeyMap.ZERO,
      ctrl: true,
      isGlobal: true,
      callback: (command: Command) => {
        command.executePageScaleRecovery()
      }
    }
  ])
}

interface IArticleList {
  id: number
  name: string
  updateAt: string
}
async function getArticleList(): Promise<IArticleList[]> {
  const { data } = await request('/api/article/v1/list/by_example', {
    user
  })
  return <IArticleList[]>data
}

function appendArticle(articleList: IArticleList[]) {
  const articleListDom =
    document.querySelector<HTMLDivElement>('.article-list')!
  articleListDom.childNodes.forEach(child => child.remove())
  articleList.forEach(article => {
    const articleDom = document.createElement('div')
    articleDom.append(document.createTextNode(article.name))
    const articleDate = document.createElement('span')
    articleDate.append(document.createTextNode(article.updateAt))
    articleDom.append(articleDate)
    articleDom.onclick = () => {
      const { origin, pathname } = window.location
      window.location.href = `${origin}${pathname}?id=${article.id}${
        user ? `&user=${user}` : ''
      }`
    }
    articleListDom.append(articleDom)
  })
}

interface IArticleDetail {
  id: number
  name: string
  content: string
}
async function getArticleDetail(id: number): Promise<IArticleDetail> {
  const result = await request('/api/article/v1/get/by_id', {
    id,
    user
  })
  return <IArticleDetail>result.data
}

async function createArticle() {
  const name = window.prompt('请输入名称')
  if (!name) return
  const result = await request('/api/article/v1/add', {
    name,
    user,
    content: JSON.stringify([])
  })
  const { origin, pathname } = window.location
  window.location.href = `${origin}${pathname}?id=${result.data}${
    user ? `&user=${user}` : ''
  }`
}

async function updateArticle(content: IEditorResult) {
  await request('/api/article/v1/update', {
    id,
    name,
    user,
    content: JSON.stringify(content)
  })
  alert('更新成功')
}
