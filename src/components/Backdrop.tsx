/** Soft drifting glow behind every page, drawn from the theme's own colors. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <div className="glow glow-a" />
      <div className="glow glow-b" />
      <div className="glow glow-c" />
    </div>
  )
}
