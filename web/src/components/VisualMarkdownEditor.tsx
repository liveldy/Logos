import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { TextStyle, Color, FontSize, BackgroundColor } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TextAlign from '@tiptap/extension-text-align';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { InlineMath, BlockMath } from '@tiptap/extension-mathematics';
import katex from 'katex';
import { resolveArtifactUrl } from '../api';
import { translateText, useI18n } from '../i18n';
import { CustomSelect } from './CustomSelect';
import { dispatchOpenFilePreview, isPreviewableFileHref } from './FilePreviewModal';
import { VaultLinkInput } from './VaultLinkInput';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  CheckSquare,
  ChevronDown,
  Code,
  Eraser,
  Highlighter,
  Image as ImageIcon,
  Indent,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Outdent,
  Paintbrush,
  Plus,
  Quote,
  Redo2,
  Sigma,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
import { useDialog } from './DialogContext';

export interface VisualMarkdownEditorHandle {
  selectAll: () => void;
  replaceRange: (from: number, to: number, markdownText: string) => void;
  replaceAllWithHistory: (markdownText: string) => void;
  undo: () => boolean;
  redo: () => boolean;
  getSelectionInfo?: () => { selectedText: string; from: number; to: number };
}

interface VisualMarkdownEditorProps {
  docId?: string;
  value: string;
  onChange: (nextMd: string) => void;
  onSaveShortcut?: () => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement>;
  onScrollChange?: () => void;
  onReady?: () => void;
  onTouchStartSurface?: (e: React.TouchEvent) => void;
  onContextMenuRequest?: (e: React.MouseEvent, selectedText: string, range?: { from: number; to: number }) => void;
}

function extractVisualSelectionText(
  doc: { textBetween: (from: number, to: number, blockSeparator?: string | null, leafText?: ((leaf: any) => string)) => string },
  from: number,
  to: number,
): string {
  if (to <= from) return '';
  return doc.textBetween(from, to, '\n', (leaf: any) => {
    const name = leaf?.type?.name;
    if (name === 'inlineMath') {
      const tex = String(leaf.attrs?.latex || '');
      return tex ? `$${tex}$` : '';
    }
    if (name === 'blockMath') {
      const tex = String(leaf.attrs?.latex || '');
      return tex ? `$$\n${tex}\n$$` : '';
    }
    if (name === 'hardBreak') {
      return '\n';
    }
    if (name === 'image') {
      return String(leaf.attrs?.alt || leaf.attrs?.src || '');
    }
    return leaf.textContent || '';
  });
}

function isPointNearDomSelection(clientX: number, clientY: number, pad = 16): boolean {
  const domSel = window.getSelection();
  if (!domSel || domSel.rangeCount === 0 || domSel.isCollapsed) return false;
  const range = domSel.getRangeAt(0);
  const rects = Array.from(range.getClientRects());
  for (const r of rects) {
    if (
      r.width > 0 &&
      r.height > 0 &&
      clientX >= r.left - pad &&
      clientX <= r.right + pad &&
      clientY >= r.top - pad &&
      clientY <= r.bottom + pad
    ) {
      return true;
    }
  }
  const b = range.getBoundingClientRect();
  return (
    b.width > 0 &&
    b.height > 0 &&
    clientX >= b.left - pad &&
    clientX <= b.right + pad &&
    clientY >= b.top - pad &&
    clientY <= b.bottom + pad
  );
}

function getTextColors() {
  return [
    { label: translateText('默认', 'Default'), value: '' },
    { label: translateText('冰川钴蓝', 'Glacier Cobalt'), value: '#2563eb' },
    { label: translateText('天青蓝', 'Cerulean Blue'), value: '#0ea5e9' },
    { label: translateText('深海靛蓝', 'Deep Indigo'), value: '#4f46e5' },
    { label: translateText('翡翠绿', 'Emerald Green'), value: '#059669' },
    { label: translateText('紫罗兰', 'Violet'), value: '#7c3aed' },
    { label: translateText('玫红', 'Rose'), value: '#e11d48' },
    { label: translateText('冷岩灰', 'Slate Gray'), value: '#64748b' },
  ];
}

function getHighlightColors() {
  return [
    { label: translateText('清除', 'Clear'), value: '' },
    { label: translateText('天青高亮', 'Cerulean'), value: 'rgba(56, 189, 248, 0.28)' },
    { label: translateText('钴蓝薄雾', 'Cobalt Mist'), value: 'rgba(37, 99, 235, 0.22)' },
    { label: translateText('翡翠薄荷', 'Mint'), value: 'rgba(16, 185, 129, 0.24)' },
    { label: translateText('靛紫微光', 'Indigo Glow'), value: 'rgba(124, 58, 237, 0.22)' },
    { label: translateText('樱粉标注', 'Sakura Pink'), value: 'rgba(244, 63, 94, 0.22)' },
  ];
}

const FONT_SIZES = ['默认', '12px', '13px', '14px', '15px', '16px', '18px', '20px', '24px', '28px'];

function parseInlineSpanAttrs(styleStr: string) {
  const attrs: Record<string, string> = {};
  for (const part of styleStr.split(';')) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const key = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    if (!val) continue;
    if (key === 'color') attrs.color = val;
    if (key === 'font-size') attrs.fontSize = val;
    if (key === 'background-color') attrs.backgroundColor = val;
  }
  return attrs;
}

const VisualTextStyle = TextStyle.extend({
  renderMarkdown(node, helpers) {
    const a = (node.attrs || {}) as Record<string, any>;
    const parts: string[] = [];
    if (a.color) parts.push(`color: ${a.color}`);
    if (a.fontSize) parts.push(`font-size: ${a.fontSize}`);
    if (a.backgroundColor) parts.push(`background-color: ${a.backgroundColor}`);
    const inner = helpers.renderChildren(node);
    return parts.length > 0 ? `<span style="${parts.join('; ')}">${inner}</span>` : inner;
  },
  parseMarkdown(token: any, helpers: any) {
    return helpers.applyMark('textStyle', helpers.parseInline(token.tokens || []), token.attrs || {});
  },
  markdownTokenizer: {
    name: 'textStyle',
    level: 'inline' as const,
    start(src: string) {
      return src.toLowerCase().indexOf('<span ');
    },
    tokenize(src: string, _tokens: any, lexer: any) {
      const m = /^<span\s+style="([^"]+)"\s*>([\s\S]+?)<\/span>/i.exec(src);
      if (!m) return undefined;
      return {
        type: 'textStyle',
        raw: m[0],
        attrs: parseInlineSpanAttrs(m[1]),
        tokens: lexer.inlineTokens(m[2]),
      };
    },
  },
});

const VisualHighlight = Highlight.extend({
  renderMarkdown(node, helpers) {
    const color = (node.attrs as Record<string, any> | undefined)?.color;
    const inner = helpers.renderChildren(node);
    if (color && typeof color === 'string') {
      return `<mark style="background-color: ${color}">${inner}</mark>`;
    }
    return `==${inner}==`;
  },
  parseMarkdown(token: any, helpers: any) {
    return helpers.applyMark('highlight', helpers.parseInline(token.tokens || []), token.attrs || {});
  },
  markdownTokenizer: {
    name: 'highlight',
    level: 'inline' as const,
    start(src: string) {
      const idxMark = src.toLowerCase().indexOf('<mark');
      const idxEq = src.indexOf('==');
      if (idxMark === -1) return idxEq;
      if (idxEq === -1) return idxMark;
      return Math.min(idxMark, idxEq);
    },
    tokenize(src: string, _tokens: any, lexer: any) {
      const htmlMatch = /^<mark(?:\s+style="([^"]*)")?\s*>([\s\S]+?)<\/mark>/i.exec(src);
      if (htmlMatch) {
        const parsed = parseInlineSpanAttrs(htmlMatch[1] || '');
        const attrs = parsed.backgroundColor ? { color: parsed.backgroundColor } : {};
        return {
          type: 'highlight',
          raw: htmlMatch[0],
          attrs,
          tokens: lexer.inlineTokens(htmlMatch[2]),
        };
      }
      const eqMatch = /^==(?!\s)([^=]*?[^=\s])==/.exec(src);
      if (eqMatch) {
        return {
          type: 'highlight',
          raw: eqMatch[0],
          attrs: {},
          tokens: lexer.inlineTokens(eqMatch[1]),
        };
      }
      return undefined;
    },
  },
});

const VisualSubscript = Subscript.extend({
  renderMarkdown(node, helpers) {
    return `<sub>${helpers.renderChildren(node)}</sub>`;
  },
  parseMarkdown(token: any, helpers: any) {
    return helpers.applyMark('subscript', helpers.parseInline(token.tokens || []));
  },
  markdownTokenizer: {
    name: 'subscript',
    level: 'inline' as const,
    start(src: string) {
      return src.toLowerCase().indexOf('<sub>');
    },
    tokenize(src: string, _tokens: any, lexer: any) {
      const m = /^<sub>([\s\S]+?)<\/sub>/i.exec(src);
      if (!m) return undefined;
      return { type: 'subscript', raw: m[0], tokens: lexer.inlineTokens(m[1]) };
    },
  },
});

const VisualSuperscript = Superscript.extend({
  renderMarkdown(node, helpers) {
    return `<sup>${helpers.renderChildren(node)}</sup>`;
  },
  parseMarkdown(token: any, helpers: any) {
    return helpers.applyMark('superscript', helpers.parseInline(token.tokens || []));
  },
  markdownTokenizer: {
    name: 'superscript',
    level: 'inline' as const,
    start(src: string) {
      return src.toLowerCase().indexOf('<sup>');
    },
    tokenize(src: string, _tokens: any, lexer: any) {
      const m = /^<sup>([\s\S]+?)<\/sup>/i.exec(src);
      if (!m) return undefined;
      return { type: 'superscript', raw: m[0], tokens: lexer.inlineTokens(m[1]) };
    },
  },
});

type SavedFormatBrush = {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  underline: boolean;
  subscript: boolean;
  superscript: boolean;
  color: string;
  fontSize: string;
  highlightColor: string;
};

export const VisualMarkdownEditor = React.forwardRef<VisualMarkdownEditorHandle, VisualMarkdownEditorProps>(({
  docId,
  value,
  onChange,
  onSaveShortcut,
  scrollContainerRef,
  onScrollChange,
  onReady,
  onTouchStartSurface,
  onContextMenuRequest,
}, ref) => {
  const dialog = useDialog();
  const { tx } = useI18n();
  const lastEmittedMdRef = useRef<string>(value);
  const lastDocIdRef = useRef<string | undefined>(docId);
  const [, setTick] = useState(0);
  const tickRafRef = useRef<number | null>(null);
  const pointerDraggingRef = useRef<boolean>(false);
  const scheduleToolbarTick = useCallback(() => {
    if (tickRafRef.current !== null) return;
    tickRafRef.current = requestAnimationFrame(() => {
      tickRafRef.current = null;
      setTick((t) => t + 1);
    });
  }, []);

  const [openMenu, setOpenMenu] = useState<'insert' | 'color' | 'highlight' | 'align' | 'table' | null>(null);
  const [mathPrompt, setMathPrompt] = useState<{
    mode: 'inline' | 'block';
    latex: string;
    pos?: number;
  } | null>(null);
  const [linkPrompt, setLinkPrompt] = useState<{ href: string } | null>(null);
  const [imagePrompt, setImagePrompt] = useState<{ src: string; alt: string } | null>(null);
  const [formatBrush, setFormatBrush] = useState<SavedFormatBrush | null>(null);

  const toolbarRef = useRef<HTMLDivElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const formatBrushRef = useRef<SavedFormatBrush | null>(null);
  formatBrushRef.current = formatBrush;

  const openMathEditor = useCallback((mode: 'inline' | 'block', latex = '', pos?: number) => {
    setOpenMenu(null);
    setLinkPrompt(null);
    setImagePrompt(null);
    setMathPrompt({ mode, latex, pos });
  }, []);

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        link: {
          openOnClick: false,
          HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
        },
      }),
      Markdown.configure({
        indentation: { style: 'space', size: 2 },
      }),
      VisualTextStyle,
      Color,
      FontSize,
      BackgroundColor,
      VisualHighlight.configure({ multicolor: true }),
      VisualSubscript,
      VisualSuperscript,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({
        table: { resizable: true },
      }),
      Image.configure({ inline: false, allowBase64: true }),
      InlineMath.configure({
        katexOptions: { throwOnError: false },
        onClick: (node, pos) => {
          openMathEditor('inline', String(node.attrs?.latex || ''), pos);
        },
      }),
      BlockMath.configure({
        katexOptions: { throwOnError: false, displayMode: true },
        onClick: (node, pos) => {
          openMathEditor('block', String(node.attrs?.latex || ''), pos);
        },
      }),
    ],
    [openMathEditor],
  );

  const editor = useEditor({
    extensions,
    content: value || '',
    contentType: 'markdown',
    editorProps: {
      attributes: {
        class: 'visual-prosemirror md-body',
        spellcheck: 'false',
      },
      handleDOMEvents: {
        mousedown: (view, event) => {
          if (event.button === 0) {
            pointerDraggingRef.current = true;
          } else if (event.button === 2 && !view.state.selection.empty) {
            // Preserve active selection on right-click so Chromium contenteditable doesn't collapse it before contextmenu fires
            if (isPointNearDomSelection(event.clientX, event.clientY)) {
              event.preventDefault();
              return true;
            }
          }
          return false;
        },
        mouseup: () => {
          pointerDraggingRef.current = false;
          scheduleToolbarTick();
          const brush = formatBrushRef.current;
          if (!brush || !editor) return false;
          setTimeout(() => {
            const chain = editor.chain().focus();
            if (brush.bold) chain.setBold();
            else chain.unsetBold();
            if (brush.italic) chain.setItalic();
            else chain.unsetItalic();
            if (brush.strike) chain.setStrike();
            else chain.unsetStrike();
            if (brush.underline) chain.setUnderline();
            else chain.unsetUnderline();
            if (brush.subscript) chain.setSubscript();
            else chain.unsetSubscript();
            if (brush.superscript) chain.setSuperscript();
            else chain.unsetSuperscript();
            if (brush.color) chain.setColor(brush.color);
            else chain.unsetColor();
            if (brush.fontSize) chain.setFontSize(brush.fontSize);
            else chain.unsetFontSize();
            if (brush.highlightColor) chain.setHighlight({ color: brush.highlightColor });
            else chain.unsetHighlight();
            chain.run();
            setFormatBrush(null);
          }, 0);
          return false;
        },
      },
    },
    onUpdate: ({ editor: ed }) => {
      const md = ed.getMarkdown();
      lastEmittedMdRef.current = md;
      onChange(md);
      scheduleToolbarTick();
    },
    onSelectionUpdate: () => {
      if (!pointerDraggingRef.current) {
        scheduleToolbarTick();
      }
    },
  });

  useEffect(() => {
    const onWinUp = () => {
      if (pointerDraggingRef.current) {
        pointerDraggingRef.current = false;
        scheduleToolbarTick();
      }
    };
    window.addEventListener('mouseup', onWinUp);
    return () => {
      window.removeEventListener('mouseup', onWinUp);
      if (tickRafRef.current !== null) {
        cancelAnimationFrame(tickRafRef.current);
        tickRafRef.current = null;
      }
    };
  }, [scheduleToolbarTick]);

  useImperativeHandle(
    ref,
    () => ({
      selectAll: () => {
        if (!editor) return;
        editor.chain().focus().selectAll().run();
      },
      replaceRange: (from: number, to: number, markdownText: string) => {
        if (!editor) return;
        const maxPos = editor.state.doc.content.size;
        const safeFrom = Math.max(0, Math.min(from, maxPos));
        const safeTo = Math.max(safeFrom, Math.min(to, maxPos));
        editor
          .chain()
          .focus()
          .insertContentAt({ from: safeFrom, to: safeTo }, markdownText, { contentType: 'markdown' })
          .run();
      },
      replaceAllWithHistory: (markdownText: string) => {
        if (!editor) return;
        const maxPos = editor.state.doc.content.size;
        editor
          .chain()
          .focus()
          .insertContentAt({ from: 0, to: maxPos }, markdownText || '', { contentType: 'markdown' })
          .run();
      },
      undo: () => {
        if (!editor) return false;
        return editor.chain().focus().undo().run();
      },
      redo: () => {
        if (!editor) return false;
        return editor.chain().focus().redo().run();
      },
      getSelectionInfo: () => {
        if (!editor) return { selectedText: '', from: 0, to: 0 };
        const { from, to } = editor.state.selection;
        let selectedText = from < to ? extractVisualSelectionText(editor.state.doc, from, to) : '';
        if (!selectedText) selectedText = window.getSelection()?.toString() || '';
        return { selectedText, from, to };
      },
    }),
    [editor],
  );

  // Synchronize external markdown updates (document switch, split/code edit, AI updates)
  useEffect(() => {
    if (!editor) return;
    const docChanged = lastDocIdRef.current !== docId;
    if (docChanged) {
      lastDocIdRef.current = docId;
      lastEmittedMdRef.current = value;
      editor.commands.setContent(value || '', { contentType: 'markdown', emitUpdate: false });
      const raf = requestAnimationFrame(() => onReady?.());
      return () => cancelAnimationFrame(raf);
    }
    if (value !== lastEmittedMdRef.current) {
      lastEmittedMdRef.current = value;
      editor.commands.setContent(value || '', { contentType: 'markdown', emitUpdate: false });
    }
  }, [editor, docId, value, onReady]);

  // Notify parent when TipTap mounts so initial scroll position can restore reliably
  useEffect(() => {
    if (!editor || !onReady) return;
    const raf = requestAnimationFrame(() => onReady());
    return () => cancelAnimationFrame(raf);
  }, [editor, onReady]);

  // Close open ribbon dropdowns when clicking outside toolbar
  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onDocDown);
    return () => window.removeEventListener('mousedown', onDocDown);
  }, []);

  const katexPreviewHtml = useMemo(() => {
    if (!mathPrompt) return '';
    try {
      return katex.renderToString(mathPrompt.latex || ' ', {
        throwOnError: false,
        displayMode: mathPrompt.mode === 'block',
      });
    } catch {
      return mathPrompt.latex;
    }
  }, [mathPrompt]);

  if (!editor) {
    return <div className="visual-editor-loading">{tx('正在初始化可视化编辑器...', 'Initializing visual editor...')}</div>;
  }

  const currentBlockValue = (() => {
    for (let lvl = 1; lvl <= 6; lvl++) {
      if (editor.isActive('heading', { level: lvl })) return `h${lvl}`;
    }
    return 'p';
  })();

  const currentTextStyle = editor.getAttributes('textStyle') as { color?: string; fontSize?: string };
  const currentFontSize = currentTextStyle?.fontSize || '默认';
  const currentTextColor = currentTextStyle?.color || '';
  const currentHighlightColor = (editor.getAttributes('highlight') as { color?: string })?.color || '';
  const inTable = editor.isActive('table');

  const currentAlign = (() => {
    if (editor.isActive({ textAlign: 'center' })) return 'center';
    if (editor.isActive({ textAlign: 'right' })) return 'right';
    if (editor.isActive({ textAlign: 'justify' })) return 'justify';
    return 'left';
  })();

  const handleToggleBrush = () => {
    if (formatBrush) {
      setFormatBrush(null);
      return;
    }
    setFormatBrush({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      strike: editor.isActive('strike'),
      underline: editor.isActive('underline'),
      subscript: editor.isActive('subscript'),
      superscript: editor.isActive('superscript'),
      color: currentTextColor,
      fontSize: currentTextStyle?.fontSize || '',
      highlightColor: currentHighlightColor,
    });
    dialog.toast(tx('格式刷已取样，请拖选目标文字即可应用格式', 'Format painter sampled — select target text to apply'), 'info');
  };

  const handleClearFormatting = () => {
    editor.chain().focus().unsetAllMarks().clearNodes().setTextAlign('left').run();
  };

  const handleBlockChange = (val: string) => {
    if (val === 'p') {
      editor.chain().focus().setParagraph().run();
      return;
    }
    const lvl = Number(val.replace('h', '')) as 1 | 2 | 3 | 4 | 5 | 6;
    if (lvl >= 1 && lvl <= 6) {
      editor.chain().focus().toggleHeading({ level: lvl }).run();
    }
  };

  const handleFontSizeChange = (val: string) => {
    if (val === '默认') {
      editor.chain().focus().unsetFontSize().run();
    } else {
      editor.chain().focus().setFontSize(val).run();
    }
  };

  const applyMathPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mathPrompt) return;
    const tex = mathPrompt.latex.trim();
    if (!tex) {
      setMathPrompt(null);
      return;
    }
    if (typeof mathPrompt.pos === 'number') {
      if (mathPrompt.mode === 'block') {
        editor.chain().focus().updateBlockMath({ latex: tex, pos: mathPrompt.pos }).run();
      } else {
        editor.chain().focus().updateInlineMath({ latex: tex, pos: mathPrompt.pos }).run();
      }
    } else if (mathPrompt.mode === 'block') {
      editor.chain().focus().insertBlockMath({ latex: tex }).run();
    } else {
      editor.chain().focus().insertInlineMath({ latex: tex }).run();
    }
    setMathPrompt(null);
  };

  const deleteMathNode = () => {
    if (!mathPrompt || typeof mathPrompt.pos !== 'number') return;
    if (mathPrompt.mode === 'block') {
      editor.chain().focus().deleteBlockMath({ pos: mathPrompt.pos }).run();
    } else {
      editor.chain().focus().deleteInlineMath({ pos: mathPrompt.pos }).run();
    }
    setMathPrompt(null);
  };

  const applyLinkPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkPrompt) return;
    const url = linkPrompt.href.trim();
    if (!url) {
      editor.chain().focus().unsetLink().run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    }
    setLinkPrompt(null);
  };

  const applyImagePrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!imagePrompt) return;
    const src = imagePrompt.src.trim();
    if (src) {
      editor.chain().focus().setImage({ src, alt: imagePrompt.alt.trim() || undefined }).run();
    }
    setImagePrompt(null);
  };

  const handleUploadImage = async (file: File) => {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || '');
          if (file.size <= 450 * 1024 || file.type === 'image/svg+xml') {
            resolve(raw);
            return;
          }
          const img = new window.Image();
          img.onload = () => {
            const maxDim = 1600;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(raw);
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/webp', 0.88));
          };
          img.onerror = () => resolve(raw);
          img.src = raw;
        };
        reader.onerror = () => reject(new Error(tx('读取图片文件失败', 'Failed to read image file')));
        reader.readAsDataURL(file);
      });
      if (dataUrl) {
        editor.chain().focus().setImage({ src: dataUrl, alt: file.name }).run();
        setOpenMenu(null);
        setImagePrompt(null);
      }
    } catch (err: any) {
      dialog.toast(err?.message || tx('插入图片失败', 'Failed to insert image'), 'error');
    }
  };

  const handleIndent = () => {
    if (editor.can().sinkListItem('listItem')) {
      editor.chain().focus().sinkListItem('listItem').run();
    } else if (editor.can().sinkListItem('taskItem')) {
      editor.chain().focus().sinkListItem('taskItem').run();
    } else {
      editor.chain().focus().insertContent('　　').run();
    }
  };

  const handleOutdent = () => {
    if (editor.can().liftListItem('listItem')) {
      editor.chain().focus().liftListItem('listItem').run();
    } else if (editor.can().liftListItem('taskItem')) {
      editor.chain().focus().liftListItem('taskItem').run();
    }
  };

  return (
    <div
      className="visual-editor-wrap"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          onSaveShortcut?.();
        }
      }}
    >
      {/* Hidden file picker for image upload */}
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleUploadImage(f);
        }}
      />

      {/* Word-style Formatting Ribbon */}
      <div ref={toolbarRef} className="ve-ribbon">
        {/* Insert Block (+) */}
        <div className="ve-dropdown-wrap">
          <button
            type="button"
            className="ve-insert-plus-btn"
            title={tx('插入内容块', 'Insert block')}
            onClick={() => setOpenMenu((m) => (m === 'insert' ? null : 'insert'))}
          >
            <Plus size={14} />
          </button>
          {openMenu === 'insert' && (
            <div className="ve-popover-menu">
              <button type="button" onClick={() => { editor.chain().focus().setHeading({ level: 1 }).run(); setOpenMenu(null); }}>
                {tx('H1 一级标题', 'H1 Heading 1')}
              </button>
              <button type="button" onClick={() => { editor.chain().focus().setHeading({ level: 2 }).run(); setOpenMenu(null); }}>
                {tx('H2 二级标题', 'H2 Heading 2')}
              </button>
              <button type="button" onClick={() => { editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); setOpenMenu(null); }}>
                <TableIcon size={13} /> {tx('插入表格 (3×3)', 'Insert Table (3×3)')}
              </button>
              <button type="button" onClick={() => openMathEditor('block', '')}>
                <Sigma size={13} /> {tx('块级公式 $$...$$', 'Block Math $$...$$')}
              </button>
              <button type="button" onClick={() => openMathEditor('inline', '')}>
                <Sigma size={13} /> {tx('行内公式 $...$', 'Inline Math $...$')}
              </button>
              <button type="button" onClick={() => { editor.chain().focus().toggleCodeBlock().run(); setOpenMenu(null); }}>
                <Code size={13} /> {tx('代码块', 'Code Block')}
              </button>
              <button type="button" onClick={() => { editor.chain().focus().toggleTaskList().run(); setOpenMenu(null); }}>
                <CheckSquare size={13} /> {tx('待办清单', 'Task List')}
              </button>
              <button type="button" onClick={() => { setOpenMenu(null); setImagePrompt({ src: '', alt: '' }); }}>
                <ImageIcon size={13} /> {tx('插入图片链接', 'Insert Image URL')}
              </button>
              <button type="button" onClick={() => { imgInputRef.current?.click(); setOpenMenu(null); }}>
                <ImageIcon size={13} /> {tx('上传本地图片', 'Upload Local Image')}
              </button>
              <button type="button" onClick={() => { editor.chain().focus().setHorizontalRule().run(); setOpenMenu(null); }}>
                <Minus size={13} /> {tx('分割线', 'Horizontal Rule')}
              </button>
            </div>
          )}
        </div>

        {/* Undo / Redo / Brush / Clear */}
        <button
          type="button"
          className="ve-btn"
          disabled={!editor.can().undo()}
          title={tx('撤销 (Ctrl+Z)', 'Undo (Ctrl+Z)')}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="ve-btn"
          disabled={!editor.can().redo()}
          title={tx('重做 (Ctrl+Y)', 'Redo (Ctrl+Y)')}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${formatBrush ? 'active' : ''}`}
          title={tx('格式刷', 'Format Painter')}
          onClick={handleToggleBrush}
        >
          <Paintbrush size={14} />
        </button>
        <button
          type="button"
          className="ve-btn"
          title={tx('清除格式', 'Clear Formatting')}
          onClick={handleClearFormatting}
        >
          <Eraser size={14} />
        </button>

        <span className="ve-sep" />

        {/* Block Style & Font Size Selects */}
        <CustomSelect
          className="ve-select"
          sheetTitle={tx('段落与标题', 'Paragraph & Headings')}
          value={currentBlockValue}
          title={tx('段落与标题', 'Paragraph & Headings')}
          onChange={(e) => handleBlockChange(e.target.value)}
        >
          <option value="p">{tx('正文', 'Body')}</option>
          <option value="h1">{tx('标题 1', 'Heading 1')}</option>
          <option value="h2">{tx('标题 2', 'Heading 2')}</option>
          <option value="h3">{tx('标题 3', 'Heading 3')}</option>
          <option value="h4">{tx('标题 4', 'Heading 4')}</option>
          <option value="h5">{tx('标题 5', 'Heading 5')}</option>
          <option value="h6">{tx('标题 6', 'Heading 6')}</option>
        </CustomSelect>

        <CustomSelect
          className="ve-select ve-size-select"
          sheetTitle={tx('选择字号', 'Font Size')}
          value={FONT_SIZES.includes(currentFontSize) ? currentFontSize : '默认'}
          title={tx('字号', 'Font Size')}
          onChange={(e) => handleFontSizeChange(e.target.value)}
        >
          {FONT_SIZES.map((sz) => (
            <option key={sz} value={sz}>
              {sz === '默认' ? '15px' : sz}
            </option>
          ))}
        </CustomSelect>

        <span className="ve-sep" />

        {/* Inline Typography */}
        <button
          type="button"
          className={`ve-btn ${editor.isActive('bold') ? 'active' : ''}`}
          title={tx('加粗 (Ctrl+B)', 'Bold (Ctrl+B)')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${editor.isActive('italic') ? 'active' : ''}`}
          title={tx('斜体 (Ctrl+I)', 'Italic (Ctrl+I)')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${editor.isActive('strike') ? 'active' : ''}`}
          title={tx('删除线', 'Strikethrough')}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${editor.isActive('underline') ? 'active' : ''}`}
          title={tx('下划线 (Ctrl+U)', 'Underline (Ctrl+U)')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${editor.isActive('superscript') ? 'active' : ''}`}
          title={tx('上标', 'Superscript')}
          onClick={() => editor.chain().focus().toggleSuperscript().run()}
        >
          <SuperscriptIcon size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${editor.isActive('subscript') ? 'active' : ''}`}
          title={tx('下标', 'Subscript')}
          onClick={() => editor.chain().focus().toggleSubscript().run()}
        >
          <SubscriptIcon size={14} />
        </button>

        {/* Text Color Dropdown */}
        <div className="ve-dropdown-wrap">
          <button
            type="button"
            className="ve-btn ve-color-btn"
            title={tx('文字颜色', 'Text Color')}
            onClick={() => setOpenMenu((m) => (m === 'color' ? null : 'color'))}
          >
            <span className="ve-color-letter" style={{ borderBottomColor: currentTextColor || 'var(--accent)' }}>A</span>
            <ChevronDown size={11} />
          </button>
          {openMenu === 'color' && (
            <div className="ve-swatch-popover">
              <div className="ve-swatch-title">{tx('文字颜色', 'Text Color')}</div>
              <div className="ve-swatch-grid">
                {getTextColors().map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    className={`ve-swatch-item ${currentTextColor === c.value ? 'active' : ''}`}
                    title={c.label}
                    onClick={() => {
                      if (!c.value) editor.chain().focus().unsetColor().run();
                      else editor.chain().focus().setColor(c.value).run();
                      setOpenMenu(null);
                    }}
                  >
                    <span
                      className="ve-swatch-dot"
                      style={{ background: c.value || 'transparent', border: c.value ? 'none' : '1px dashed var(--text-muted)' }}
                    />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Highlight Color Dropdown */}
        <div className="ve-dropdown-wrap">
          <button
            type="button"
            className={`ve-btn ve-color-btn ${editor.isActive('highlight') ? 'active' : ''}`}
            title={tx('背景高亮', 'Highlight Color')}
            onClick={() => setOpenMenu((m) => (m === 'highlight' ? null : 'highlight'))}
          >
            <Highlighter size={14} />
            <ChevronDown size={11} />
          </button>
          {openMenu === 'highlight' && (
            <div className="ve-swatch-popover">
              <div className="ve-swatch-title">{tx('文本高亮', 'Text Highlight')}</div>
              <div className="ve-swatch-grid">
                {getHighlightColors().map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    className={`ve-swatch-item ${currentHighlightColor === c.value ? 'active' : ''}`}
                    title={c.label}
                    onClick={() => {
                      if (!c.value) editor.chain().focus().unsetHighlight().run();
                      else editor.chain().focus().setHighlight({ color: c.value }).run();
                      setOpenMenu(null);
                    }}
                  >
                    <span
                      className="ve-swatch-dot"
                      style={{ background: c.value || 'transparent', border: c.value ? 'none' : '1px dashed var(--text-muted)' }}
                    />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <span className="ve-sep" />

        {/* Alignment Dropdown */}
        <div className="ve-dropdown-wrap">
          <button
            type="button"
            className="ve-btn ve-color-btn"
            title={tx('对齐方式', 'Text Align')}
            onClick={() => setOpenMenu((m) => (m === 'align' ? null : 'align'))}
          >
            {currentAlign === 'center' ? <AlignCenter size={14} /> :
             currentAlign === 'right' ? <AlignRight size={14} /> :
             currentAlign === 'justify' ? <AlignJustify size={14} /> :
             <AlignLeft size={14} />}
            <ChevronDown size={11} />
          </button>
          {openMenu === 'align' && (
            <div className="ve-popover-menu">
              <button type="button" onClick={() => { editor.chain().focus().setTextAlign('left').run(); setOpenMenu(null); }}>
                <AlignLeft size={13} /> {tx('左对齐', 'Align Left')}
              </button>
              <button type="button" onClick={() => { editor.chain().focus().setTextAlign('center').run(); setOpenMenu(null); }}>
                <AlignCenter size={13} /> {tx('居中对齐', 'Align Center')}
              </button>
              <button type="button" onClick={() => { editor.chain().focus().setTextAlign('right').run(); setOpenMenu(null); }}>
                <AlignRight size={13} /> {tx('右对齐', 'Align Right')}
              </button>
              <button type="button" onClick={() => { editor.chain().focus().setTextAlign('justify').run(); setOpenMenu(null); }}>
                <AlignJustify size={13} /> {tx('两端对齐', 'Justify')}
              </button>
            </div>
          )}
        </div>

        {/* Lists & Indents */}
        <button
          type="button"
          className={`ve-btn ${editor.isActive('bulletList') ? 'active' : ''}`}
          title={tx('无序列表', 'Bulleted List')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${editor.isActive('orderedList') ? 'active' : ''}`}
          title={tx('有序列表', 'Numbered List')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered size={14} />
        </button>
        <button type="button" className="ve-btn" title={tx('增加缩进', 'Increase Indent')} onClick={handleIndent}>
          <Indent size={14} />
        </button>
        <button type="button" className="ve-btn" title={tx('减少缩进', 'Decrease Indent')} onClick={handleOutdent}>
          <Outdent size={14} />
        </button>

        <span className="ve-sep" />

        {/* Task, Link, Quote, Divider, Table, Math, Code */}
        <button
          type="button"
          className={`ve-btn ${editor.isActive('taskList') ? 'active' : ''}`}
          title={tx('待办清单', 'Task List')}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <CheckSquare size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${editor.isActive('link') ? 'active' : ''}`}
          title={tx('插入/编辑链接', 'Insert/Edit Link')}
          onClick={() => {
            setOpenMenu(null);
            setMathPrompt(null);
            setImagePrompt(null);
            const curHref = String((editor.getAttributes('link') as { href?: string })?.href || '');
            setLinkPrompt({ href: curHref });
          }}
        >
          <LinkIcon size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${editor.isActive('blockquote') ? 'active' : ''}`}
          title={tx('引用块', 'Blockquote')}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote size={14} />
        </button>
        <button
          type="button"
          className="ve-btn"
          title={tx('分割线', 'Horizontal Rule')}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          <Minus size={14} />
        </button>

        <div className="ve-dropdown-wrap">
          <button
            type="button"
            className={`ve-btn ${inTable ? 'active' : ''}`}
            title={tx('表格操作', 'Table Options')}
            onClick={() => {
              if (!inTable) {
                editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
              } else {
                setOpenMenu((m) => (m === 'table' ? null : 'table'));
              }
            }}
          >
            <TableIcon size={14} />
          </button>
          {openMenu === 'table' && inTable && (
            <div className="ve-popover-menu">
              <button type="button" onClick={() => { editor.chain().focus().addRowAfter().run(); setOpenMenu(null); }}>{tx('下方插入行', 'Insert Row Below')}</button>
              <button type="button" onClick={() => { editor.chain().focus().addColumnAfter().run(); setOpenMenu(null); }}>{tx('右侧插入列', 'Insert Column Right')}</button>
              <button type="button" onClick={() => { editor.chain().focus().deleteRow().run(); setOpenMenu(null); }}>{tx('删除当前行', 'Delete Row')}</button>
              <button type="button" onClick={() => { editor.chain().focus().deleteColumn().run(); setOpenMenu(null); }}>{tx('删除当前列', 'Delete Column')}</button>
              <button type="button" className="danger" onClick={() => { editor.chain().focus().deleteTable().run(); setOpenMenu(null); }}>{tx('删除表格', 'Delete Table')}</button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="ve-btn"
          title={tx('插入/编辑 LaTeX 公式', 'Insert/Edit LaTeX Math')}
          onClick={() => openMathEditor('inline', '')}
        >
          <Sigma size={14} />
        </button>
        <button
          type="button"
          className={`ve-btn ${editor.isActive('codeBlock') ? 'active' : ''}`}
          title={tx('代码块', 'Code Block')}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        >
          <Code size={14} />
        </button>
      </div>

      {/* Inline Formula Editor Bar */}
      {mathPrompt && (
        <form className="ve-inline-dialog" onSubmit={applyMathPrompt}>
          <div className="ve-inline-dialog-row">
            <CustomSelect
              className="select"
              style={{ width: 120 }}
              sheetTitle={tx('选择公式显示模式', 'Select Math Mode')}
              value={mathPrompt.mode}
              disabled={typeof mathPrompt.pos === 'number'}
              onChange={(e) => setMathPrompt({ ...mathPrompt, mode: e.target.value as 'inline' | 'block' })}
            >
              <option value="inline">{tx('行内公式 $..$', 'Inline Math $..$')}</option>
              <option value="block">{tx('块级公式 $$..$$', 'Block Math $$..$$')}</option>
            </CustomSelect>
            <input
              className="input mono"
              autoFocus
              value={mathPrompt.latex}
              onChange={(e) => setMathPrompt({ ...mathPrompt, latex: e.target.value })}
              placeholder={tx('输入 LaTeX 公式，例如 E = mc^2 或 \\frac{\\sin x}{x}', 'Enter LaTeX math, e.g., E = mc^2 or \\frac{\\sin x}{x}')}
            />
            <button type="submit" className="btn btn-sm btn-primary">
              <Check size={13} /> {tx('确定', 'OK')}
            </button>
            {typeof mathPrompt.pos === 'number' && (
              <button type="button" className="btn btn-sm btn-danger" onClick={deleteMathNode}>
                {tx('删除', 'Delete')}
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={() => setMathPrompt(null)}>
              <X size={13} />
            </button>
          </div>
          {mathPrompt.latex.trim() && (
            <div className="ve-math-live-preview" dangerouslySetInnerHTML={{ __html: katexPreviewHtml }} />
          )}
        </form>
      )}

      {/* Inline Link Editor Bar */}
      {linkPrompt && (
        <form className="ve-inline-dialog" onSubmit={applyLinkPrompt}>
          <div className="ve-inline-dialog-row">
            <LinkIcon size={14} color="var(--accent)" />
            <VaultLinkInput
              className="input mono"
              acceptKind="all"
              wrapperStyle={{ flex: 1, minWidth: 180 }}
              autoFocus
              value={linkPrompt.href}
              onValueChange={(nextVal) => setLinkPrompt({ href: nextVal })}
              placeholder={tx('输入 https://... 或资源仓 vault://...（留空移除链接）', 'Enter https://... or vault://... (blank to remove)')}
            />
            <button type="submit" className="btn btn-sm btn-primary">
              <Check size={13} /> {tx('应用', 'Apply')}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                editor.chain().focus().unsetLink().run();
                setLinkPrompt(null);
              }}
            >
              {tx('移除', 'Remove')}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setLinkPrompt(null)}>
              <X size={13} />
            </button>
          </div>
        </form>
      )}

      {/* Inline Image URL Bar */}
      {imagePrompt && (
        <form className="ve-inline-dialog" onSubmit={applyImagePrompt}>
          <div className="ve-inline-dialog-row">
            <ImageIcon size={14} color="var(--accent)" />
            <VaultLinkInput
              className="input mono"
              acceptKind="image"
              wrapperStyle={{ flex: 1, minWidth: 180 }}
              autoFocus
              value={imagePrompt.src}
              onValueChange={(nextVal) => setImagePrompt({ ...imagePrompt, src: nextVal })}
              placeholder={tx('图片 URL（https://...、vault://... 或 /artifacts/...）', 'Image URL (https://..., vault://..., or /artifacts/...)')}
            />
            <input
              className="input"
              style={{ maxWidth: 160 }}
              value={imagePrompt.alt}
              onChange={(e) => setImagePrompt({ ...imagePrompt, alt: e.target.value })}
              placeholder={tx('图片说明（可选）', 'Alt text (optional)')}
            />
            <button type="submit" className="btn btn-sm btn-primary">
              <Check size={13} /> {tx('插入', 'Insert')}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setImagePrompt(null)}>
              <X size={13} />
            </button>
          </div>
        </form>
      )}

      {/* Word-style Single Column Page Surface */}
      <div
        ref={scrollContainerRef}
        className="visual-editor-scroll"
        onScroll={onScrollChange}
        onTouchStart={onTouchStartSurface}
        onContextMenu={(e) => {
          if (!onContextMenuRequest || !editor) return;
          const { from, to } = editor.state.selection;
          let sel = from < to ? extractVisualSelectionText(editor.state.doc, from, to) : '';
          if (!sel) sel = window.getSelection()?.toString() || '';
          onContextMenuRequest(e, sel, from < to ? { from, to } : undefined);
        }}
        onClick={(e) => {
          const anchor = (e.target as HTMLElement)?.closest('a') as HTMLAnchorElement | null;
          if (anchor) {
            const href = anchor.getAttribute('href') || '';
            if (isPreviewableFileHref(href)) {
              e.preventDefault();
              dispatchOpenFilePreview({
                filename: (anchor.textContent || '').trim() || href.split('/').pop()?.split('?')[0] || tx('文件预览', 'File Preview'),
                url: resolveArtifactUrl(href),
              });
              return;
            }
          }
          if (e.target === e.currentTarget) {
            editor.commands.focus('end');
          }
        }}
      >
        <div className="visual-editor-sheet">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
});
