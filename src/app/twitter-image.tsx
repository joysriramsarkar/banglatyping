import Image, { alt, contentType } from './opengraph-image';

export { alt, contentType };
// Declared locally: Next.js static analysis does not accept a re-exported
// `runtime` field in image routes.
export const runtime = 'nodejs';
export const size = { width: 1200, height: 630 };

export default Image;
