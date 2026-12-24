import type { Editor } from "@tiptap/core";

/** Pages of the public website an article can link to, with a ready-made link text. */
export const WEBSITE_PAGES = [
  { href: "/admissions", label: "Admissions", text: "Apply for admission" },
  { href: "/programs", label: "Programs", text: "See our programs" },
  { href: "/faculty", label: "Faculty", text: "Meet our teachers" },
  { href: "/achievements", label: "Achievers", text: "See our students' results" },
  { href: "/about", label: "About us", text: "Learn more about The Concept Academy" },
  { href: "/contact", label: "Contact", text: "Contact us" },
  { href: "/institutions/school", label: "The Concept School", text: "Visit The Concept School" },
  { href: "/institutions/college", label: "The Concept College", text: "Visit The Concept College" },
  { href: "/institutions/academy", label: "The Concept Academy", text: "Visit The Concept Academy" },
];

/** "/admissions" stays, "example.com" → https://example.com, "a@b.com" → mailto:a@b.com. Null when it is not a usable link. */
export function toLinkHref(value: string): string | null {
  const text = value.trim();
  if (!text || /\s/.test(text)) return null;
  if (/^(https?:\/\/|mailto:|tel:|\/(?!\/))/i.test(text)) return text;
  if (/^[^/@]+@[^/@]+\.[^/@]+$/.test(text)) return `mailto:${text}`;
  return /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(text) ? `https://${text}` : null;
}

/** Link to a page of this website. */
export function isOwnLink(href: string): boolean {
  if (href.startsWith("/")) return true;
  try {
    return new URL(href).hostname === window.location.hostname;
  } catch {
    return false;
  }
}

export interface ArticleLink {
  href: string;
  text: string;
  from: number;
  to: number;
}

/** Links in the article with their position. Differently styled parts of one link count once. */
export function articleLinks(editor: Editor): ArticleLink[] {
  const links: ArticleLink[] = [];
  editor.state.doc.descendants((node, pos) => {
    const href = node.isText ? node.marks.find((m) => m.type.name === "link")?.attrs.href : null;
    if (!href) return;
    const last = links[links.length - 1];
    const to = pos + node.nodeSize;
    if (last && last.to === pos && last.href === href) {
      last.to = to;
      last.text += node.text;
    } else links.push({ href, text: node.text || "", from: pos, to });
  });
  return links;
}

/** Text selected in the article, or "" (also when a picture is selected). */
export function selectedText(editor: Editor): string {
  const { from, to } = editor.state.selection;
  return editor.state.doc.textBetween(from, to, " ").trim();
}

/** Links the selected words, or adds the link as a new line at the end of the article. */
export function addArticleLink(editor: Editor, href: string, text: string): "selection" | "end" {
  if (selectedText(editor)) {
    editor.chain().setLink({ href }).setTextSelection(editor.state.selection.to).run();
    return "selection";
  }
  const { doc } = editor.state;
  const last = doc.lastChild;
  const paragraph = { type: "paragraph", content: [{ type: "text", text, marks: [{ type: "link", attrs: { href } }] }] };
  const end = doc.content.size;
  // Use the empty last line instead of leaving a gap.
  const at = last?.type.name === "paragraph" && !last.content.size ? { from: end - last.nodeSize, to: end } : end;
  editor.commands.insertContentAt(at, paragraph, { updateSelection: false });
  return "end";
}

export function removeArticleLink(editor: Editor, { from, to }: ArticleLink) {
  editor.commands.command(({ tr, state }) => {
    tr.removeMark(from, to, state.schema.marks.link);
    return true;
  });
}

/** Changes the caption or alt text of the nth picture of the article. */
export function updateArticleImage(editor: Editor, index: number, attrs: { alt?: string; caption?: string }) {
  editor.commands.command(({ tr, state }) => {
    let seen = -1;
    state.doc.descendants((node, pos) => {
      if (node.type.name !== "image") return;
      seen += 1;
      if (seen === index) Object.entries(attrs).forEach(([key, value]) => tr.setNodeAttribute(pos, key, value));
    });
    return true;
  });
}
