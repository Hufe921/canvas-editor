# Instance API

## How to Use

```javascript
import Editor from "@hufe921/canvas-editor"

const instance = new Editor(container, <IElement[]>data, options)
instance.apiName()
```

## version

Feature: version number

Usage：

```javascript
instance.version
```

## register.shapeList

Feature: Register custom shapes. Once registered, shapes can be inserted using their `type`. Registering the same `type` again replaces its definition and redraws the editor. Built-in shape types cannot be overridden.

```javascript
instance.register.shapeList([
  {
    type: 'cutCorner',
    name: 'Cut-corner rectangle',
    category: 'Custom',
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

`draw` exposes a Canvas-like path interface and works with Canvas, SVG, and path thumbnails. `category` and `isLine` are optional display and interaction properties. Draw functions belong to the current editor instance and are not serialized. Documents contain only serializable data such as `type` and `properties`, so register the corresponding shapes before restoring a document.

## destroy

Feature: Destroy the editor

Usage：

```javascript
instance.destroy()
```

::: warning
Only destroy the editor DOM and related events, menu bars, toolbars, external variables, etc. need to be handled by themselves.
:::
