import Image from "@tiptap/extension-image";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Trash2 } from "lucide-react";
import { resolveUploadUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

const SIZES = [
  { value: "small", label: "Small", width: "max-w-xs" },
  { value: "medium", label: "Medium", width: "max-w-lg" },
  { value: "full", label: "Full width", width: "max-w-full" },
];

/** A picture inside the editor: caption under it, size and remove buttons above it. */
function ImageView({ node, selected, updateAttributes, deleteNode }: NodeViewProps) {
  const size = SIZES.find((s) => s.value === node.attrs.size) || SIZES[2];
  return (
    <NodeViewWrapper className={cn("group relative mx-auto my-5", size.width)}>
      <div
        contentEditable={false}
        className={cn(
          "absolute left-1/2 top-2 z-10 flex -translate-x-1/2 items-center gap-0.5 whitespace-nowrap rounded-lg border bg-white p-1 shadow-md transition-opacity",
          selected ? "opacity-100" : "opacity-0 focus-within:opacity-100 group-hover:opacity-100",
        )}
      >
        {SIZES.map((s) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={s === size}
            className={cn(
              "rounded px-2 py-1 text-xs font-medium",
              s === size ? "bg-primary text-primary-foreground" : "text-slate-600 hover:bg-muted",
            )}
            onClick={() => updateAttributes({ size: s.value })}
          >
            {s.label}
          </button>
        ))}
        <button
          type="button"
          aria-label="Remove picture"
          className="rounded p-1.5 text-red-600 hover:bg-red-50"
          onClick={() => deleteNode()}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <img
        data-drag-handle
        src={resolveUploadUrl(node.attrs.src)}
        alt={node.attrs.alt || node.attrs.caption}
        className={cn("mx-auto rounded-xl", selected && "ring-2 ring-primary ring-offset-2")}
      />
      <input
        value={node.attrs.caption}
        maxLength={200}
        placeholder="Add a caption (optional)"
        aria-label="Picture caption"
        className="mt-1.5 w-full rounded border-0 bg-transparent px-2 py-1 text-center text-sm text-muted-foreground outline-none placeholder:text-slate-400 focus:bg-muted/60"
        onChange={(e) => updateAttributes({ caption: e.target.value })}
      />
      <input
        value={node.attrs.alt}
        maxLength={200}
        placeholder="Alt text missing: describe what the picture shows"
        aria-label="Picture alt text"
        className={cn(
          "w-full rounded border-0 bg-transparent px-2 py-1 text-center text-xs text-slate-500 outline-none placeholder:text-amber-700 focus:bg-muted/60",
          // A caption also counts as the description, so only a bare picture shows the reminder all the time.
          node.attrs.caption && !node.attrs.alt && !selected && "opacity-0 focus:opacity-100 group-hover:opacity-100",
        )}
        onChange={(e) => updateAttributes({ alt: e.target.value })}
      />
    </NodeViewWrapper>
  );
}

const dataAttribute = (name: string, fallback: string) => ({
  default: fallback,
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) || fallback,
  renderHTML: (attrs: Record<string, unknown>) => ({ [`data-${name}`]: attrs[name] }),
});

export const BlogImage = Image.extend({
  addAttributes() {
    return { src: { default: null }, alt: dataAttribute("alt", ""), caption: dataAttribute("caption", ""), size: dataAttribute("size", "full") };
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },
});
