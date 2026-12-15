// Set to false before sharing the museum, to hide the quote editor from visitors.
export const ALLOW_EDITING = true

export const INTRO_MS = 3400

// Serverless build (`npm run build:pages`): the site is one finished, read-only museum.
// Its pictures and texts come from content.json, photos from public/photos/.
export const STANDALONE = import.meta.env.VITE_STANDALONE === '1'
export const STANDALONE_MUSEUM = { name: 'SEN UCHUN MUZEY', author: '' }
