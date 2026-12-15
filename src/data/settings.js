// Set to false before sharing the museum, to hide the quote editor from visitors.
export const ALLOW_EDITING = true

export const INTRO_MS = 3400

// Serverless build (`npm run build:pages`): every visitor fills a museum of their own,
// kept in their browser (utils/localStore.js). Below: what it is called until they rename it.
export const STANDALONE = import.meta.env.VITE_STANDALONE === '1'
export const STANDALONE_MUSEUM = { name: 'SEN UCHUN MUZEY', author: '' }
