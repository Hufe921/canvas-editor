# 实例 API

## 使用方式

```javascript
import Editor from "@hufe921/canvas-editor"

const instance = new Editor(container, <IElement[]>data, options)
instance.apiName()
```

## version

功能：版本号

用法：

```javascript
instance.version
```

## register.shapeList

功能：注册自定义形状。注册后可使用对应的 `type` 插入形状；重复注册相同 `type` 会替换原定义并重绘。内置形状名称不可被覆盖。

```javascript
instance.register.shapeList([
  {
    type: 'cutCorner',
    name: '切角矩形',
    category: '自定义',
    draw(ctx, { x, y, width, height, properties }) {
      const cut = Number(properties.cut) || 12
      ctx.moveTo(x + cut, y)
      ctx.lineTo(x + width, y)
      ctx.lineTo(x + width, y + height)
      ctx.lineTo(x, y + height)
      ctx.lineTo(x, y + cut)
      ctx.closePath()
    }
  }
])

instance.command.executeInsertShape({
  type: 'cutCorner',
  properties: { cut: 20 }
})
```

`draw` 使用与 Canvas 一致的有限路径接口，可同时用于 Canvas、SVG 和路径缩略图。`category`、`isLine` 为可选展示和交互属性。绘制函数只存在于当前编辑器实例中，不写入文档；文档仅保存 `type`、`properties` 等可序列化数据，恢复文档前需重新注册对应形状。

## destroy

功能：销毁编辑器

用法：

```javascript
instance.destroy()
```

::: warning
仅销毁编辑器 dom 及相关事件，菜单栏、工具栏、外部变量等需自行处理。
:::
