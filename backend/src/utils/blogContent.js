const ApiError = require('./ApiError');

/**
 * Blog articles are stored as the editor's document tree (JSON), never as HTML. Only the
 * node types, marks and attributes below are kept, so a request cannot store anything the
 * website would not expect.
 */
const IMAGE_SRC = /^\/uploads\/blog\/[a-z0-9-]+\.(?:jpe?g|png|gif|webp)$/;
const LINK_HREF = /^(?:https?:\/\/|mailto:|tel:|\/(?!\/))/i;
const CONTAINERS = new Set(['paragraph', 'bulletList', 'orderedList', 'listItem', 'blockquote']);
const SIMPLE_MARKS = new Set(['bold', 'italic', 'underline']);
const MAX_NODES = 5000;
const MAX_DEPTH = 20;

function cleanMarks(marks) {
  return (Array.isArray(marks) ? marks : []).flatMap((mark) => {
    if (SIMPLE_MARKS.has(mark?.type)) return [{ type: mark.type }];
    const href = String(mark?.attrs?.href || '').trim();
    return mark?.type === 'link' && LINK_HREF.test(href) ? [{ type: 'link', attrs: { href } }] : [];
  });
}

function cleanContent(doc) {
  let count = 0;
  const cleanNode = (node, depth) => {
    count += 1;
    if (count > MAX_NODES || depth > MAX_DEPTH) throw new ApiError(400, 'The article is too long');
    const type = node?.type;
    if (type === 'text') {
      if (!node.text) return null;
      const marks = cleanMarks(node.marks);
      return { type, text: String(node.text), ...(marks.length ? { marks } : {}) };
    }
    if (type === 'hardBreak' || type === 'horizontalRule') return { type };
    if (type === 'image') {
      const src = String(node.attrs?.src || '');
      if (!IMAGE_SRC.test(src)) return null;
      return {
        type,
        attrs: {
          src,
          alt: String(node.attrs?.alt || '').trim().slice(0, 200),
          caption: String(node.attrs?.caption || '').trim().slice(0, 200),
          size: ['small', 'medium'].includes(node.attrs?.size) ? node.attrs.size : 'full',
        },
      };
    }
    const content = cleanChildren(node, depth);
    if (type === 'heading') return { type, attrs: { level: node.attrs?.level === 3 ? 3 : 2 }, content };
    return CONTAINERS.has(type) ? { type, content } : null;
  };
  function cleanChildren(node, depth) {
    return (Array.isArray(node?.content) ? node.content : [])
      .map((child) => cleanNode(child, depth + 1))
      .filter(Boolean);
  }
  return { type: 'doc', content: cleanChildren(doc, 0) };
}

/** Every node in the tree, in reading order. */
function* walk(node) {
  yield node;
  for (const child of node?.content || []) yield* walk(child);
}

function contentText(doc) {
  let text = '';
  for (const node of walk(doc)) {
    if (node.type === 'text') text += node.text;
    else if (['paragraph', 'heading', 'hardBreak'].includes(node.type)) text += ' ';
  }
  return text.replace(/\s+/g, ' ').trim();
}

function contentImages(doc) {
  return [...walk(doc)].filter((node) => node?.type === 'image').map((node) => node.attrs.src);
}

module.exports = { IMAGE_SRC, cleanContent, contentText, contentImages };
