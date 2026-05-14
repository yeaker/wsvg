/**
 * Command registry — identical public surface to the M2 X6 era, only the
 * `CommandContext` payload changes. UI callers (menu bar, toolbar, context
 * menu, keyboard bindings) rely on the `commands.execute(id)` API and are
 * unchanged.
 */

export interface CommandContext {
  /** The editable SVG root. All data mutations happen inside this element. */
  canvas: SVGSVGElement
  /** The sibling SVG that hosts transient decorations (selection box,
   *  resize handles, ports). Not serialised to disk. */
  overlay: SVGSVGElement
  /** The wrapping <div> that gets transformed for zoom/pan. */
  viewport: HTMLElement
}

export interface CommandDef {
  id: string
  label: string
  canExecute?: (ctx: CommandContext) => boolean
  execute: (ctx: CommandContext, args?: Record<string, unknown>) => void | Promise<void>
}

class Registry {
  private readonly map = new Map<string, CommandDef>()
  private ctx: CommandContext | null = null

  bindContext(ctx: CommandContext | null): void {
    this.ctx = ctx
  }

  register(def: CommandDef): void {
    this.map.set(def.id, def)
  }

  registerAll(defs: CommandDef[]): void {
    for (const d of defs) this.register(d)
  }

  get(id: string): CommandDef | undefined {
    return this.map.get(id)
  }

  canExecute(id: string): boolean {
    const def = this.map.get(id)
    if (!def || !this.ctx) return false
    return def.canExecute ? def.canExecute(this.ctx) : true
  }

  async execute(id: string, args?: Record<string, unknown>): Promise<void> {
    const def = this.map.get(id)
    if (!def) {
      console.warn('[commands] unknown command:', id)
      return
    }
    if (!this.ctx) {
      console.warn('[commands] no canvas context bound for', id)
      return
    }
    if (def.canExecute && !def.canExecute(this.ctx)) return
    await def.execute(this.ctx, args)
  }
}

export const commands = new Registry()
