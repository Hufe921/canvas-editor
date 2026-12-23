import { afterEach, describe, expect, it } from 'vitest'
import { createTestEditor, TestEditorContext } from '../../factories/editor'
import { TraceType } from '@/editor/dataset/enum/Trace'

describe('留痕模式历史记录', () => {
  let ctx: TestEditorContext | undefined

  afterEach(() => {
    ctx?.destroy()
    ctx = undefined
  })

  const create = () => {
    ctx = createTestEditor({
      data: [{ value: 'abcdefghij\n' }],
      options: { trace: { disabled: false } }
    })
    const command = ctx.editor.command
    // 建立初始历史记录
    command.executeSetRange(10, 10)
    command.executeInsertElementList([{ value: '!' }])
    return command
  }

  const getDeletedText = (command: ReturnType<typeof create>) =>
    command
      .getValue({ extraPickAttrs: ['trace'] })
      .data.main.filter(element =>
        element.trace?.some(record => record.type === TraceType.DELETED)
      )
      .map(element => element.value)
      .join('')

  const getText = (command: ReturnType<typeof create>) =>
    command
      .getValue()
      .data.main.map(element => element.value)
      .join('')

  it.each(['X', 'XY', 'XYZ', 'UVWXYZ'])(
    '选区替换为 %s 后撤销重做恢复删除痕迹',
    value => {
      const command = create()
      command.executeSetRange(2, 6)
      command.executeInsertElementList([{ value }])
      expect(getDeletedText(command)).toBe('cdef')
      const replacedText = getText(command)

      command.executeUndo()
      expect(getText(command)).toBe('abcdefghij!\n')
      expect(getDeletedText(command)).toBe('')

      command.executeRedo()
      expect(getText(command)).toBe(replacedText)
      expect(getDeletedText(command)).toBe('cdef')
    }
  )

  it('全部替换后撤销重做恢复删除痕迹', () => {
    const command = create()
    command.executeSearch('bc')
    command.executeReplace('XYZ')
    command.executeSearch('gh')
    command.executeReplace('UVW')
    command.executeUndo()
    expect(getDeletedText(command)).toBe('bc')
    command.executeUndo()
    expect(getDeletedText(command)).toBe('')
    command.executeRedo()
    command.executeRedo()
    expect(getDeletedText(command)).toBe('bcgh')
  })

  it('多处匹配全部替换后撤销恢复原文', () => {
    const command = create()
    command.executeSetRange(11, 11)
    command.executeInsertElementList([{ value: 'bcdbcdbcd' }])
    command.executeSearch('bcd')
    command.executeReplace('XY')
    expect(getDeletedText(command)).toBe('bcdbcdbcdbcd')
    command.executeUndo()
    expect(getText(command)).toBe('abcdefghij!bcdbcdbcd\n')
    expect(getDeletedText(command)).toBe('')
  })
})
