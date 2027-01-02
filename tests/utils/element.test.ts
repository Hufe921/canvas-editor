import { describe, it, expect } from 'vitest'
import {
  formatElementList,
  unzipElementList,
  zipElementList,
  pickElementAttr,
  getAnchorElement,
  isTextLikeElement,
  isTextElement,
  getElementListText,
  getTextFromElementList,
  createDomFromElementList,
  getElementListByHTML,
  isSameElementExceptValue,
  getIsBlockElement,
  getSlimCloneElementList,
  convertTextAlignToRowFlex,
  convertRowFlexToTextAlign,
  convertRowFlexToJustifyContent,
  replaceHTMLElementTag,
  scanToOwner,
  getOutermostOwner,
  getNonDeletedElementList,
  getNonTraceElementList,
  isElementTraceDeleted
} from '@/editor/utils/element'
import { ElementType } from '@/editor/dataset/enum/Element'
import { TraceType } from '@/editor/dataset/enum/Trace'
import { RowFlex } from '@/editor/dataset/enum/Row'
import { TextDirection } from '@/editor/dataset/enum/TextDirection'
import { ControlType, ControlComponent } from '@/editor/dataset/enum/Control'
import { ListType, ListStyle } from '@/editor/dataset/enum/List'
import { TitleLevel } from '@/editor/dataset/enum/Title'
import type { IElement } from '@/editor/interface/Element'

const mockOptions = {
  defaultSize: 16,
  defaultFont: 'Microsoft YaHei',
  defaultColor: '#000000',
  defaultBasicRowMarginHeight: 8,
  defaultRowMargin: 8,
  defaultTabWidth: 32,
  minSize: 8,
  maxSize: 72,
  width: 794,
  height: 1123,
  scale: 1,
  pageGap: 20,
  underlineColor: '#000000',
  strikeoutColor: '#000000',
  defaultBorderType: 'all',
  rangeColor: '#000000',
  rangeAlpha: 0.3,
  rangeMinWidth: 2,
  searchMatchColor: '#000000',
  searchNavigateMatchColor: '#000000',
  searchMatchAlpha: 0.3,
  highlightAlpha: 0.3,
  highlightMarginHeight: 2,
  resizerColor: '#000000',
  resizerSize: 5,
  marginIndicatorSize: 5,
  marginIndicatorColor: '#000000',
  margins: [100, 120, 100, 120] as [number, number, number, number],
  pageMode: 'pagination',
  renderMode: 'painter',
  defaultHyperlinkColor: '#0000ff',
  paperDirection: 'portrait',
  defaultType: 'text',
  locale: 'zh-CN',
  mode: 'edit',
  defaultTypewriterMode: false,
  placeholderData: [],
  pageNumber: {
    bottom: 40,
    size: 12,
    font: 'Microsoft YaHei',
    color: '#000000',
    rowFlex: 'center',
    format: '{pageNo}/{pageCount}'
  },
  watermark: {
    data: '',
    color: '#000000',
    size: 12,
    font: 'Microsoft YaHei',
    opacity: 0.1,
    repeat: true,
    gap: [200, 200]
  },
  control: {
    prefix: '{',
    postfix: '}',
    placeholderColor: '#000000',
    bracketColor: '#000000',
    valueSize: 12,
    valueFont: 'Microsoft YaHei',
    deletable: true
  },
  checkbox: {
    width: 12,
    height: 12,
    gap: 5,
    lineWidth: 1,
    fillStyle: '#000000',
    strokeStyle: '#000000'
  },
  radio: {
    width: 12,
    height: 12,
    gap: 5,
    lineWidth: 1,
    fillStyle: '#000000',
    strokeStyle: '#000000'
  },
  cursor: {
    width: 1,
    color: '#000000'
  },
  title: {
    defaultFirstSize: 26,
    defaultSecondSize: 24,
    defaultThirdSize: 22,
    defaultFourthSize: 20,
    defaultFifthSize: 18,
    defaultSixthSize: 16
  },
  list: {
    defaultSize: 16,
    defaultFont: 'Microsoft YaHei',
    defaultColor: '#000000',
    defaultLineDash: [],
    defaultRowFlex: 'left'
  },
  table: {
    tdPadding: 5,
    defaultBorderType: 'all',
    defaultTdBorderColor: '#000000',
    defaultTdBorderWidth: 1,
    defaultTdBackgroundColor: ''
  },
  header: {
    top: 50,
    maxHeightRadio: 1
  },
  footer: {
    bottom: 50,
    maxHeightRadio: 1
  },
  pageBreak: {
    font: 'Microsoft YaHei',
    size: 12,
    color: '#000000'
  },
  superscript: {
    fontSizeRatio: 0.6,
    offsetRatio: 0.4,
    lineWidth: 1
  },
  subscript: {
    fontSizeRatio: 0.6,
    offsetRatio: 0.4,
    lineWidth: 1
  },
  separator: {
    lineWidth: 1,
    strokeStyle: '#000000',
    dash: [5, 5]
  },
  lineBreak: {
    width: 12,
    height: 12,
    color: '#000000'
  },
  background: {
    color: '#ffffff',
    repeat: 'no-repeat',
    size: 'cover'
  },
  placeholder: {
    color: '#000000',
    size: 12,
    font: 'Microsoft YaHei'
  },
  group: {
    backgroundColor: ''
  },
  lineNumber: {
    size: 12,
    font: 'Microsoft YaHei',
    color: '#000000',
    disabled: false,
    right: 10,
    type: 'continuous'
  },
  pageBorder: {
    color: '#000000',
    lineWidth: 1,
    padding: [10, 10, 10, 10]
  },
  badge: {
    size: 10,
    font: 'Microsoft YaHei',
    color: '#000000',
    backgroundColor: '#000000'
  },
  iframeBlock: {
    src: '',
    width: 300,
    height: 200
  },
  block: {
    src: '',
    width: 300,
    height: 200
  },
  label: {
    size: 12,
    font: 'Microsoft YaHei',
    color: '#000000',
    valueStyle: {}
  },
  whiteSpace: {
    size: 12,
    font: 'Microsoft YaHei',
    color: '#000000'
  },
  magnifier: {
    size: 12,
    font: 'Microsoft YaHei',
    color: '#000000'
  },
  wordBreak: 'break-all',
  dragDisable: false,
  historyMaxRecordCount: 100,
  i18nLangItems: [],
  letterClass: [],
  textareaBorderColor: '#000000',
  imageMaxWidth: 100,
  imageMaxHeight: 100,
  imageViewer: {
    zIndex: 1000
  },
  defaultAlpha: 1,
  hoverOpacity: 0.7,
  activeOpacity: 1,
  strikethrough: {
    lineWidth: 1,
    color: '#000000'
  },
  underline: {
    lineWidth: 1,
    color: '#000000',
    style: 'solid'
  }
} as any

describe('formatElementList', () => {
  it('空数组会补偿零宽字符', () => {
    const list: any[] = []
    formatElementList(list, { editorOptions: mockOptions })
    expect(list.length).toBeGreaterThan(0)
    expect(list[0].value).toBe('\u200B')
  })

  it('普通文本元素应用默认值', () => {
    const list = [{ value: 'hello' }]
    formatElementList(list as any, { editorOptions: mockOptions })
    expect(list.length).toBeGreaterThan(1)
    expect(list[0].value).toBe('\u200B')
  })

  it('isForceCompensation 强制补偿首字符', () => {
    const list = [{ value: 'a' }]
    formatElementList(list as any, {
      isForceCompensation: true,
      editorOptions: mockOptions
    })
    expect(list[0].value).toBe('\u200B')
  })

  it('isHandleFirstElement false 跳过首字符补偿', () => {
    const list = [{ value: 'hello' }]
    formatElementList(list as any, {
      isHandleFirstElement: false,
      editorOptions: mockOptions
    })
    expect(list[0].value).not.toBe('\u200B')
  })

  it('控件占位支持图片和图文元素且不修改原始配置', () => {
    const placeholder: IElement[] = [
      {
        type: ElementType.IMAGE,
        value: 'data:image/png;base64,placeholder',
        width: 120,
        height: 80
      },
      { value: '请选择' }
    ]
    const list: IElement[] = [
      {
        type: ElementType.CONTROL,
        value: '',
        control: {
          type: ControlType.TEXT,
          value: null,
          placeholder
        }
      }
    ]

    formatElementList(list, {
      isHandleFirstElement: false,
      editorOptions: mockOptions
    })

    const placeholderList = list.filter(
      element => element.controlComponent === ControlComponent.PLACEHOLDER
    )
    expect(placeholderList).toHaveLength(4)
    expect(placeholderList[0]).toMatchObject({
      type: ElementType.IMAGE,
      value: 'data:image/png;base64,placeholder',
      width: 120,
      height: 80
    })
    expect(placeholderList.slice(1).map(element => element.value)).toEqual([
      '请',
      '选',
      '择'
    ])
    expect(placeholderList[0]).not.toBe(placeholder[0])
    expect(placeholder[0].controlId).toBeUndefined()
  })
})

describe('unzipElementList', () => {
  it('单字符元素直接返回', () => {
    const list = [{ value: 'a' }]
    const result = unzipElementList(list as any)
    expect(result.length).toBe(1)
    expect(result[0].value).toBe('a')
  })

  it('多字符元素拆分为单字符', () => {
    const list = [{ value: 'abc', bold: true }]
    const result = unzipElementList(list as any)
    expect(result.length).toBe(3)
    expect(result[0].value).toBe('a')
    expect(result[0].bold).toBe(true)
    expect(result[1].value).toBe('b')
    expect(result[2].value).toBe('c')
  })
})

describe('zipElementList', () => {
  it('仅合并字距相同的相邻文本', () => {
    const list = [{ value: '甲乙', letterSpacing: 8 }, { value: '丙' }]
    expect(zipElementList(unzipElementList(list))).toEqual(list)
  })

  it.each([ControlType.CHECKBOX, ControlType.RADIO])(
    '%s 的选项间距不作为字距保存',
    type => {
      const list: IElement[] = [
        {
          type: ElementType.CONTROL,
          value: '',
          control: {
            type,
            value: null,
            valueSets: [{ code: 'A', value: '同意' }]
          }
        }
      ]
      formatElementList(list, { editorOptions: mockOptions })
      expect(zipElementList(list)[0].control?.value).toEqual([
        { value: '同意' }
      ])
    }
  )

  it('按同级列表样式分组，保留子列表的层级和样式', () => {
    const item = (value: string, listStyle: ListStyle, listLevel = 0) => ({
      value,
      listStyle,
      listLevel,
      listId: value,
      listType: ListType.UL
    })
    const result = zipElementList([
      item('甲', ListStyle.DISC),
      item('子', ListStyle.CIRCLE, 1),
      item('乙', ListStyle.SQUARE)
    ])
    expect(result.map(el => el.listStyle)).toEqual([
      ListStyle.DISC,
      ListStyle.SQUARE
    ])
    expect(result[0].valueList?.[1]).toMatchObject({
      value: '子',
      listLevel: 1,
      listStyle: ListStyle.CIRCLE
    })
  })

  it('相邻文本元素合并', () => {
    const list = [
      { value: 'a', type: ElementType.TEXT },
      { value: 'b', type: ElementType.TEXT }
    ]
    const result = zipElementList(list as any)
    expect(result.length).toBe(1)
    expect(result[0].value).toBe('ab')
  })

  it('相同 trace 的相邻文本元素合并', () => {
    const trace = [{ type: TraceType.DELETED, author: 'hufe', timestamp: 1 }]
    const list = [
      { value: 'a', type: ElementType.TEXT, size: 16, trace },
      { value: 'b', type: ElementType.TEXT, size: 16, trace: [...trace] }
    ]
    const result = zipElementList(list as any)
    expect(result.length).toBe(1)
    expect(result[0].value).toBe('ab')
    expect(result[0].trace).toEqual(trace)
  })

  it('不同 trace 的相邻文本元素不合并', () => {
    const list = [
      {
        value: 'a',
        type: ElementType.TEXT,
        trace: [{ type: TraceType.DELETED, author: 'hufe', timestamp: 1 }]
      },
      {
        value: 'b',
        type: ElementType.TEXT,
        trace: [{ type: TraceType.DELETED, author: 'hufe', timestamp: 2 }]
      }
    ]
    const result = zipElementList(list as any)
    expect(result.length).toBe(2)
  })

  it('先插入后删除的相邻元素合并，保留两条记录', () => {
    const trace = [
      { type: TraceType.INSERTED, author: 'hufe', timestamp: 1 },
      { type: TraceType.DELETED, author: 'hufe', timestamp: 2 }
    ]
    const list = [
      { value: 'a', type: ElementType.TEXT, size: 16, trace },
      { value: 'b', type: ElementType.TEXT, size: 16, trace: [...trace] }
    ]
    const result = zipElementList(list as any)
    expect(result.length).toBe(1)
    expect(result[0].value).toBe('ab')
    expect(result[0].trace).toHaveLength(2)
    expect(result[0].trace?.[0].type).toBe(TraceType.INSERTED)
    expect(result[0].trace?.[1].type).toBe(TraceType.DELETED)
  })
})

describe('trace element filter', () => {
  it('仅过滤最后一条留痕为删除的元素', () => {
    const insertedThenDeleted: IElement = {
      value: 'a',
      trace: [{ type: TraceType.INSERTED }, { type: TraceType.DELETED }]
    }
    const deletedThenInserted: IElement = {
      value: 'b',
      trace: [{ type: TraceType.DELETED }, { type: TraceType.INSERTED }]
    }

    expect(isElementTraceDeleted(insertedThenDeleted)).toBe(true)
    expect(isElementTraceDeleted(deletedThenInserted)).toBe(false)
    expect(
      getNonDeletedElementList([insertedThenDeleted, deletedThenInserted])
    ).toEqual([deletedThenInserted])
  })

  it('递归过滤嵌套内容且不修改原始元素', () => {
    const elementList: IElement[] = [
      {
        type: ElementType.TABLE,
        value: '',
        colgroup: [],
        trList: [
          {
            height: 0,
            tdList: [
              {
                colspan: 1,
                rowspan: 1,
                value: [
                  { value: 'visible' },
                  {
                    value: 'deleted',
                    trace: [{ type: TraceType.DELETED }]
                  }
                ]
              }
            ]
          }
        ]
      },
      {
        type: ElementType.CONTROL,
        value: '',
        control: {
          type: ControlType.TEXT,
          value: [
            { value: 'kept' },
            {
              value: 'removed',
              trace: [{ type: TraceType.DELETED }]
            }
          ]
        }
      }
    ]

    const result = getNonDeletedElementList(elementList)

    expect(result[0].trList![0].tdList[0].value).toHaveLength(1)
    expect(result[1].control!.value).toHaveLength(1)
    expect(elementList[0].trList![0].tdList[0].value).toHaveLength(2)
    expect(elementList[1].control!.value).toHaveLength(2)
  })
})

describe('getNonTraceElementList', () => {
  it('剥离全部留痕记录并剔除软删除元素', () => {
    const elementList: IElement[] = [
      { value: 'kept', trace: [{ type: TraceType.INSERTED }] },
      { value: 'gone', trace: [{ type: TraceType.DELETED }] },
      {
        type: ElementType.CONTROL,
        value: '',
        control: {
          type: ControlType.TEXT,
          value: [
            { value: 'inner', trace: [{ type: TraceType.INSERTED }] },
            { value: 'removed', trace: [{ type: TraceType.DELETED }] }
          ]
        }
      },
      {
        type: ElementType.TABLE,
        value: '',
        trList: [
          {
            height: 30,
            tdList: [
              {
                colspan: 1,
                rowspan: 1,
                value: [
                  { value: 'cell', trace: [{ type: TraceType.INSERTED }] }
                ]
              }
            ]
          }
        ]
      }
    ]

    const result = getNonTraceElementList(elementList)

    expect(result).toHaveLength(3)
    expect(result[0].trace).toBeUndefined()
    expect(result[1].control!.value).toEqual([{ value: 'inner' }])
    expect(result[2].trList![0].tdList[0].value).toEqual([{ value: 'cell' }])
    // 不污染入参
    expect(elementList[0].trace).toHaveLength(1)
    expect(elementList[2].control!.value).toHaveLength(2)
  })
})

describe('pickElementAttr', () => {
  it('返回默认压缩属性', () => {
    const el = { value: 'hello', bold: true, size: 16, color: '#f00' }
    const result = pickElementAttr(el as any)
    expect(result).toHaveProperty('value')
    expect(result).toHaveProperty('bold')
    expect(result).toHaveProperty('size')
  })
})

describe('getAnchorElement', () => {
  it('从列表中获取指定索引的锚点元素', () => {
    const list = [{ value: 'hello' }, { value: 'world' }]
    const result = getAnchorElement(list as any, 0)
    expect(result).toBeTruthy()
  })

  it('空列表返回 null', () => {
    const result = getAnchorElement([], 0)
    expect(result).toBeNull()
  })
})

describe('isTextLikeElement', () => {
  it('纯文本返回 true', () => {
    expect(isTextLikeElement({ value: 'hello' } as any)).toBe(true)
  })

  it('图片返回 false', () => {
    expect(
      isTextLikeElement({ value: '', type: ElementType.IMAGE } as any)
    ).toBe(false)
  })
})

describe('isTextElement', () => {
  it('纯文本返回 true', () => {
    expect(
      isTextElement({ value: 'hello', type: ElementType.TEXT } as any)
    ).toBe(true)
  })

  it('无 type 的文本返回 true', () => {
    expect(isTextElement({ value: 'hello' } as any)).toBe(true)
  })
})

describe('getElementListText', () => {
  it('提取元素列表文本', () => {
    const list = [{ value: 'hello' }, { value: 'world' }]
    expect(getElementListText(list as any)).toBe('helloworld')
  })
})

describe('getTextFromElementList', () => {
  it('从元素列表提取纯文本', () => {
    const list = [{ value: 'hello' }, { value: '\n' }, { value: 'world' }]
    const result = getTextFromElementList(list as any)
    expect(result).toContain('hello')
    expect(result).toContain('world')
  })

  const createControl = (value: IElement[]): IElement => ({
    type: ElementType.CONTROL,
    value: '',
    control: { type: ControlType.TEXT, value, preText: '<', postText: '>' }
  })

  it('控件值包含多种样式时提取完整文本', () => {
    const control = createControl([
      { value: 'John ' },
      { value: 'Smith', bold: true },
      { value: '', type: ElementType.TAB },
      { value: 'MD' }
    ])
    expect(getTextFromElementList([control])).toBe('<John Smith\tMD>')
  })

  it('提取嵌套控件文本', () => {
    const control = createControl([
      { value: 'a' },
      createControl([{ value: 'b' }]),
      { value: 'c' }
    ])
    expect(getTextFromElementList([control])).toBe('<a<b>c>')
  })

  it('控件值为空时不输出前后文本', () => {
    expect(getTextFromElementList([createControl([])])).toBe('')
  })
})

describe('createDomFromElementList', () => {
  it('将元素列表转为 DOM', () => {
    const list = [{ value: 'hello' }]
    const dom = createDomFromElementList(list as any)
    expect(dom).toBeTruthy()
    expect(dom.tagName).toBe('DIV')
  })

  it('默认 LTR 不增加方向容器', () => {
    const dom = createDomFromElementList([{ value: 'hello' }])
    expect(dom.innerHTML).not.toContain('dir=')
  })

  it('导出段落方向并支持复制后的 HTML 回读', () => {
    const source: IElement[] = [
      { value: 'مرحبا', direction: TextDirection.RTL },
      { value: '\n', direction: TextDirection.RTL },
      { value: 'abc', direction: TextDirection.LTR },
      { value: '123', direction: TextDirection.AUTO }
    ]
    const dom = createDomFromElementList(source)
    expect(dom.querySelector('[dir="rtl"]')).not.toBeNull()
    expect(dom.querySelector('[dir="auto"]')).not.toBeNull()
    const result = getElementListByHTML(dom.innerHTML, { innerWidth: 500 })
    expect(result.find(item => item.value.includes('مرحبا'))?.direction).toBe(
      TextDirection.RTL
    )
    expect(
      result.find(item => item.value === 'abc')?.direction ?? TextDirection.LTR
    ).toBe(TextDirection.LTR)
    expect(result.find(item => item.value === '123')?.direction).toBe(
      TextDirection.AUTO
    )
  })
})

describe('getElementListByHTML', () => {
  it('从 HTML 解析元素列表', () => {
    const html = '<p>hello world</p>'
    const result = getElementListByHTML(html, { innerWidth: 500 })
    expect(Array.isArray(result)).toBe(true)
    expect(result.length).toBeGreaterThan(0)
  })

  it('继承 dir、读取内联 direction 并保留 auto', () => {
    const result = getElementListByHTML(
      '<div dir="rtl">مرحبا<span dir="ltr">abc</span></div><p dir="auto">123</p>',
      { innerWidth: 500 }
    )
    expect(result.find(item => item.value === 'مرحبا')?.direction).toBe(
      TextDirection.RTL
    )
    expect(result.find(item => item.value === 'abc')?.direction).toBe(
      TextDirection.LTR
    )
    expect(result.find(item => item.value === '123')?.direction).toBe(
      TextDirection.AUTO
    )
  })

  it('导入超链接和表格方向', () => {
    const result = getElementListByHTML(
      '<a dir="rtl" href="https://example.com">مرحبا</a><table dir="rtl"><tr><td>abc</td></tr></table>',
      { innerWidth: 500 }
    )
    const link = result.find(item => item.type === ElementType.HYPERLINK)
    const table = result.find(item => item.type === ElementType.TABLE)
    expect(link?.direction).toBe(TextDirection.RTL)
    expect(link?.valueList?.[0].direction).toBe(TextDirection.RTL)
    expect(table?.direction).toBe(TextDirection.RTL)
  })

  // 递归取出表格各行各单元格：嵌套表格以数组形式表示
  function getTableTextList(table?: IElement): unknown[] {
    return table!.trList!.map(tr =>
      tr.tdList.map(td =>
        td.value.map(item =>
          item.type === ElementType.TABLE ? getTableTextList(item) : item.value
        )
      )
    )
  }

  it('嵌套表格的行与单元格不重复计入外层表格', () => {
    const [table] = getElementListByHTML(
      '<table><tr><td>a<table><tr><td>b<table><tr><td>c</td></tr></table></td><td>d</td></tr></table></td><td>e</td></tr><tr><th>f</th><td>g</td></tr></table>',
      { innerWidth: 500 }
    )
    expect(getTableTextList(table)).toEqual([
      [['a', [[['b', [[['c']]]], ['d']]]], ['e']],
      [['f'], ['g']]
    ])
    expect(table.colgroup).toEqual([{ width: 250 }, { width: 250 }])
  })

  it('外层表格列宽不取嵌套表格的 col', () => {
    const [table] = getElementListByHTML(
      '<table><tr><td><table><colgroup><col width="30"></colgroup><tr><td>a</td></tr></table></td><td>b</td></tr></table>',
      { innerWidth: 500 }
    )
    expect(table.colgroup).toEqual([{ width: 250 }, { width: 250 }])
    const nestedTable = table.trList![0].tdList[0].value[0]
    expect(nestedTable.colgroup).toEqual([{ width: 30 }])
  })

  it('嵌套表格反复导出导入后内容不变', () => {
    const html =
      '<table><thead><tr><th>a</th></tr></thead><tbody><tr><td><table><tr><td>b</td></tr></table></td></tr></tbody></table>'
    let elementList = getElementListByHTML(html, { innerWidth: 500 })
    for (let i = 0; i < 3; i++) {
      elementList = getElementListByHTML(
        createDomFromElementList(elementList).innerHTML,
        { innerWidth: 500 }
      )
    }
    expect(getTableTextList(elementList[0])).toEqual([[['a']], [[[[['b']]]]]])
  })
})

describe('isSameElementExceptValue', () => {
  it('相同属性不同 value 返回 true', () => {
    const a = { value: 'hello', bold: true, size: 16 }
    const b = { value: 'world', bold: true, size: 16 }
    expect(isSameElementExceptValue(a as any, b as any)).toBe(true)
  })

  it('不同属性返回 false', () => {
    const a = { value: 'hello', bold: true }
    const b = { value: 'world', bold: false }
    expect(isSameElementExceptValue(a as any, b as any)).toBe(false)
  })
})

describe('getIsBlockElement', () => {
  it('表格是块级元素', () => {
    expect(getIsBlockElement({ type: ElementType.TABLE } as any)).toBe(true)
  })

  it('纯文本不是块级元素', () => {
    expect(getIsBlockElement({ value: 'hello' } as any)).toBe(false)
  })

  it('undefined 返回 false', () => {
    expect(getIsBlockElement(undefined)).toBe(false)
  })
})

describe('getSlimCloneElementList', () => {
  it('返回浅拷贝列表', () => {
    const list = [{ value: 'hello' }, { value: 'world' }]
    const result = getSlimCloneElementList(list as any)
    expect(result).toHaveLength(2)
    expect(result[0].value).toBe('hello')
    expect(result).not.toBe(list)
  })
})

describe('convertTextAlignToRowFlex', () => {
  it('center 转 center', () => {
    const el = document.createElement('div')
    el.style.textAlign = 'center'
    expect(convertTextAlignToRowFlex(el)).toBe(RowFlex.CENTER)
  })

  it('right 转 right', () => {
    const el = document.createElement('div')
    el.style.textAlign = 'right'
    expect(convertTextAlignToRowFlex(el)).toBe(RowFlex.RIGHT)
  })
})

describe('convertRowFlexToTextAlign', () => {
  it('center 转 center', () => {
    expect(convertRowFlexToTextAlign(RowFlex.CENTER)).toBe('center')
  })

  it('right 转 right', () => {
    expect(convertRowFlexToTextAlign(RowFlex.RIGHT)).toBe('right')
  })
})

describe('convertRowFlexToJustifyContent', () => {
  it('center 转 center', () => {
    expect(convertRowFlexToJustifyContent(RowFlex.CENTER)).toBe('center')
  })

  it('left 转 flex-start', () => {
    expect(convertRowFlexToJustifyContent(RowFlex.LEFT)).toBe('flex-start')
  })
})

describe('replaceHTMLElementTag', () => {
  it('创建新标签并复制属性内容', () => {
    const parent = document.createElement('div')
    parent.innerHTML = '<b>bold</b>'
    const node = parent.querySelector('b')!
    const newNode = replaceHTMLElementTag(node, 'strong')
    expect(newNode.tagName).toBe('STRONG')
    expect(newNode.innerHTML).toBe('bold')
  })
})

describe('scanToOwner', () => {
  const buildEl = (
    controlId: string,
    controlComponent: ControlComponent,
    value = ''
  ): IElement => ({
    type: ElementType.CONTROL,
    value,
    controlId,
    controlComponent,
    control: { type: ControlType.TEXT, value: null } as any
  })

  const list = [
    buildEl('OUT', ControlComponent.PREFIX, '{'),
    buildEl('OUT', ControlComponent.VALUE, 'a'),
    buildEl('IN', ControlComponent.PREFIX, '{'),
    buildEl('IN', ControlComponent.VALUE, 'x'),
    buildEl('IN', ControlComponent.POSTFIX, '}'),
    buildEl('OUT', ControlComponent.VALUE, 'b'),
    buildEl('OUT', ControlComponent.POSTFIX, '}')
  ]

  it('向右步进跳过内层段', () => {
    expect(scanToOwner(list, 1, 1, 'OUT')).toBe(5)
  })

  it('向左步进跳过内层段落', () => {
    expect(scanToOwner(list, 5, -1, 'OUT')).toBe(1)
  })

  it('同 ownerId 时正常单步', () => {
    expect(scanToOwner(list, 0, 1, 'OUT')).toBe(1)
  })

  it('越界返回边界', () => {
    expect(scanToOwner(list, 6, 1, 'OUT')).toBe(7)
    expect(scanToOwner(list, 0, -1, 'OUT')).toBe(-1)
  })
})

describe('getOutermostOwner', () => {
  const buildEl = (
    controlId: string,
    controlComponent: ControlComponent,
    value = ''
  ): IElement => ({
    type: ElementType.CONTROL,
    value,
    controlId,
    controlComponent,
    control: { type: ControlType.TEXT, value: null } as any
  })

  it('无嵌套时返回当前 controlId', () => {
    const list = [
      buildEl('A', ControlComponent.PREFIX),
      buildEl('A', ControlComponent.VALUE, 'x'),
      buildEl('A', ControlComponent.POSTFIX)
    ]
    expect(getOutermostOwner(list, 1)).toBe('A')
  })

  it('嵌套时返回最外层 controlId', () => {
    const list = [
      buildEl('OUT', ControlComponent.PREFIX),
      buildEl('OUT', ControlComponent.VALUE, 'a'),
      buildEl('MID', ControlComponent.PREFIX),
      buildEl('MID', ControlComponent.VALUE, 'b'),
      buildEl('IN', ControlComponent.PREFIX),
      buildEl('IN', ControlComponent.VALUE, 'c'),
      buildEl('IN', ControlComponent.POSTFIX),
      buildEl('MID', ControlComponent.POSTFIX),
      buildEl('OUT', ControlComponent.POSTFIX)
    ]
    expect(getOutermostOwner(list, 5)).toBe('OUT')
    expect(getOutermostOwner(list, 3)).toBe('OUT')
  })

  it('非控件位置返回 null', () => {
    const list = [{ value: 'plain text' }]
    expect(getOutermostOwner(list, 0)).toBeNull()
  })
})

describe('formatElementList - 嵌套控件', () => {
  it('外层 TEXT 的 value 含内层控件时保留内层 controlId', () => {
    const input: IElement[] = [
      {
        type: ElementType.CONTROL,
        value: '',
        control: {
          type: ControlType.TEXT,
          value: [
            { value: '结婚年龄：' },
            {
              type: ElementType.CONTROL,
              value: '',
              control: {
                type: ControlType.TEXT,
                value: null,
                placeholder: '年龄'
              }
            },
            { value: ' 岁' }
          ],
          placeholder: '结婚年龄'
        }
      }
    ]
    formatElementList(input, {
      editorOptions: mockOptions as any,
      isForceCompensation: true
    })
    const innerControlIds = new Set(
      input
        .filter(el => el.controlComponent === ControlComponent.PREFIX)
        .map(el => el.controlId)
    )
    expect(innerControlIds.size).toBe(2)
  })
})

describe('zipElementList - 嵌套控件', () => {
  it('外层 TEXT 含内层控件时正确压缩为嵌套结构', () => {
    const outerId = 'out-1'
    const innerId = 'in-1'
    const flat: IElement[] = [
      {
        type: ElementType.CONTROL,
        value: '{',
        controlId: outerId,
        controlComponent: ControlComponent.PREFIX,
        control: { type: ControlType.TEXT, value: null }
      },
      {
        type: ElementType.CONTROL,
        value: 'a',
        controlId: outerId,
        controlComponent: ControlComponent.VALUE,
        control: { type: ControlType.TEXT, value: null }
      },
      {
        type: ElementType.CONTROL,
        value: '{',
        controlId: innerId,
        controlComponent: ControlComponent.PREFIX,
        control: { type: ControlType.TEXT, value: null }
      },
      {
        type: ElementType.CONTROL,
        value: 'x',
        controlId: innerId,
        controlComponent: ControlComponent.VALUE,
        control: { type: ControlType.TEXT, value: null }
      },
      {
        type: ElementType.CONTROL,
        value: '}',
        controlId: innerId,
        controlComponent: ControlComponent.POSTFIX,
        control: { type: ControlType.TEXT, value: null }
      },
      {
        type: ElementType.CONTROL,
        value: 'b',
        controlId: outerId,
        controlComponent: ControlComponent.VALUE,
        control: { type: ControlType.TEXT, value: null }
      },
      {
        type: ElementType.CONTROL,
        value: '}',
        controlId: outerId,
        controlComponent: ControlComponent.POSTFIX,
        control: { type: ControlType.TEXT, value: null }
      }
    ]
    const zipped = zipElementList(flat)
    expect(zipped.length).toBe(1)
    expect(zipped[0].control).toBeDefined()
    expect(zipped[0].control!.value!.length).toBe(3)
    const innerElement = zipped[0].control!.value![1]
    expect(innerElement.type).toBe(ElementType.CONTROL)
    expect(innerElement.control).toBeDefined()
    expect(innerElement.control!.value!.length).toBe(1)
    expect(innerElement.control!.value![0].value).toBe('x')
  })

  it('外层含多个并列内层控件时不重复嵌套', () => {
    const outerId = 'out-1'
    const in1Id = 'in-1'
    const in2Id = 'in-2'
    const make = (
      id: string,
      comp: ControlComponent,
      value = ''
    ): IElement => ({
      type: ElementType.CONTROL,
      value,
      controlId: id,
      controlComponent: comp,
      control: { type: ControlType.TEXT, value: null }
    })
    const flat: IElement[] = [
      make(outerId, ControlComponent.PREFIX, '{'),
      make(outerId, ControlComponent.VALUE, 'a'),
      make(in1Id, ControlComponent.PREFIX, '{'),
      make(in1Id, ControlComponent.VALUE, 'x'),
      make(in1Id, ControlComponent.POSTFIX, '}'),
      make(outerId, ControlComponent.VALUE, 'b'),
      make(in2Id, ControlComponent.PREFIX, '{'),
      make(in2Id, ControlComponent.VALUE, 'y'),
      make(in2Id, ControlComponent.POSTFIX, '}'),
      make(outerId, ControlComponent.VALUE, 'c'),
      make(outerId, ControlComponent.POSTFIX, '}')
    ]
    const zipped = zipElementList(flat)
    expect(zipped.length).toBe(1)
    const outerValue = zipped[0].control!.value!
    // 期望结构: ['a', IN1, 'b', IN2, 'c']
    expect(outerValue.length).toBe(5)
    expect(outerValue[0].value).toBe('a')
    expect(outerValue[1].type).toBe(ElementType.CONTROL)
    expect(outerValue[1].control!.value!.length).toBe(1)
    expect(outerValue[1].control!.value![0].value).toBe('x')
    expect(outerValue[2].value).toBe('b')
    expect(outerValue[3].type).toBe(ElementType.CONTROL)
    expect(outerValue[3].control!.value!.length).toBe(1)
    expect(outerValue[3].control!.value![0].value).toBe('y')
    expect(outerValue[4].value).toBe('c')
  })
})

describe('formatElementList - 容器 hint 继承', () => {
  it('列表容器 hint 向下继承到子元素', () => {
    const list: any[] = [
      {
        type: ElementType.LIST,
        listType: ListType.UL,
        listStyle: ListStyle.DISC,
        hint: '这是一个列表项提示',
        valueList: [{ value: 'a' }]
      }
    ]
    formatElementList(list, { editorOptions: mockOptions })
    // 父 LIST 节点被展开后，子元素应继承 hint（文本被拆为单字）
    const child = list.find(el => el.value === 'a')
    expect(child?.hint).toBe('这是一个列表项提示')
  })

  it('超链接容器 hint 向下继承到子元素', () => {
    const list: any[] = [
      {
        type: ElementType.HYPERLINK,
        url: 'https://example.com',
        hint: '点击跳转',
        valueList: [{ value: 'a' }]
      }
    ]
    formatElementList(list, { editorOptions: mockOptions })
    const child = list.find(el => el.value === 'a')
    expect(child?.hint).toBe('点击跳转')
  })

  it('标题容器 hint 向下继承到子元素', () => {
    const list: any[] = [
      {
        type: ElementType.TITLE,
        level: TitleLevel.FIRST,
        hint: '标题说明',
        valueList: [{ value: 'a' }]
      }
    ]
    formatElementList(list, { editorOptions: mockOptions })
    const child = list.find(el => el.value === 'a')
    expect(child?.hint).toBe('标题说明')
  })

  it('子元素自身 hint 优先于容器 hint', () => {
    const list: any[] = [
      {
        type: ElementType.LIST,
        listType: ListType.UL,
        listStyle: ListStyle.DISC,
        hint: '容器提示',
        valueList: [{ value: 'a', hint: '子元素提示' }]
      }
    ]
    formatElementList(list, { editorOptions: mockOptions })
    const child = list.find(el => el.value === 'a')
    expect(child?.hint).toBe('子元素提示')
  })

  it('未配置 hint 的容器不污染子元素', () => {
    const list: any[] = [
      {
        type: ElementType.LIST,
        listType: ListType.UL,
        listStyle: ListStyle.DISC,
        valueList: [{ value: 'a' }]
      }
    ]
    formatElementList(list, { editorOptions: mockOptions })
    const child = list.find(el => el.value === 'a')
    expect(child?.hint).toBeUndefined()
  })

  it('控件元素 hint 向下继承到展开后的子元素', () => {
    const list: any[] = [
      {
        type: ElementType.CONTROL,
        value: '',
        hint: '请输入姓名',
        control: {
          type: ControlType.TEXT,
          value: null,
          placeholder: '姓名'
        }
      }
    ]
    formatElementList(list, { editorOptions: mockOptions as any })
    // 控件父节点展开为 prefix/placeholder/postfix 等子元素，均应继承 hint
    const controlChildren = list.filter(el => el.controlId)
    expect(controlChildren.length).toBeGreaterThan(0)
    for (const child of controlChildren) {
      expect(child.hint).toBe('请输入姓名')
    }
    expect(zipElementList(list)[0].hint).toBe('请输入姓名')
  })
})
