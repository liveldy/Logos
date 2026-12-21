import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpAZ,
  Bold,
  Columns,
  Download,
  Eye,
  EyeOff,
  Italic,
  Merge,
  MessageSquarePlus,
  Minus,
  Plus,
  Redo2,
  Replace,
  Rows,
  Scissors,
  Copy,
  ClipboardPaste,
  Search,
  Snowflake,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { saveTextToDevice } from '../api';
import { useI18n } from '../i18n';
import { claimContextMenu, registerContextMenu } from '../utils/contextMenuBus';
import {
  colIndexToLetter,
  deleteColInTab,
  deleteRowInTab,
  evaluateSheetCell,
  formatSheetDisplayValue,
  insertColInTab,
  insertRowInTab,
  makeCellAddr,
  parseCSVRows,
  parseSheetDoc,
  serializeSheetDoc,
  SheetAlign,
  SheetCell,
  SheetDocSpec,
  SheetNumberFormat,
  sheetTabToCSV,
} from '../utils/sheetDocModel';
import { useDialog } from './DialogContext';

interface Props {
  title: string;
  content: string;
  onChangeContent: (nextRaw: string) => void;
}

const FILL_SWATCHES = ['', '#f1f5f9', '#eff6ff', '#ecfdf5', '#eef2ff', '#fef2f2'];
const TEXT_SWATCHES = ['', '#0f172a', '#1d4ed8', '#047857', '#4338ca', '#b91c1c'];

export const SheetDocEditor: React.FC<Props> = ({ title, content, onChangeContent }) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const parsed = useMemo(() => parseSheetDoc(content), [content]);
  const [spec, setSpec] = useState<SheetDocSpec>(parsed.spec);
  const [activeAddr, setActiveAddr] = useState<{ col: number; row: number }>({ col: 0, row: 0 });
  const [selEnd, setSelEnd] = useState<{ col: number; row: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftVal, setDraftVal] = useState('');
  const [filterText, setFilterText] = useState('');
  const [undoStack, setUndoStack] = useState<SheetDocSpec[]>([]);
  const [redoStack, setRedoStack] = useState<SheetDocSpec[]>([]);
  const [clipboardCell, setClipboardCell] = useState<SheetCell | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    kind: 'cell' | 'col' | 'row';
    col: number;
    row: number;
  } | null>(null);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');

  const lastEmittedRef = useRef<string>(content);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const fxInputRef = useRef<HTMLInputElement>(null);
  const resizingRef = useRef<{ col: number; startX: number; startW: number } | null>(null);
  const draggingSelRef = useRef(false);

  useEffect(() => {
    const unreg = registerContextMenu('sheet_editor_ctx', () => setCtxMenu(null));
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCtxMenu(null);
        setShowFindReplace(false);
      }
    };
    const onMouseUp = () => {
      draggingSelRef.current = false;
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      unreg();
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  useEffect(() => {
    if (content === lastEmittedRef.current) return;
    lastEmittedRef.current = content;
    setSpec(parseSheetDoc(content).spec);
  }, [content]);

  const activeTab = useMemo(
    () => spec.tabs.find((t) => t.id === spec.activeTabId) || spec.tabs[0],
    [spec],
  );
  const activeKey = makeCellAddr(activeAddr.col, activeAddr.row);
  const activeCell: SheetCell = activeTab?.cells[activeKey] || { raw: '' };

  useEffect(() => {
    if (!editing) setDraftVal(activeCell.raw || '');
  }, [activeKey, activeCell.raw, editing]);

  const selRange = useMemo(() => {
    const end = selEnd || activeAddr;
    return {
      r0: Math.min(activeAddr.row, end.row),
      r1: Math.max(activeAddr.row, end.row),
      c0: Math.min(activeAddr.col, end.col),
      c1: Math.max(activeAddr.col, end.col),
    };
  }, [activeAddr, selEnd]);

  const selStats = useMemo(() => {
    const nums: number[] = [];
    let nonEmpty = 0;
    for (let r = selRange.r0; r <= selRange.r1; r += 1) {
      for (let c = selRange.c0; c <= selRange.c1; c += 1) {
        const v = evaluateSheetCell(activeTab, makeCellAddr(c, r));
        if (v !== '') nonEmpty += 1;
        const n = Number(String(v).replace(/,/g, ''));
        if (v !== '' && Number.isFinite(n)) nums.push(n);
      }
    }
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      count: nonEmpty,
      numCount: nums.length,
      sum: Math.round(sum * 1e4) / 1e4,
      avg: nums.length ? Math.round((sum / nums.length) * 1e4) / 1e4 : 0,
    };
  }, [activeTab, selRange]);

  const hiddenRowSet = useMemo(() => new Set(activeTab.hiddenRows || []), [activeTab.hiddenRows]);
  const hiddenColSet = useMemo(() => new Set(activeTab.hiddenCols || []), [activeTab.hiddenCols]);

  // Precompute cells covered by colSpan/rowSpan
  const mergedCoverSet = useMemo(() => {
    const covered = new Set<string>();
    for (let r = 0; r < activeTab.rows; r += 1) {
      for (let c = 0; c < activeTab.cols; c += 1) {
        const cell = activeTab.cells[makeCellAddr(c, r)];
        const cs = cell?.colSpan && cell.colSpan > 1 ? cell.colSpan : 1;
        const rs = cell?.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : 1;
        if (cs === 1 && rs === 1) continue;
        for (let rr = r; rr < Math.min(activeTab.rows, r + rs); rr += 1) {
          for (let cc = c; cc < Math.min(activeTab.cols, c + cs); cc += 1) {
            if (rr === r && cc === c) continue;
            covered.add(makeCellAddr(cc, rr));
          }
        }
      }
    }
    return covered;
  }, [activeTab]);

  const commitSpec = (next: SheetDocSpec, recordUndo = true) => {
    if (recordUndo) {
      setUndoStack((prev) => [...prev.slice(-39), JSON.parse(JSON.stringify(spec))]);
      setRedoStack([]);
    }
    setSpec(next);
    const ser = serializeSheetDoc(next);
    lastEmittedRef.current = ser;
    onChangeContent(ser);
  };

  const updateTab = (updater: (tab: typeof activeTab) => typeof activeTab, recordUndo = true) => {
    const next: SheetDocSpec = {
      ...spec,
      tabs: spec.tabs.map((t) => (t.id === activeTab.id ? updater(t) : t)),
    };
    commitSpec(next, recordUndo);
  };

  const commitCellValue = (addr: string, raw: string) => {
    const cur = activeTab.cells[addr];
    if ((cur?.raw || '') === raw) return;
    updateTab((tab) => {
      const cells = { ...tab.cells };
      if (raw === '' && !cur?.bold && !cur?.italic && !cur?.align && !cur?.fg && !cur?.bg && !cur?.numFmt && !cur?.note && !cur?.colSpan && !cur?.rowSpan) {
        delete cells[addr];
      } else {
        cells[addr] = { ...(cur || { raw: '' }), raw };
      }
      return { ...tab, cells };
    });
  };

  const applyRangeStyle = (patch: Partial<SheetCell>) => {
    updateTab((tab) => {
      const cells = { ...tab.cells };
      for (let r = selRange.r0; r <= selRange.r1; r += 1) {
        for (let c = selRange.c0; c <= selRange.c1; c += 1) {
          const addr = makeCellAddr(c, r);
          cells[addr] = { ...(cells[addr] || { raw: '' }), ...patch };
        }
      }
      return { ...tab, cells };
    });
  };

  const clearRangeContent = () => {
    updateTab((tab) => {
      const cells = { ...tab.cells };
      for (let r = selRange.r0; r <= selRange.r1; r += 1) {
        for (let c = selRange.c0; c <= selRange.c1; c += 1) {
          const addr = makeCellAddr(c, r);
          if (cells[addr]) cells[addr] = { ...cells[addr], raw: '' };
        }
      }
      return { ...tab, cells };
    });
  };

  const clearRangeFormat = () => {
    updateTab((tab) => {
      const cells = { ...tab.cells };
      for (let r = selRange.r0; r <= selRange.r1; r += 1) {
        for (let c = selRange.c0; c <= selRange.c1; c += 1) {
          const addr = makeCellAddr(c, r);
          if (cells[addr]) {
            cells[addr] = { raw: cells[addr].raw };
          }
        }
      }
      return { ...tab, cells };
    });
  };

  const mergeSelectedRange = () => {
    const cs = selRange.c1 - selRange.c0 + 1;
    const rs = selRange.r1 - selRange.r0 + 1;
    if (cs === 1 && rs === 1) {
      dialog.toast(tx('请先拖动或按住 Shift 选中多个单元格', 'Select multiple cells first'), 'warn');
      return;
    }
    const anchorAddr = makeCellAddr(selRange.c0, selRange.r0);
    updateTab((tab) => {
      const cells = { ...tab.cells };
      const anchor = cells[anchorAddr] || { raw: '' };
      cells[anchorAddr] = { ...anchor, colSpan: cs, rowSpan: rs };
      return { ...tab, cells };
    });
  };

  const unmergeActiveCell = () => {
    updateTab((tab) => {
      const cur = tab.cells[activeKey];
      if (!cur) return tab;
      const cells = { ...tab.cells };
      const { colSpan: _cs, rowSpan: _rs, ...rest } = cur;
      cells[activeKey] = rest;
      return { ...tab, cells };
    });
  };

  const handleRenameColumnHeader = async (col: number) => {
    const curLabel = activeTab.colHeaders?.[col] || '';
    const next = await dialog.prompt({
      title: tx(`自定义列 ${colIndexToLetter(col)} 表头名称`, `Custom Header for Column ${colIndexToLetter(col)}`),
      defaultValue: curLabel,
      placeholder: tx('留空恢复默认字母列名', 'Leave empty to restore default letter'),
    });
    if (next === null) return;
    updateTab((tab) => {
      const nextH = { ...(tab.colHeaders || {}) };
      if (next.trim()) nextH[col] = next.trim();
      else delete nextH[col];
      return { ...tab, colHeaders: nextH };
    });
  };

  const handleEditCellNote = async (addr: string) => {
    const curNote = activeTab.cells[addr]?.note || '';
    const next = await dialog.prompt({
      title: tx(`单元格 ${addr} 批注`, `Note for ${addr}`),
      defaultValue: curNote,
      placeholder: tx('输入批注（留空删除）', 'Enter note (empty to remove)'),
    });
    if (next === null) return;
    updateTab((tab) => {
      const cur = tab.cells[addr] || { raw: '' };
      const cells = { ...tab.cells };
      cells[addr] = { ...cur, note: next.trim() || undefined };
      return { ...tab, cells };
    });
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    let count = 0;
    updateTab((tab) => {
      const cells: Record<string, SheetCell> = {};
      for (const [addr, cell] of Object.entries(tab.cells)) {
        if (cell.raw.includes(findQuery)) {
          count += 1;
          cells[addr] = { ...cell, raw: cell.raw.split(findQuery).join(replaceQuery) };
        } else {
          cells[addr] = cell;
        }
      }
      return { ...tab, cells };
    });
    dialog.toast(tx(`已替换 ${count} 个单元格`, `Replaced ${count} cells`), 'success');
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, JSON.parse(JSON.stringify(spec))]);
    setSpec(prev);
    const ser = serializeSheetDoc(prev);
    lastEmittedRef.current = ser;
    onChangeContent(ser);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, JSON.parse(JSON.stringify(spec))]);
    setSpec(next);
    const ser = serializeSheetDoc(next);
    lastEmittedRef.current = ser;
    onChangeContent(ser);
  };

  const sortColumn = (colIdx: number, asc: boolean) => {
    updateTab((tab) => {
      const dataRows: Array<Array<SheetCell | undefined>> = [];
      let lastNonEmpty = 0;
      for (let r = 1; r < tab.rows; r += 1) {
        const rowArr: Array<SheetCell | undefined> = [];
        let hasAny = false;
        for (let c = 0; c < tab.cols; c += 1) {
          const cell = tab.cells[makeCellAddr(c, r)];
          if (cell?.raw) hasAny = true;
          rowArr.push(cell ? { ...cell } : undefined);
        }
        if (hasAny) {
          lastNonEmpty = r;
          dataRows.push(rowArr);
        }
      }
      if (dataRows.length === 0) return tab;
      dataRows.sort((a, b) => {
        const va = (a[colIdx]?.raw || '').trim();
        const vb = (b[colIdx]?.raw || '').trim();
        const na = Number(va.replace(/,/g, ''));
        const nb = Number(vb.replace(/,/g, ''));
        const cmp = va !== '' && vb !== '' && Number.isFinite(na) && Number.isFinite(nb)
          ? na - nb
          : va.localeCompare(vb, 'zh-CN');
        return asc ? cmp : -cmp;
      });
      const nextCells: Record<string, SheetCell> = {};
      for (let c = 0; c < tab.cols; c += 1) {
        const hdr = tab.cells[makeCellAddr(c, 0)];
        if (hdr) nextCells[makeCellAddr(c, 0)] = { ...hdr };
      }
      dataRows.forEach((rowArr, idx) => {
        const r = idx + 1;
        for (let c = 0; c < tab.cols; c += 1) {
          if (rowArr[c]) nextCells[makeCellAddr(c, r)] = rowArr[c]!;
        }
      });
      for (let r = Math.max(lastNonEmpty + 1, dataRows.length + 1); r < tab.rows; r += 1) {
        for (let c = 0; c < tab.cols; c += 1) {
          const rest = tab.cells[makeCellAddr(c, r)];
          if (rest && !rest.raw) nextCells[makeCellAddr(c, r)] = { ...rest };
        }
      }
      return { ...tab, cells: nextCells };
    });
  };

  const handleExportCSV = async () => {
    const csv = sheetTabToCSV(activeTab);
    const filename = `${(title || spec.title || 'sheet').replace(/[<>:"/\\|?*]+/g, '_')}_${activeTab.name}.csv`;
    const res = await saveTextToDevice(filename, '\uFEFF' + csv, 'text/csv;charset=utf-8');
    if (res && !res.cancelled) {
      dialog.toast(tx(`已导出 CSV：${filename}`, `Exported CSV: ${filename}`), 'success');
    }
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCSVRows(String(reader.result || ''));
      if (rows.length === 0) return;
      updateTab((tab) => {
        const cells: Record<string, SheetCell> = {};
        let maxC = tab.cols;
        rows.forEach((row, r) => {
          maxC = Math.max(maxC, row.length);
          row.forEach((val, c) => {
            if (val !== '') {
              cells[makeCellAddr(c, r)] = { raw: val, bold: r === 0, bg: r === 0 ? '#f1f5f9' : undefined };
            }
          });
        });
        return { ...tab, cols: Math.min(40, maxC), rows: Math.min(500, Math.max(tab.rows, rows.length + 2)), cells };
      });
      dialog.toast(tx('已导入 CSV 数据', 'Imported CSV data'), 'success');
    };
    reader.readAsText(file);
  };

  const startResizeCol = (col: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startW = activeTab.colWidths[col] || 110;
    resizingRef.current = { col, startX: e.clientX, startW };
    const onMove = (me: MouseEvent) => {
      const st = resizingRef.current;
      if (!st) return;
      const w = Math.max(56, Math.min(480, st.startW + (me.clientX - st.startX)));
      setSpec((prev) => ({
        ...prev,
        tabs: prev.tabs.map((t) =>
          t.id === activeTab.id ? { ...t, colWidths: { ...t.colWidths, [st.col]: w } } : t,
        ),
      }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (resizingRef.current) {
        resizingRef.current = null;
        setSpec((latest) => {
          const ser = serializeSheetDoc(latest);
          lastEmittedRef.current = ser;
          onChangeContent(ser);
          return latest;
        });
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const openCtx = (e: React.MouseEvent, kind: 'cell' | 'col' | 'row', col: number, row: number) => {
    e.preventDefault();
    e.stopPropagation();
    claimContextMenu('sheet_editor_ctx');
    if (kind === 'cell' && (row < selRange.r0 || row > selRange.r1 || col < selRange.c0 || col > selRange.c1)) {
      setActiveAddr({ col, row });
      setSelEnd(null);
    }
    const menuW = 224;
    const menuH = 420;
    setCtxMenu({
      x: Math.min(e.clientX, Math.max(8, window.innerWidth - menuW - 8)),
      y: Math.min(e.clientY, Math.max(8, window.innerHeight - menuH - 8)),
      kind,
      col,
      row,
    });
  };

  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    if (editing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setShowFindReplace((v) => !v);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) handleRedo();
      else handleUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      handleRedo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      setClipboardCell({ ...activeCell });
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
      setClipboardCell({ ...activeCell });
      commitCellValue(activeKey, '');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && clipboardCell) {
      e.preventDefault();
      updateTab((t) => ({ ...t, cells: { ...t.cells, [activeKey]: { ...clipboardCell } } }));
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      setActiveAddr((a) => ({ col: Math.min(activeTab.cols - 1, a.col + 1), row: a.row }));
      setSelEnd(null);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveAddr((a) => ({ col: Math.max(0, a.col - 1), row: a.row }));
      setSelEnd(null);
    } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      setActiveAddr((a) => ({ col: a.col, row: Math.min(activeTab.rows - 1, a.row + 1) }));
      setSelEnd(null);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveAddr((a) => ({ col: a.col, row: Math.max(0, a.row - 1) }));
      setSelEnd(null);
    } else if (e.key === 'F2') {
      e.preventDefault();
      setDraftVal(activeCell.raw || '');
      setEditing(true);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      clearRangeContent();
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setDraftVal(e.key);
      setEditing(true);
    }
  };

  const fNorm = filterText.trim().toLowerCase();
  const numFmtOptions: Array<[SheetNumberFormat, string]> = [
    ['general', tx('常规', 'General')],
    ['number', tx('数值', 'Number')],
    ['currency', tx('货币¥', 'Currency')],
    ['percent', tx('百分比%', 'Percent')],
  ];
  const hasHidden = (activeTab.hiddenRows?.length || 0) > 0 || (activeTab.hiddenCols?.length || 0) > 0;

  return (
    <div className="sheet-editor-root" tabIndex={0} onKeyDown={handleGridKeyDown}>
      <div className="sheet-toolbar">
        <div className="sheet-tb-group">
          <button type="button" className="btn btn-sm btn-icon-only" title={tx('撤销', 'Undo')} disabled={undoStack.length === 0} onClick={handleUndo}>
            <Undo2 size={13} />
          </button>
          <button type="button" className="btn btn-sm btn-icon-only" title={tx('重做', 'Redo')} disabled={redoStack.length === 0} onClick={handleRedo}>
            <Redo2 size={13} />
          </button>
          <span className="sheet-tb-sep" />
          <button type="button" className={`btn btn-sm btn-icon-only ${activeCell.bold ? 'btn-primary' : ''}`} title={tx('加粗', 'Bold')} onClick={() => applyRangeStyle({ bold: !activeCell.bold })}>
            <Bold size={13} />
          </button>
          <button type="button" className={`btn btn-sm btn-icon-only ${activeCell.italic ? 'btn-primary' : ''}`} title={tx('斜体', 'Italic')} onClick={() => applyRangeStyle({ italic: !activeCell.italic })}>
            <Italic size={13} />
          </button>
          {(['left', 'center', 'right'] as SheetAlign[]).map((al) => (
            <button
              key={al}
              type="button"
              className={`btn btn-sm btn-icon-only ${(activeCell.align || 'left') === al ? 'btn-primary' : ''}`}
              title={al}
              onClick={() => applyRangeStyle({ align: al })}
            >
              {al === 'left' ? <AlignLeft size={13} /> : al === 'center' ? <AlignCenter size={13} /> : <AlignRight size={13} />}
            </button>
          ))}
          <span className="sheet-tb-sep" />
          <div className="sheet-swatch-row" title={tx('文字色', 'Text Color')}>
            {TEXT_SWATCHES.map((c) => (
              <button key={`fg-${c || 'none'}`} type="button" className={`sheet-swatch ${(activeCell.fg || '') === c ? 'is-active' : ''}`} style={{ background: c || 'transparent' }} onClick={() => applyRangeStyle({ fg: c || undefined })} />
            ))}
          </div>
          <span className="sheet-tb-sep" />
          <div className="sheet-swatch-row" title={tx('填充色', 'Fill Color')}>
            {FILL_SWATCHES.map((c) => (
              <button key={`bg-${c || 'none'}`} type="button" className={`sheet-swatch ${(activeCell.bg || '') === c ? 'is-active' : ''}`} style={{ background: c || 'var(--bg)' }} onClick={() => applyRangeStyle({ bg: c || undefined })} />
            ))}
          </div>
          <span className="sheet-tb-sep" />
          <button type="button" className="btn btn-sm btn-icon-only" title={tx('合并单元格', 'Merge Cells')} onClick={mergeSelectedRange}>
            <Merge size={13} />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeTab.freezeRow ? 'btn-primary' : ''}`}
            title={tx('冻结首行', 'Freeze Top Row')}
            onClick={() => updateTab((t) => ({ ...t, freezeRow: !t.freezeRow }))}
          >
            <Snowflake size={12} /> {tx('首行', 'Row 1')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeTab.freezeCol ? 'btn-primary' : ''}`}
            title={tx('冻结首列', 'Freeze First Column')}
            onClick={() => updateTab((t) => ({ ...t, freezeCol: !t.freezeCol }))}
          >
            <Snowflake size={12} /> {tx('首列', 'Col A')}
          </button>
        </div>

        <div className="sheet-tb-group">
          <button type="button" className="btn btn-sm" title={tx('升序排序当前列', 'Sort Asc')} onClick={() => sortColumn(activeAddr.col, true)}>
            <ArrowUpAZ size={13} />
          </button>
          <button type="button" className="btn btn-sm" title={tx('降序排序当前列', 'Sort Desc')} onClick={() => sortColumn(activeAddr.col, false)}>
            <ArrowDownAZ size={13} />
          </button>
          <button type="button" className={`btn btn-sm ${showFindReplace ? 'btn-primary' : ''}`} title={tx('查找与替换 (Ctrl+F)', 'Find & Replace')} onClick={() => setShowFindReplace((v) => !v)}>
            <Replace size={13} />
          </button>
          <span className="sheet-tb-sep" />
          <button type="button" className="btn btn-sm" onClick={() => updateTab((t) => ({ ...t, rows: Math.min(500, t.rows + 1) }))}><Rows size={12} /><Plus size={11} /></button>
          <button type="button" className="btn btn-sm" onClick={() => updateTab((t) => deleteRowInTab(t, t.rows - 1))}><Rows size={12} /><Minus size={11} /></button>
          <button type="button" className="btn btn-sm" onClick={() => updateTab((t) => ({ ...t, cols: Math.min(40, t.cols + 1) }))}><Columns size={12} /><Plus size={11} /></button>
          <button type="button" className="btn btn-sm" onClick={() => updateTab((t) => deleteColInTab(t, t.cols - 1))}><Columns size={12} /><Minus size={11} /></button>
          {hasHidden && (
            <button type="button" className="btn btn-sm" onClick={() => updateTab((t) => ({ ...t, hiddenRows: [], hiddenCols: [] }))}>
              <Eye size={12} /> {tx('取消隐藏', 'Unhide')}
            </button>
          )}
          <div className="sheet-filter-box">
            <Search size={12} />
            <input placeholder={tx('筛选…', 'Filter…')} value={filterText} onChange={(e) => setFilterText(e.target.value)} />
          </div>
          <button type="button" className="btn btn-sm" title={tx('导入 CSV', 'Import CSV')} onClick={() => csvInputRef.current?.click()}>
            <Upload size={13} />
          </button>
          <button type="button" className="btn btn-sm" title={tx('导出 CSV', 'Export CSV')} onClick={() => void handleExportCSV()}>
            <Download size={13} />
          </button>
          <input ref={csvInputRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={handleImportCSV} />
        </div>
      </div>

      {showFindReplace && (
        <div className="sheet-fx-bar" style={{ gap: 8, background: 'var(--bg-elevated)' }}>
          <input className="input" style={{ maxWidth: 180, height: 26, fontSize: 12 }} placeholder={tx('查找内容…', 'Find…')} value={findQuery} onChange={(e) => setFindQuery(e.target.value)} />
          <input className="input" style={{ maxWidth: 180, height: 26, fontSize: 12 }} placeholder={tx('替换为…', 'Replace with…')} value={replaceQuery} onChange={(e) => setReplaceQuery(e.target.value)} />
          <button type="button" className="btn btn-sm btn-primary" disabled={!findQuery} onClick={handleReplaceAll}>{tx('全部替换', 'Replace All')}</button>
          <button type="button" className="btn btn-sm btn-icon-only" onClick={() => setShowFindReplace(false)}><X size={13} /></button>
        </div>
      )}

      <div className="sheet-fx-bar">
        <span className="sheet-fx-addr mono">{activeKey}</span>
        <span className="sheet-fx-label">fx</span>
        <input
          ref={fxInputRef}
          className="sheet-fx-input mono"
          value={editing ? draftVal : activeCell.raw || ''}
          placeholder={tx('输入文本或公式，如 =SUM(B2:B4)、=MEDIAN(...)、=IF(...)', 'Enter text or formula')}
          onFocus={() => {
            if (!editing) {
              setDraftVal(activeCell.raw || '');
              setEditing(true);
            }
          }}
          onChange={(e) => setDraftVal(e.target.value)}
          onBlur={() => {
            if (editing) {
              commitCellValue(activeKey, draftVal);
              setEditing(false);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitCellValue(activeKey, draftVal);
              setEditing(false);
              setActiveAddr((a) => ({ col: a.col, row: Math.min(activeTab.rows - 1, a.row + 1) }));
            } else if (e.key === 'Escape') {
              setEditing(false);
              setDraftVal(activeCell.raw || '');
            }
            e.stopPropagation();
          }}
        />
      </div>

      <div className="sheet-grid-scroll">
        <table className="sheet-grid-table">
          <thead>
            <tr>
              <th className="sheet-corner" />
              {Array.from({ length: activeTab.cols }, (_, c) => {
                if (hiddenColSet.has(c)) return null;
                const w = activeTab.colWidths[c] || 110;
                const customHdr = activeTab.colHeaders?.[c];
                return (
                  <th
                    key={`h-${c}`}
                    className={`sheet-col-head ${c >= selRange.c0 && c <= selRange.c1 ? 'is-active' : ''} ${activeTab.freezeCol && c === 0 ? 'is-sticky-col' : ''}`}
                    style={{ width: w, minWidth: w }}
                    title={tx('双击自定义表头名 · 右键更多列操作', 'Double-click to rename header · Right-click for options')}
                    onDoubleClick={() => void handleRenameColumnHeader(c)}
                    onContextMenu={(e) => openCtx(e, 'col', c, 0)}
                  >
                    <span>{customHdr ? `${customHdr} (${colIndexToLetter(c)})` : colIndexToLetter(c)}</span>
                    <span className="sheet-col-resizer" onMouseDown={(e) => startResizeCol(c, e)} />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: activeTab.rows }, (_, r) => {
              if (hiddenRowSet.has(r)) return null;
              if (fNorm && r > 0) {
                let rowMatches = false;
                for (let c = 0; c < activeTab.cols; c += 1) {
                  const ev = evaluateSheetCell(activeTab, makeCellAddr(c, r)).toLowerCase();
                  if (ev.includes(fNorm)) {
                    rowMatches = true;
                    break;
                  }
                }
                if (!rowMatches) return null;
              }
              return (
                <tr key={`r-${r}`} className={activeTab.freezeRow && r === 0 ? 'sheet-frozen-row' : ''}>
                  <th
                    className={`sheet-row-head ${r >= selRange.r0 && r <= selRange.r1 ? 'is-active' : ''}`}
                    onContextMenu={(e) => openCtx(e, 'row', 0, r)}
                  >
                    {r + 1}
                  </th>
                  {Array.from({ length: activeTab.cols }, (_, c) => {
                    if (hiddenColSet.has(c)) return null;
                    const addr = makeCellAddr(c, r);
                    if (mergedCoverSet.has(addr)) return null;
                    const cell = activeTab.cells[addr];
                    const isPrimary = activeAddr.col === c && activeAddr.row === r;
                    const inRange = r >= selRange.r0 && r <= selRange.r1 && c >= selRange.c0 && c <= selRange.c1;
                    const evalVal = evaluateSheetCell(activeTab, addr);
                    const display = formatSheetDisplayValue(evalVal, cell?.numFmt);
                    return (
                      <td
                        key={addr}
                        colSpan={cell?.colSpan && cell.colSpan > 1 ? cell.colSpan : undefined}
                        rowSpan={cell?.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : undefined}
                        className={`sheet-cell ${isPrimary ? 'is-selected' : inRange ? 'is-in-range' : ''} ${activeTab.freezeCol && c === 0 ? 'is-sticky-col' : ''}`}
                        title={cell?.note ? `${tx('批注', 'Note')}: ${cell.note}` : undefined}
                        style={{
                          fontWeight: cell?.bold ? 700 : 400,
                          fontStyle: cell?.italic ? 'italic' : 'normal',
                          textAlign: cell?.align || 'left',
                          color: cell?.fg || undefined,
                          background: cell?.bg || (activeTab.freezeRow && r === 0 ? 'var(--bg-elevated)' : undefined),
                          position: cell?.note || isPrimary ? 'relative' : undefined,
                        }}
                        onMouseDown={(e) => {
                          if (e.button !== 0) return;
                          if (editing && activeKey !== addr) {
                            commitCellValue(activeKey, draftVal);
                            setEditing(false);
                          }
                          if (e.shiftKey) {
                            setSelEnd({ col: c, row: r });
                          } else {
                            setActiveAddr({ col: c, row: r });
                            setSelEnd(null);
                            draggingSelRef.current = true;
                          }
                        }}
                        onMouseEnter={() => {
                          if (draggingSelRef.current) setSelEnd({ col: c, row: r });
                        }}
                        onDoubleClick={() => {
                          setActiveAddr({ col: c, row: r });
                          setSelEnd(null);
                          setDraftVal(cell?.raw || '');
                          setEditing(true);
                          requestAnimationFrame(() => fxInputRef.current?.focus());
                        }}
                        onContextMenu={(e) => openCtx(e, 'cell', c, r)}
                      >
                        {isPrimary && editing ? (
                          <input
                            className="sheet-cell-inline-input"
                            autoFocus
                            value={draftVal}
                            onChange={(e) => setDraftVal(e.target.value)}
                            onBlur={() => {
                              commitCellValue(addr, draftVal);
                              setEditing(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitCellValue(addr, draftVal);
                                setEditing(false);
                                setActiveAddr({ col: c, row: Math.min(activeTab.rows - 1, r + 1) });
                              } else if (e.key === 'Tab') {
                                e.preventDefault();
                                commitCellValue(addr, draftVal);
                                setEditing(false);
                                setActiveAddr({ col: Math.min(activeTab.cols - 1, c + 1), row: r });
                              } else if (e.key === 'Escape') {
                                setEditing(false);
                                setDraftVal(cell?.raw || '');
                              }
                              e.stopPropagation();
                            }}
                          />
                        ) : (
                          <span>{display}</span>
                        )}
                        {cell?.note && <span className="sheet-note-dot" aria-hidden="true" />}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="sheet-tabs-bar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, overflowX: 'auto' }}>
          {spec.tabs.map((tab) => (
            <div key={tab.id} className={`sheet-tab-btn ${tab.id === activeTab.id ? 'is-active' : ''}`}>
              <button
                type="button"
                onClick={() => setSpec((prev) => ({ ...prev, activeTabId: tab.id }))}
                onDoubleClick={async () => {
                  const nextName = await dialog.prompt({
                    title: tx('重命名工作表', 'Rename Sheet'),
                    defaultValue: tab.name,
                  });
                  if (nextName && nextName.trim()) {
                    commitSpec({
                      ...spec,
                      tabs: spec.tabs.map((t) => (t.id === tab.id ? { ...t, name: nextName.trim() } : t)),
                    });
                  }
                }}
              >
                {tab.name}
              </button>
              {spec.tabs.length > 1 && (
                <button
                  type="button"
                  className="sheet-tab-del"
                  title={tx('删除工作表', 'Delete Sheet')}
                  onClick={() => {
                    const rest = spec.tabs.filter((t) => t.id !== tab.id);
                    commitSpec({
                      ...spec,
                      activeTabId: tab.id === activeTab.id ? rest[0].id : spec.activeTabId,
                      tabs: rest,
                    });
                  }}
                >
                  <Trash2 size={10} />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="sheet-tab-add"
            title={tx('新增工作表', 'Add Sheet')}
            onClick={() => {
              const newId = `s_${Date.now().toString(36)}`;
              commitSpec({
                ...spec,
                activeTabId: newId,
                tabs: [
                  ...spec.tabs,
                  { id: newId, name: tx(`工作表${spec.tabs.length + 1}`, `Sheet${spec.tabs.length + 1}`), cols: 6, rows: 14, colWidths: {}, cells: {} },
                ],
              });
            }}
          >
            <Plus size={12} />
          </button>
        </div>

        <div className="sheet-status-stats mono">
          <span>{tx(`计数 ${selStats.count}`, `Count ${selStats.count}`)}</span>
          {selStats.numCount > 0 && (
            <>
              <span>{tx(`求和 ${selStats.sum}`, `Sum ${selStats.sum}`)}</span>
              <span>{tx(`均值 ${selStats.avg}`, `Avg ${selStats.avg}`)}</span>
            </>
          )}
        </div>
      </div>

      {ctxMenu && (
        <div
          className="doc-ctx-menu"
          style={{ position: 'fixed', left: ctxMenu.x, top: ctxMenu.y, zIndex: 1400, minWidth: 212 }}
          onClick={(e) => e.stopPropagation()}
        >
          {ctxMenu.kind === 'col' ? (
            <>
              <button type="button" className="doc-ctx-item" onClick={() => { const c = ctxMenu.col; setCtxMenu(null); void handleRenameColumnHeader(c); }}>
                <span className="doc-ctx-item-left"><Columns size={13} /> {tx('自定义列标题', 'Custom Column Header')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { updateTab((t) => insertColInTab(t, ctxMenu.col)); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Plus size={13} /> {tx('左侧插入列', 'Insert Column Left')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { updateTab((t) => insertColInTab(t, ctxMenu.col + 1)); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Plus size={13} /> {tx('右侧插入列', 'Insert Column Right')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { updateTab((t) => ({ ...t, hiddenCols: Array.from(new Set([...(t.hiddenCols || []), ctxMenu.col])) })); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><EyeOff size={13} /> {tx('隐藏当前列', 'Hide Column')}</span>
              </button>
              <button type="button" className="doc-ctx-item" style={{ color: 'var(--danger)' }} onClick={() => { updateTab((t) => deleteColInTab(t, ctxMenu.col)); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Trash2 size={13} /> {tx('删除当前列', 'Delete Column')}</span>
              </button>
              <div className="doc-ctx-sep" />
              <button type="button" className="doc-ctx-item" onClick={() => { sortColumn(ctxMenu.col, true); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><ArrowUpAZ size={13} /> {tx('升序排序', 'Sort Ascending')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { sortColumn(ctxMenu.col, false); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><ArrowDownAZ size={13} /> {tx('降序排序', 'Sort Descending')}</span>
              </button>
            </>
          ) : ctxMenu.kind === 'row' ? (
            <>
              <button type="button" className="doc-ctx-item" onClick={() => { updateTab((t) => insertRowInTab(t, ctxMenu.row)); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Plus size={13} /> {tx('上方插入行', 'Insert Row Above')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { updateTab((t) => insertRowInTab(t, ctxMenu.row + 1)); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Plus size={13} /> {tx('下方插入行', 'Insert Row Below')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { updateTab((t) => ({ ...t, hiddenRows: Array.from(new Set([...(t.hiddenRows || []), ctxMenu.row])) })); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><EyeOff size={13} /> {tx('隐藏当前行', 'Hide Row')}</span>
              </button>
              <button type="button" className="doc-ctx-item" style={{ color: 'var(--danger)' }} onClick={() => { updateTab((t) => deleteRowInTab(t, ctxMenu.row)); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Trash2 size={13} /> {tx('删除当前行', 'Delete Row')}</span>
              </button>
            </>
          ) : (
            <>
              <button type="button" className="doc-ctx-item" onClick={() => { setClipboardCell({ ...activeCell }); commitCellValue(activeKey, ''); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Scissors size={13} /> {tx('剪切', 'Cut')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { setClipboardCell({ ...activeCell }); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Copy size={13} /> {tx('复制', 'Copy')}</span>
              </button>
              <button type="button" className="doc-ctx-item" disabled={!clipboardCell} onClick={() => { if (clipboardCell) updateTab((t) => ({ ...t, cells: { ...t.cells, [activeKey]: { ...clipboardCell } } })); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><ClipboardPaste size={13} /> {tx('粘贴', 'Paste')}</span>
              </button>
              <div className="doc-ctx-sep" />
              <button type="button" className="doc-ctx-item" onClick={() => { clearRangeContent(); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Trash2 size={13} /> {tx('清空内容', 'Clear Content')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { clearRangeFormat(); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><X size={13} /> {tx('清除格式', 'Clear Format')}</span>
              </button>
              <div className="doc-ctx-sep" />
              <button type="button" className="doc-ctx-item" onClick={() => { mergeSelectedRange(); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Merge size={13} /> {tx('合并所选单元格', 'Merge Cells')}</span>
              </button>
              {(activeCell.colSpan || activeCell.rowSpan) && (
                <button type="button" className="doc-ctx-item" onClick={() => { unmergeActiveCell(); setCtxMenu(null); }}>
                  <span className="doc-ctx-item-left"><Merge size={13} /> {tx('取消合并', 'Unmerge Cells')}</span>
                </button>
              )}
              <button type="button" className="doc-ctx-item" onClick={() => { const a = makeCellAddr(ctxMenu.col, ctxMenu.row); setCtxMenu(null); void handleEditCellNote(a); }}>
                <span className="doc-ctx-item-left"><MessageSquarePlus size={13} /> {tx('添加/编辑批注', 'Edit Note')}</span>
              </button>
              <div className="doc-ctx-sep" />
              <div style={{ display: 'flex', gap: 3, padding: '4px 8px', flexWrap: 'wrap' }}>
                {numFmtOptions.map(([fmtKey, lbl]) => (
                  <button
                    key={fmtKey}
                    type="button"
                    className={`btn btn-sm ${(activeCell.numFmt || 'general') === fmtKey ? 'btn-primary' : ''}`}
                    style={{ fontSize: 11, padding: '2px 6px' }}
                    onClick={() => {
                      applyRangeStyle({ numFmt: fmtKey });
                      setCtxMenu(null);
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="doc-ctx-sep" />
              <button type="button" className="doc-ctx-item" onClick={() => { updateTab((t) => insertRowInTab(t, ctxMenu.row)); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Plus size={13} /> {tx('上方插入行', 'Insert Row Above')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { updateTab((t) => insertColInTab(t, ctxMenu.col + 1)); setCtxMenu(null); }}>
                <span className="doc-ctx-item-left"><Plus size={13} /> {tx('右侧插入列', 'Insert Column Right')}</span>
              </button>
              <button type="button" className="doc-ctx-item" onClick={() => { const c = ctxMenu.col; setCtxMenu(null); void handleRenameColumnHeader(c); }}>
                <span className="doc-ctx-item-left"><Columns size={13} /> {tx('自定义列标题', 'Rename Column Header')}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
