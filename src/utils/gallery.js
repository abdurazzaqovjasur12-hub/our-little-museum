// Pure gallery rules. Pictures from content.json are the starting collection;
// IndexedDB records add to it, override it or mark pictures as deleted.
import { pick } from './content.js'
import { DEFAULT_FRAME, FRAME_STYLES } from '../data/frameStyles.js'
import { SLOTS } from '../three/slots.js'

const TEXT_FIELDS = ['title', 'date', 'quote']
const validSlot = (slot) => Number.isInteger(slot) && slot >= 0 && slot < SLOTS.length
const safeImage = (image) =>
  typeof image === 'string' && /^(data:image\/(jpeg|png|webp);base64,|\.\/photos\/)/.test(image)

export function mergeGallery(defaults, records) {
  const byId = new Map(records.map((record) => [record.id, record]))
  const defaultIds = new Set(defaults.map((picture) => picture.id))

  const own = records.filter((record) => !defaultIds.has(record.id))
  const base = defaults.map((picture, index) => {
    const record = byId.get(picture.id)
    return {
      slot: index,
      art: index,
      frame: DEFAULT_FRAME,
      ...picture,
      ...record,
      // Untouched painted placeholders may be replaced by a new photo.
      sample: record ? record.sample === true : !picture.image
    }
  })

  // The visitor's own choices get their places first.
  const ordered = [...own, ...base.filter((p) => byId.has(p.id)), ...base.filter((p) => !byId.has(p.id))]
  const taken = new Map()
  const homeless = []
  for (const picture of ordered) {
    if (picture.deleted) continue
    if (validSlot(picture.slot) && !taken.has(picture.slot)) taken.set(picture.slot, picture)
    else homeless.push(picture)
  }
  for (const picture of homeless) {
    const free = SLOTS.findIndex((_, slot) => !taken.has(slot))
    if (free >= 0) taken.set(free, { ...picture, slot: free })
  }
  return [...taken.values()].sort((a, b) => a.slot - b.slot)
}

/** The fields of a gallery picture that are written to IndexedDB. */
function toRecord(picture) {
  const record = {
    id: picture.id,
    ...pick(picture, TEXT_FIELDS),
    frame: FRAME_STYLES[picture.frame] ? picture.frame : DEFAULT_FRAME,
    slot: picture.slot,
    sample: picture.sample === true
  }
  for (const key of ['art', 'image', 'photo', 'thumb']) {
    if (picture[key] !== undefined) record[key] = picture[key]
  }
  return record
}

/**
 * Records to write when a picture is added or changed. Moving onto a used place
 * swaps the two; a new picture may only take an empty place or a sample's.
 */
export function planSave(gallery, draft, defaultIds) {
  if (!validSlot(draft.slot)) throw new Error("Joy tanlanmagan.")
  const current = gallery.find((p) => p.id === draft.id)
  const occupant = gallery.find((p) => p.slot === draft.slot && p.id !== draft.id)
  const put = [toRecord({ ...current, ...draft, sample: false })]
  const remove = []

  if (occupant && current) put.push(toRecord({ ...occupant, slot: current.slot }))
  else if (occupant) {
    if (!occupant.sample) throw new Error('Bu joy band. Boshqa joyni tanlang.')
    if (defaultIds.has(occupant.id)) put.push({ id: occupant.id, deleted: true })
    else remove.push(occupant.id)
  }
  return { put, remove }
}

export function planDelete(id, defaultIds) {
  return defaultIds.has(id) ? { put: [{ id, deleted: true }], remove: [] } : { put: [], remove: [id] }
}

/** Reads a saved museum file into records that reproduce it exactly. */
export function recordsFromFile(data, defaultIds, toBlob) {
  if (!data?.welcome || !Array.isArray(data.pictures)) throw new Error('Not a museum file')
  const records = data.pictures
    .filter((p) => typeof p?.id === 'string')
    .map((p, index) => {
      const record = toRecord({ ...p, image: undefined, photo: undefined, thumb: undefined,
        art: Number.isInteger(p.art) ? p.art : index })
      if (safeImage(p.image)) {
        if (p.image.startsWith('data:')) record.photo = record.thumb = toBlob(p.image)
        else record.image = p.image
      }
      record.sample = !safeImage(p.image) && p.sample === true
      return record
    })
  const present = new Set(records.map((r) => r.id))
  for (const id of defaultIds) if (!present.has(id)) records.push({ id, deleted: true })
  return records
}
