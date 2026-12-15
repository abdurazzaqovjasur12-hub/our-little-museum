// Used by both the 3D frames and the preview in the form. `bar` is the moulding width.
export const FRAME_STYLES = {
  oltin: { label: 'Oltin', color: '#b98d45', mat: '#f7f1e6', metalness: 0.65, roughness: 0.35, bar: 0.14 },
  yongoq: { label: "Yong'oq yog'ochi", color: '#4a2f1f', mat: '#efe6d6', metalness: 0.05, roughness: 0.55, bar: 0.14 },
  qora: { label: 'Qora klassik', color: '#161413', mat: '#f8f6f1', metalness: 0.2, roughness: 0.4, bar: 0.08 },
  oq: { label: 'Oq galereya', color: '#f4f1ea', mat: '#ffffff', metalness: 0, roughness: 0.6, bar: 0.1 },
  kumush: { label: 'Kumush', color: '#c3c6ca', mat: '#f1f1ef', metalness: 0.8, roughness: 0.3, bar: 0.12 }
}
export const DEFAULT_FRAME = 'oltin'
