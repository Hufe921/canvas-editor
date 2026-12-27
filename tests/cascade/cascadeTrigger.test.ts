import { describe, it, expect, afterEach, vi } from 'vitest'
import {
  createTestEditor,
  TestEditorContext,
  waitMacroTask
} from '../factories/editor'
import { buildData } from '../factories/cascade'
import { Control } from '@/editor/core/draw/control/Control'

describe('级联事件触发', () => {
  let ctx: TestEditorContext
  afterEach(() => ctx?.destroy())

  it('控件值变化后级联重算（选"有"→ 显示；改"无"→ 还原隐藏）', async () => {
    // 初始选"无"：目标隐藏
    ctx = createTestEditor({
      data: { header: [], main: buildData('0'), footer: [] }
    })
    let target = ctx.editor.command
      .getControlList()
      .find(el => el.controlId === 'c2')
    expect(target?.control?.hide).toBe(true)
    // 改为"有"：显示且必填
    ctx.editor.command.executeSetControlValue({ id: 'c1', value: '1' })
    await waitMacroTask()
    target = ctx.editor.command
      .getControlList()
      .find(el => el.controlId === 'c2')
    expect(target?.control?.hide).toBe(false)
    expect(target?.control?.required).toBe(true)
    // 改回"无"：还原基线
    ctx.editor.command.executeSetControlValue({ id: 'c1', value: '0' })
    await waitMacroTask()
    target = ctx.editor.command
      .getControlList()
      .find(el => el.controlId === 'c2')
    expect(target?.control?.hide).toBe(true)
    expect(target?.control?.required).toBeFalsy()
  })

  it('控件变化时只读取相关规则的依赖值', async () => {
    const getValue = vi.spyOn(Control.prototype, 'getValueById')
    try {
      const data = buildData('0')
      const unrelatedData = buildData('0')
      unrelatedData[0].controlId = 'c3'
      unrelatedData[0].control!.conceptId = 'otherTrigger'
      unrelatedData[1].controlId = 'c4'
      unrelatedData[1].control!.conceptId = 'otherTarget'
      data.push(...unrelatedData)
      ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
      getValue.mockClear()

      ctx.editor.command.executeSetControlValue({ id: 'c1', value: '1' })
      await waitMacroTask()

      const requestedIds = getValue.mock.calls.map(([payload]) => payload.id)
      expect(requestedIds).toContain('c1')
      expect(requestedIds).not.toContain('c3')
      const list = ctx.editor.command.getControlList()
      expect(list.find(el => el.controlId === 'c2')?.control?.hide).toBe(false)
      expect(list.find(el => el.controlId === 'c4')?.control?.hide).toBe(true)
    } finally {
      getValue.mockRestore()
    }
  })
})
