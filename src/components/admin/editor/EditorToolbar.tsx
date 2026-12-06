'use client';

import { type Editor } from '@tiptap/react';
import {
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Code,
  Code2,
  Quote,
  Link as LinkIcon,
  ImageIcon,
  Minus,
  Undo,
  Redo,
  Highlighter,
  AlignLeft,
  Table as TableIcon,
  GitFork,
  Sigma,
  Info,
  Trash2,
  BookOpen,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import katex from 'katex';

interface EditorToolbarProps {
  editor: Editor | null;
  onInsertImage?: () => void;
  onOpenCheatsheet?: () => void;
}

function Divider() {
  return <div className="w-px h-5 bg-border mx-0.5 shrink-0" />;
}

function IconButton({
  onClick,
  isActive,
  disabled = false,
  children,
  title,
}: {
  onClick: () => void;
  isActive?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      // Only formatting toggles (callers that pass isActive) expose a pressed state
      aria-pressed={isActive === undefined ? undefined : isActive}
      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
        isActive ? 'bg-primary/15 text-primary font-bold' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
      } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
    >
      {children}
    </button>
  );
}

export function EditorToolbar({ editor, onInsertImage, onOpenCheatsheet }: EditorToolbarProps) {
  const [panel, setPanel] = useState<'link' | 'math' | null>(null);
  const [value, setValue] = useState('');

  const setLink = () => {
    if (!editor) return;
    const href = value.trim();
    if (href) {
      const chain = editor.chain().focus().extendMarkRange('link');
      if (!chain.setLink({ href }).run()) return;
    } else {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    }
    setPanel(null);
  };
  const insertMermaid = useCallback(() => {
    if (!editor) return;
    const template = `graph TD\n    A[Bắt đầu] --> B{Điều kiện}\n    B -->|Đúng| C[Xử lý]\n    B -->|Sai| D[Kết thúc]\n    C --> D`;
    editor.chain().focus().toggleCodeBlock({ language: 'mermaid' }).insertContent(template).run();
  }, [editor]);

  const insertMath = () => {
    if (!editor || !value.trim()) return;
    editor.chain().focus().insertContent({ type: 'blockMath', attrs: { latex: value.trim() } }).run();
    setPanel(null);
  };
  const insertTable = useCallback(() => {
    if (!editor) return;
    (editor.chain().focus() as any).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  }, [editor]);

  if (!editor) return null;

  const isTableActive = editor.isActive('table');

  return (
    <div className="flex flex-wrap items-center gap-0.5 p-2 border-b border-border bg-muted/30">
      {/* Undo / Redo */}
      <IconButton
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
        title="Hoàn tác (Ctrl+Z)"
      >
        <Undo className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
        title="Làm lại (Ctrl+Shift+Z)"
      >
        <Redo className="w-4 h-4" />
      </IconButton>

      <Divider />

      {/* Headings */}
      <IconButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        isActive={editor.isActive('heading', { level: 1 })}
        title="Tiêu đề 1"
      >
        <Heading1 className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        isActive={editor.isActive('heading', { level: 2 })}
        title="Tiêu đề 2"
      >
        <Heading2 className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        isActive={editor.isActive('heading', { level: 3 })}
        title="Tiêu đề 3"
      >
        <Heading3 className="w-4 h-4" />
      </IconButton>

      <Divider />

      {/* Text formatting */}
      <IconButton
        onClick={() => editor.chain().focus().toggleBold().run()}
        disabled={!editor.can().toggleBold()}
        isActive={editor.isActive('bold')}
        title="In đậm (Ctrl+B)"
      >
        <Bold className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={() => editor.chain().focus().toggleItalic().run()}
        disabled={!editor.can().toggleItalic()}
        isActive={editor.isActive('italic')}
        title="In nghiêng (Ctrl+I)"
      >
        <Italic className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={() => editor.chain().focus().toggleStrike().run()}
        disabled={!editor.can().toggleStrike()}
        isActive={editor.isActive('strike')}
        title="Gạch ngang chữ"
      >
        <Strikethrough className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={() => editor.chain().focus().toggleHighlight().run()}
        isActive={editor.isActive('highlight')}
        title="Tô sáng"
      >
        <Highlighter className="w-4 h-4" />
      </IconButton>

      <Divider />

      {/* Lists */}
      <IconButton
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        isActive={editor.isActive('bulletList')}
        title="Danh sách gạch đầu dòng"
      >
        <List className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        isActive={editor.isActive('orderedList')}
        title="Danh sách đánh số"
      >
        <ListOrdered className="w-4 h-4" />
      </IconButton>

      <Divider />

      {/* Code, Mermaid, Math, Callout */}
      <IconButton
        onClick={() => editor.chain().focus().toggleCode().run()}
        disabled={!editor.can().toggleCode()}
        isActive={editor.isActive('code')}
        title="Mã nội dòng"
      >
        <Code className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        isActive={editor.isActive('codeBlock') && !editor.isActive('codeBlock', { language: 'mermaid' })}
        title="Khối mã nguồn"
      >
        <Code2 className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={insertMermaid}
        isActive={editor.isActive('codeBlock', { language: 'mermaid' })}
        title="Sơ đồ Mermaid (Flowchart, Sequence...)"
      >
        <GitFork className="w-4 h-4 text-cyan-500" />
      </IconButton>
      <Popover open={panel === 'math'} onOpenChange={open => {
        setPanel(open ? 'math' : null);
        if (open) setValue('E = mc^2');
      }}>
        <PopoverTrigger asChild>
          <button type="button" aria-label="Công thức LaTeX" title="Công thức LaTeX" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted">
            <Sigma className="size-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="z-[100] space-y-3">
          <input aria-label="Công thức LaTeX" value={value} onChange={event => setValue(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); insertMath(); } }}
            className="w-full rounded-md border bg-card px-2 py-1.5 text-sm" />
          {value.trim() && <div className="overflow-x-auto" dangerouslySetInnerHTML={{ __html: katex.renderToString(value, { throwOnError: false, trust: false }) }} />}
          <button type="button" onClick={insertMath} className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
            Chèn công thức
          </button>
        </PopoverContent>
      </Popover>
      <IconButton
        onClick={() => (editor.chain().focus() as any).toggleCallout({ type: 'note' }).run()}
        isActive={editor.isActive('callout')}
        title="Hộp ghi chú (Callout)"
      >
        <Info className="w-4 h-4 text-blue-500" />
      </IconButton>

      <Divider />

      {/* Table & controls */}
      <IconButton
        onClick={insertTable}
        isActive={isTableActive}
        title="Chèn bảng dữ liệu (3x3)"
      >
        <TableIcon className="w-4 h-4 text-emerald-500" />
      </IconButton>

      {isTableActive && (
        <div className="flex items-center gap-1 bg-emerald-500/10 px-1.5 py-0.5 rounded-lg border border-emerald-500/20 text-xs">
          <button
            type="button"
            onClick={() => (editor.chain().focus() as any).addRowAfter().run()}
            className="px-1.5 py-0.5 rounded hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-medium"
            title="Thêm hàng dưới"
          >
            +Hàng
          </button>
          <button
            type="button"
            onClick={() => (editor.chain().focus() as any).addColumnAfter().run()}
            className="px-1.5 py-0.5 rounded hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-medium"
            title="Thêm cột phải"
          >
            +Cột
          </button>
          <button
            type="button"
            onClick={() => (editor.chain().focus() as any).deleteRow().run()}
            className="px-1.5 py-0.5 rounded hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
            title="Xóa hàng"
          >
            -Hàng
          </button>
          <button
            type="button"
            onClick={() => (editor.chain().focus() as any).deleteColumn().run()}
            className="px-1.5 py-0.5 rounded hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
            title="Xóa cột"
          >
            -Cột
          </button>
          <button
            type="button"
            onClick={() => (editor.chain().focus() as any).deleteTable().run()}
            className="p-1 rounded hover:bg-rose-500/20 text-rose-600"
            title="Xóa bảng"
            aria-label="Xóa bảng"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <IconButton
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        isActive={editor.isActive('blockquote')}
        title="Trích dẫn"
      >
        <Quote className="w-4 h-4" />
      </IconButton>
      <IconButton
        onClick={() => editor.chain().focus().setParagraph().run()}
        isActive={editor.isActive('paragraph')}
        title="Đoạn văn"
      >
        <AlignLeft className="w-4 h-4" />
      </IconButton>

      <Divider />

      {/* Links & Media */}
      <Popover open={panel === 'link'} onOpenChange={open => {
        setPanel(open ? 'link' : null);
        if (open) setValue(editor.getAttributes('link').href ?? '');
      }}>
        <PopoverTrigger asChild>
          <button type="button" aria-label="URL liên kết" title="URL liên kết" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted">
            <LinkIcon className="size-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="z-[100] space-y-3">
          <input aria-label="URL liên kết" value={value} onChange={event => setValue(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); setLink(); } }}
            className="w-full rounded-md border bg-card px-2 py-1.5 text-sm" />
          <button type="button" onClick={setLink} className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
            {value.trim() ? 'Lưu liên kết' : 'Gỡ liên kết'}
          </button>
        </PopoverContent>
      </Popover>
      <IconButton onClick={() => onInsertImage?.()} title="Chèn ảnh (Tải lên hoặc Thư viện)">
        <ImageIcon className="w-4 h-4" />
      </IconButton>

      <Divider />

      {/* Horizontal rule */}
      <IconButton onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Đường kẻ ngang">
        <Minus className="w-4 h-4" />
      </IconButton>

      {onOpenCheatsheet && (
        <button
          type="button"
          onClick={onOpenCheatsheet}
          title="Hướng dẫn & luật viết nhanh Markdown"
          className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 border border-primary/20 transition-colors cursor-pointer shrink-0"
        >
          <BookOpen className="w-3.5 h-3.5" />
          Markdown
        </button>
      )}
    </div>
  );
}
