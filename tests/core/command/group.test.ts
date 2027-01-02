import { describe, it, expect, afterEach } from 'vitest'
import { EditorZone } from '@/editor/dataset/enum/Editor'
import { ElementType } from '@/editor/dataset/enum/Element'
import type { IElement } from '@/editor/interface/Element'
import { createTestEditor } from '../../factories/editor'

describe('成组命令', () => {
  let ctx: ReturnType<typeof createTestEditor>
  afterEach(() => ctx?.destroy())

  it('重载后删除重叠批注只移除指定批注', () => {
    ctx = createTestEditor({ data: [{ value: '甲乙', groupIds: ['a', 'b'] }] })
    const { command } = ctx.editor
    command.executeDeleteGroup('a')
    expect(command.getValue().data.main[0].groupIds).toEqual(['b'])
  })

  it('从页眉定位正文批注后在正文输入', () => {
    ctx = createTestEditor({
      data: {
        header: [{ value: '页眉' }],
        main: [{ value: '正文', groupIds: ['a'] }],
        footer: []
      }
    })
    const { command } = ctx.editor
    command.executeSetZone(EditorZone.HEADER)
    command.executeLocationGroup('a')
    command.executeInsertElementList([{ value: '新' }])
    expect(command.getText()).toMatchObject({ header: '页眉', main: '正文新' })
  })

  it('嵌套表格的批注矩形和输入位置均以目标单元格为准', () => {
    const table = (...rows: IElement[][]): IElement => ({
      type: ElementType.TABLE,
      value: '',
      trList: rows.map(value => ({
        height: 42,
        tdList: [{ colspan: 1, rowspan: 1, value }]
      }))
    })
    const inner = table(
      [{ value: '表头' }],
      [{ value: '内\n文', groupIds: ['a'] }]
    )
    ctx = createTestEditor({ data: [table([{ value: '外部资料' }, inner])] })
    const { command } = ctx.editor
    expect(command.getGroupRectList('a')).toHaveLength(2)
    command.executeLocationGroup('a')
    command.executeInsertElementList([{ value: '新' }])
    expect(command.getText().main.replace(/\s/g, '')).toBe('外部资料表头内文新')
  })

  it('getGroupRectList 返回组矩形列表', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertElementList([{ value: 'hello group' }])
    ctx.editor.command.executeSelectAll()
    const groupId = ctx.editor.command.executeSetGroup()
    expect(groupId).toBeTruthy()

    const rectList = ctx.editor.command.getGroupRectList(groupId!)
    expect(Array.isArray(rectList)).toBe(true)
    expect(rectList!.length).toBeGreaterThan(0)
    for (const rect of rectList!) {
      expect(Number.isFinite(rect.x)).toBe(true)
      expect(Number.isFinite(rect.y)).toBe(true)
      expect(rect.width).toBeGreaterThanOrEqual(0)
      expect(rect.height).toBeGreaterThan(0)
    }
  })

  it('getGroupRectList 组跨行时按行拆分矩形', () => {
    ctx = createTestEditor({
      data: [
        { value: 'a', groupIds: ['g1'] },
        { value: 'b', groupIds: ['g1'] },
        { value: '\n', groupIds: ['g1'] },
        { value: 'c', groupIds: ['g1'] },
        { value: 'd', groupIds: ['g1'] },
        { value: '\n' }
      ]
    })

    const rectList = ctx.editor.command.getGroupRectList('g1')
    expect(rectList).toBeTruthy()
    expect(rectList!.length).toBe(2)
    expect(rectList![1].y).toBeGreaterThan(rectList![0].y)
  })

  it('getGroupRectList 不存在的 groupId 返回 null', () => {
    ctx = createTestEditor()
    expect(ctx.editor.command.getGroupRectList('not-exist')).toBeNull()
  })
})
