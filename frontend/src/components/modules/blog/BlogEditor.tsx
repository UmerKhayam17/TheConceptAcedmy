import { useEffect, useRef, useState, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor, type UseEditorOptions } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { BLOG_IMAGE_TYPES, prepareBlogImage } from "@/lib/blogImage";
import { toLinkHref } from "@/lib/blogLinks";
import { cn } from "@/lib/utils";
import { BlogImage } from "./blogImageNode";

/** Same look as the published article (components/BlogArticle). */
const contentClass = cn(
  "min-h-[26rem] px-5 py-5 text-base leading-relaxed text-foreground/90 outline-none sm:px-8",
  "[&>*+*]:mt-4 [&_h2]:pt-2 [&_h2]:!font-display [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-primary",
  "[&_h3]:!font-display [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-primary",
  "[&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mt-1.5",
  "[&_blockquote]:border-l-4 [&_blockquote]:border-accent [&_blockquote]:pl-5 [&_blockquote]:italic",
  "[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_hr]:border-border",
  "[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-slate-400 [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
);

const imagesIn = (list?: FileList | null) => [...(list || [])].filter((f) => f.type.startsWith("image/"));

export default function BlogEditor({
  initialContent,
  images,
  onChange,
  onReady,
}: {
  initialContent?: JSONContent;
  /** Pictures added but not uploaded yet: temporary blob address → file. Uploaded when the post is saved. */
  images: Map<string, File>;
  onChange: (content: JSONContent) => void;
  /** Hands the editor to the SEO section, which edits pictures and links of the article. */
  onReady: (editor: Editor | null) => void;
}) {
  const { toast } = useToast();
  const editorRef = useRef<Editor | null>(null);

  const addImages = async (files: File[], at?: number) => {
    let position = at;
    for (const original of files) {
      try {
        const file = await prepareBlogImage(original);
        const src = URL.createObjectURL(file);
        images.set(src, file);
        const target = editorRef.current;
        if (!target) return;
        // After the cursor or the picture just added (which is selected), never replacing it.
        target
          .chain()
          .focus()
          .insertContentAt(position ?? target.state.selection.to, { type: "image", attrs: { src } })
          .run();
        position = undefined;
      } catch (e) {
        toast({ title: "Could not add the picture", description: (e as Error).message, variant: "destructive" });
      }
    }
  };

  // Built once: new objects here would make the library re-apply every setting after each keystroke.
  const [options] = useState<UseEditorOptions>(() => ({
    // Create it after mounting: an editor made during a slow first render is destroyed before it is shown.
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        strike: false,
        link: { openOnClick: false, defaultProtocol: "https" },
      }),
      BlogImage,
      Placeholder.configure({ placeholder: "Start writing your article…" }),
    ],
    content: initialContent?.content?.length ? initialContent : undefined,
    editorProps: {
      attributes: { class: contentClass, "aria-label": "Article", role: "textbox", "aria-multiline": "true" },
      // A picture copied from another website or Word points to an address we do not control.
      transformPastedHTML: (html) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        let dropped = false;
        doc.querySelectorAll("img").forEach((img) => {
          const src = img.getAttribute("src") || "";
          if (images.has(src) || src.startsWith("/uploads/blog/")) return;
          img.remove();
          dropped = true;
        });
        if (dropped) {
          toast({
            title: "The text was pasted without its pictures",
            description: "Add them with the Picture button, or copy and paste each picture on its own.",
          });
        }
        return doc.body.innerHTML;
      },
      handlePaste: (_view, event) => {
        const files = imagesIn(event.clipboardData?.files);
        // Word also sends a picture of the copied text; keep the text in that case.
        if (!files.length || event.clipboardData?.getData("text/plain").trim()) return false;
        void addImages(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = imagesIn(event.dataTransfer?.files);
        if (moved || !files.length) return false;
        event.preventDefault();
        void addImages(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos);
        return true;
      },
    },
  }));
  const editor = useEditor({ ...options, onUpdate: ({ editor: e }) => onChange(e.getJSON()) });
  editorRef.current = editor;
  useEffect(() => onReady(editor), [editor, onReady]);

  if (!editor) return null;
  return (
    <div className="rounded-xl border bg-white focus-within:border-primary/50">
      <Toolbar editor={editor} onPickImages={(files) => void addImages(files)} />
      <EditorContent editor={editor} />
      <WordCount editor={editor} />
    </div>
  );
}

function WordCount({ editor }: { editor: Editor }) {
  const words = useEditorState({
    editor,
    selector: ({ editor: e }) => e.getText().split(/\s+/).filter(Boolean).length,
  });
  return (
    <p className="border-t px-4 py-2 text-right text-xs tabular-nums text-muted-foreground">
      {words} {words === 1 ? "word" : "words"}
    </p>
  );
}

function Toolbar({ editor, onPickImages }: { editor: Editor; onPickImages: (files: File[]) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: e.isActive("heading", { level: 2 }) ? "2" : e.isActive("heading", { level: 3 }) ? "3" : "0",
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();
  const divider = <span className="mx-1 h-6 w-px shrink-0 bg-border" />;

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="sticky top-0 z-20 flex sm:top-[var(--blog-bar)] flex-wrap items-center gap-0.5 rounded-t-xl border-b bg-slate-50 px-2 py-1.5"
    >
      <ToolButton label="Undo" disabled={!s.undo} onClick={() => run().undo().run()}>
        <Undo2 />
      </ToolButton>
      <ToolButton label="Redo" disabled={!s.redo} onClick={() => run().redo().run()}>
        <Redo2 />
      </ToolButton>
      {divider}
      <select
        aria-label="Text style"
        className="h-8 rounded-md border-0 bg-transparent px-2 text-sm font-medium hover:bg-slate-200"
        value={s.block}
        onChange={(e) => {
          if (e.target.value === "0") run().setParagraph().run();
          else run().setHeading({ level: e.target.value === "2" ? 2 : 3 }).run();
        }}
      >
        <option value="0">Normal text</option>
        <option value="2">Heading</option>
        <option value="3">Small heading</option>
      </select>
      {divider}
      <ToolButton label="Bold" active={s.bold} onClick={() => run().toggleBold().run()}>
        <Bold />
      </ToolButton>
      <ToolButton label="Italic" active={s.italic} onClick={() => run().toggleItalic().run()}>
        <Italic />
      </ToolButton>
      <ToolButton label="Underline" active={s.underline} onClick={() => run().toggleUnderline().run()}>
        <UnderlineIcon />
      </ToolButton>
      <LinkButton editor={editor} />
      {divider}
      <ToolButton label="Bullet list" active={s.bullet} onClick={() => run().toggleBulletList().run()}>
        <List />
      </ToolButton>
      <ToolButton label="Numbered list" active={s.ordered} onClick={() => run().toggleOrderedList().run()}>
        <ListOrdered />
      </ToolButton>
      <ToolButton label="Quote" active={s.quote} onClick={() => run().toggleBlockquote().run()}>
        <Quote />
      </ToolButton>
      <ToolButton label="Divider line" onClick={() => run().setHorizontalRule().run()}>
        <Minus />
      </ToolButton>
      {divider}
      <button
        type="button"
        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-primary hover:bg-slate-200"
        onClick={() => fileRef.current?.click()}
      >
        <ImagePlus className="h-4 w-4" /> Picture
      </button>
      <input
        ref={fileRef}
        type="file"
        multiple
        hidden
        id="blog-article-pictures"
        data-testid="article-pictures"
        accept={BLOG_IMAGE_TYPES.join(",")}
        onChange={(e) => {
          onPickImages([...(e.target.files || [])]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function ToolButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the text selection while clicking.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate-700 hover:bg-slate-200 disabled:opacity-35 [&>svg]:h-4 [&>svg]:w-4",
        active && "bg-primary text-primary-foreground hover:bg-primary",
      )}
    >
      {children}
    </button>
  );
}

function LinkButton({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const active = useEditorState({ editor, selector: ({ editor: e }) => e.isActive("link") });
  const href = toLinkHref(value);

  const apply = () => {
    if (!href) return;
    const chain = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !active) {
      chain.insertContent({ type: "text", text: value.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    } else {
      chain.setLink({ href }).run();
    }
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setValue(editor.getAttributes("link").href || "");
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Link"
          aria-label="Link"
          className={cn(
            "grid h-8 w-8 shrink-0 place-items-center rounded-md text-slate-700 hover:bg-slate-200",
            active && "bg-primary text-primary-foreground hover:bg-primary",
          )}
        >
          <Link2 className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-2 p-3" onCloseAutoFocus={(e) => e.preventDefault()}>
        <Input
          autoFocus
          aria-label="Link address"
          placeholder="https://example.com or /admissions"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            apply();
          }}
        />
        {value.trim() && !href ? <p className="text-xs text-destructive">Enter a web address or an email.</p> : null}
        <div className="flex justify-end gap-2">
          {active ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                setOpen(false);
              }}
            >
              Remove link
            </Button>
          ) : null}
          <Button size="sm" disabled={!href} onClick={apply}>
            Add link
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
